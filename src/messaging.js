'use strict';

/**
 * Модул „Съобщения“ – поща с дискусии.
 *
 * Всяко съобщение е тема (дискусия) с участници и отговори. Темата има два
 * флага, които се задават от създателя:
 *   • забранени отговори – само създателят (и системният администратор) пише;
 *   • скрити участници   – списъкът с участници не се показва на останалите.
 *
 * Всеки вижда само темите, в които участва.
 */

const express = require('express');
const { db, audit } = require('./db');
const { canAny, hasAnyRole } = require('./auth');
const { ROLES } = require('./meta');

const router = express.Router();

const MAX_LEN = 15000;
const SYSTEM_ROLES = ['sysadmin'];

router.use((req, res, next) => {
  if (!req.user) return res.status(401).json({ error: 'Изисква се вход в системата.' });
  if (!canAny(req.user, 'messages', 'read') && !canAny(req.user, 'messages', 'write')) {
    return res.status(403).json({ error: 'Нямате права за модул „Съобщения“.' });
  }
  next();
});

const now = () => new Date().toISOString().replace('T', ' ').slice(0, 19);
const isSys = (u) => hasAnyRole(u, SYSTEM_ROLES);

// ---------------------------------------------------------------- sanitizer
// Разрешени са само безобидни форматиращи тагове. Всичко останало се изхвърля,
// а от атрибутите се пазят единствено безопасен адрес (a) и цвят (span).
const ALLOWED_TAGS = new Set([
  'b', 'strong', 'i', 'em', 'u', 's', 'strike', 'br', 'p', 'div', 'span',
  'ul', 'ol', 'li', 'a', 'blockquote', 'h1', 'h2', 'h3', 'h4',
  'table', 'thead', 'tbody', 'tr', 'td', 'th', 'hr', 'sub', 'sup', 'code', 'pre',
]);

function sanitizeHtml(input) {
  let html = String(input === null || input === undefined ? '' : input);
  html = html.replace(/<!--[\s\S]*?-->/g, '');
  html = html.replace(/<(script|style|iframe|object|embed|link|meta|form|input|svg)\b[\s\S]*?<\/\1\s*>/gi, '');
  html = html.replace(/<\/?(script|style|iframe|object|embed|link|meta|form|input|svg)\b[^>]*>/gi, '');

  return html.replace(/<(\/?)([a-zA-Z][a-zA-Z0-9]*)((?:"[^"]*"|'[^']*'|[^"'>])*)>/g, (m, close, rawTag, attrs) => {
    const tag = rawTag.toLowerCase();
    if (!ALLOWED_TAGS.has(tag)) return '';
    if (close) return `</${tag}>`;

    let extra = '';
    if (tag === 'a') {
      const m2 = /href\s*=\s*("([^"]*)"|'([^']*)'|([^\s>]+))/i.exec(attrs || '');
      const url = m2 ? (m2[2] || m2[3] || m2[4] || '') : '';
      if (/^(https?:\/\/|mailto:)/i.test(url)) {
        extra += ` href="${url.replace(/"/g, '&quot;')}" target="_blank" rel="noopener noreferrer"`;
      }
    }
    if (tag === 'span' || tag === 'p' || tag === 'div' || tag === 'td') {
      const m3 = /style\s*=\s*("([^"]*)"|'([^']*)')/i.exec(attrs || '');
      const raw = m3 ? (m3[2] || m3[3] || '') : '';
      const color = /(?:^|;)\s*color\s*:\s*(#[0-9a-fA-F]{3,8}|rgba?\([^)]*\)|[a-zA-Z]+)/.exec(raw);
      if (color) extra += ` style="color:${color[1]}"`;
    }
    return `<${tag}${extra}>`;
  });
}

function plainText(html) {
  return String(html || '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|tr|h[1-4])>/gi, '\n')
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .trim();
}

// ---------------------------------------------------------------- помощни
function participant(threadId, userId) {
  return db.prepare('SELECT * FROM msg_participants WHERE thread_id = ? AND user_id = ?').get(threadId, userId);
}

function threadRow(id) {
  return db.prepare(
    `SELECT t.*, u.full_name AS author_name FROM msg_threads t
     LEFT JOIN users u ON u.id = t.created_by WHERE t.id = ?`
  ).get(id);
}

function rolesOf(userIds) {
  const map = new Map();
  if (!userIds.length) return map;
  const marks = userIds.map(() => '?').join(',');
  const rows = db
    .prepare(`SELECT user_id, role FROM user_roles WHERE user_id IN (${marks})`)
    .all(...userIds);
  rows.forEach((r) => {
    if (!map.has(r.user_id)) map.set(r.user_id, []);
    map.get(r.user_id).push(r.role);
  });
  return map;
}

function roleLabels(user, extra) {
  const list = [user.role, ...((extra || []).filter((r) => r !== user.role))];
  return [...new Set(list)].map((r) => ROLES[r] || r);
}

function touch(threadId, userId) {
  db.prepare('UPDATE msg_threads SET last_at = ?, last_user_id = ? WHERE id = ?').run(now(), userId, threadId);
}

function markRead(threadId, userId) {
  db.prepare('UPDATE msg_participants SET last_read_at = ? WHERE thread_id = ? AND user_id = ?').run(
    now(),
    threadId,
    userId
  );
}

// Изборът на теми за текущия потребител (използва се и от броячите).
const THREAD_SELECT = `
  SELECT t.id, t.subject, t.created_at, t.last_at, t.locked, t.hide_participants, t.created_by,
         p.archived, p.important, p.folder_id, p.last_read_at,
         u.full_name AS author_name,
         lu.full_name AS last_sender_name,
         (SELECT COUNT(*) FROM msg_participants x WHERE x.thread_id = t.id) AS participants_count,
         (SELECT COUNT(*) FROM msg_messages m WHERE m.thread_id = t.id) AS messages_count,
         (SELECT m.body FROM msg_messages m WHERE m.thread_id = t.id ORDER BY m.id DESC LIMIT 1) AS last_body,
         (SELECT COUNT(*) FROM msg_messages m WHERE m.thread_id = t.id AND m.user_id <> ?
            AND (p.last_read_at IS NULL OR m.created_at > p.last_read_at)) AS unread
  FROM msg_threads t
  JOIN msg_participants p ON p.thread_id = t.id
  LEFT JOIN users u ON u.id = t.created_by
  LEFT JOIN users lu ON lu.id = t.last_user_id`;

// ---------------------------------------------------------------- броячи
function countsFor(userId) {
  const base = `FROM msg_participants p JOIN msg_threads t ON t.id = p.thread_id
                WHERE p.user_id = ? AND t.deleted = 0`;
  const unreadSql = `(SELECT COUNT(*) FROM msg_messages m WHERE m.thread_id = t.id AND m.user_id <> ?
                       AND (p.last_read_at IS NULL OR m.created_at > p.last_read_at))`;
  return {
    inbox: db.prepare(`SELECT COUNT(*) c ${base} AND p.archived = 0`).get(userId).c,
    archive: db.prepare(`SELECT COUNT(*) c ${base} AND p.archived = 1`).get(userId).c,
    important: db.prepare(`SELECT COUNT(*) c ${base} AND p.important = 1`).get(userId).c,
    unread: db.prepare(`SELECT COUNT(*) c ${base} AND ${unreadSql}`).get(userId, userId).c,
  };
}

// ---------------------------------------------------------------- справочници
router.get('/msg/bootstrap', (req, res) => {
  const folders = db
    .prepare('SELECT * FROM msg_folders WHERE user_id = ? ORDER BY sort, name')
    .all(req.user.id)
    .map((f) => ({
      ...f,
      count: db
        .prepare(
          `SELECT COUNT(*) c FROM msg_participants p JOIN msg_threads t ON t.id = p.thread_id
           WHERE p.user_id = ? AND p.folder_id = ? AND t.deleted = 0`
        )
        .get(req.user.id, f.id).c,
    }));
  res.json({ folders, counts: countsFor(req.user.id), me: { id: req.user.id, name: req.user.full_name } });
});

router.get('/msg/users', (req, res) => {
  const q = String(req.query.q || '').trim();
  const like = `%${q}%`;
  const rows = db
    .prepare(
      `SELECT u.id, u.full_name, u.role, u.username, u.active
       FROM users u
       WHERE u.active = 1 AND (u.full_name LIKE ? OR u.username LIKE ?)
       ORDER BY u.full_name LIMIT 60`
    )
    .all(like, like);
  const extra = rolesOf(rows.map((r) => r.id));
  res.json(
    rows.map((r) => ({
      id: r.id,
      name: r.full_name,
      username: r.username,
      roles: roleLabels(r, extra.get(r.id)),
      is_me: r.id === req.user.id,
    }))
  );
});

// ---------------------------------------------------------------- теми
router.get('/msg/threads', (req, res) => {
  const me = req.user.id;
  // първият ? е в подзаявката за непрочетени, вторият – в p.user_id = ?
  const params = [me, me];
  const where = ['p.user_id = ?', 't.deleted = 0'];
  const folder = String(req.query.folder || 'inbox');

  if (folder === 'archive') where.push('p.archived = 1');
  else if (folder === 'important') where.push('p.important = 1');
  else if (/^f:\d+$/.test(folder)) {
    where.push('p.folder_id = ?');
    params.push(Number(folder.slice(2)));
  } else where.push('p.archived = 0');

  const q = String(req.query.q || '').trim();
  if (q) {
    where.push('(t.subject LIKE ? OR EXISTS (SELECT 1 FROM msg_messages m WHERE m.thread_id = t.id AND m.body LIKE ?))');
    params.push(`%${q}%`, `%${q}%`);
  }

  if (req.query.user) {
    where.push('EXISTS (SELECT 1 FROM msg_participants x WHERE x.thread_id = t.id AND x.user_id = ?)');
    params.push(Number(req.query.user));
  }

  const rows = db
    .prepare(`${THREAD_SELECT} WHERE ${where.join(' AND ')} ORDER BY t.last_at DESC, t.id DESC LIMIT 400`)
    .all(...params);

  const ids = rows.map((r) => r.id);
  const previews = new Map();
  if (ids.length) {
    const marks = ids.map(() => '?').join(',');
    db.prepare(
      `SELECT p.thread_id, u.full_name FROM msg_participants p JOIN users u ON u.id = p.user_id
       WHERE p.thread_id IN (${marks}) ORDER BY (p.role = 'creator') DESC, u.full_name`
    )
      .all(...ids)
      .forEach((r) => {
        if (!previews.has(r.thread_id)) previews.set(r.thread_id, []);
        previews.get(r.thread_id).push(r.full_name);
      });
  }

  res.json({
    threads: rows.map((r) => ({
      ...r,
      snippet: plainText(r.last_body).slice(0, 160),
      participants_names: previews.get(r.id) || [],
    })),
    counts: countsFor(me),
  });
});

router.get('/msg/threads/:id', (req, res) => {
  const id = Number(req.params.id);
  const me = req.user.id;
  const thread = threadRow(id);
  const part = participant(id, me);
  if (!thread || thread.deleted || !part) {
    return res.status(404).json({ error: 'Съобщението не е намерено или не участвате в него.' });
  }

  // отбелязва се като прочетено ПРЕДИ списъка с участници, за да е точен броячът
  markRead(id, me);

  const messages = db
    .prepare(
      `SELECT m.id, m.body, m.created_at, m.user_id, u.full_name AS author_name, u.role AS author_role
       FROM msg_messages m LEFT JOIN users u ON u.id = m.user_id
       WHERE m.thread_id = ? ORDER BY m.id`
    )
    .all(id);

  const parts = db
    .prepare(
      `SELECT p.user_id, p.role AS member_role, p.last_read_at,
              u.full_name, u.role, u.username,
              (SELECT COUNT(*) FROM msg_messages m WHERE m.thread_id = p.thread_id AND m.user_id <> p.user_id
                 AND (p.last_read_at IS NULL OR m.created_at > p.last_read_at)) AS unread
       FROM msg_participants p JOIN users u ON u.id = p.user_id
       WHERE p.thread_id = ? ORDER BY (p.role = 'creator') DESC, u.full_name`
    )
    .all(id);
  const extra = rolesOf(parts.map((p) => p.user_id));

  const isCreator = thread.created_by === me || part.role === 'creator';
  const canManage = isCreator || isSys(req.user);
  const visibleParticipants = !thread.hide_participants || canManage;

  res.json({
    thread: {
      id: thread.id,
      subject: thread.subject,
      created_at: thread.created_at,
      last_at: thread.last_at,
      locked: !!thread.locked,
      hide_participants: !!thread.hide_participants,
      important: !!part.important,
      archived: !!part.archived,
      folder_id: part.folder_id,
      author_name: thread.author_name,
      created_by: thread.created_by,
    },
    messages: messages.map((m) => ({ ...m, is_me: m.user_id === me })),
    participants: visibleParticipants
      ? parts.map((p) => ({
          user_id: p.user_id,
          name: p.full_name,
          username: p.username,
          roles: roleLabels(p, extra.get(p.user_id)),
          is_creator: p.member_role === 'creator' || p.user_id === thread.created_by,
          unread: p.unread,
        }))
      : [],
    me: {
      id: me,
      is_creator: isCreator,
      can_manage: canManage,
      // Създателят пише и когато отговорите са забранени.
      can_reply: !thread.locked || isCreator || isSys(req.user),
      is_sys: isSys(req.user),
    },
    participants_hidden: !visibleParticipants,
  });
});

router.post('/msg/threads', (req, res) => {
  const body = req.body || {};
  const me = req.user;

  const to = [...new Set((Array.isArray(body.to) ? body.to : [body.to]).map(Number).filter((n) => Number.isInteger(n) && n > 0))]
    .filter((n) => n !== me.id);
  if (!to.length) return res.status(400).json({ error: 'Изберете поне един получател.' });

  const exists = db
    .prepare(`SELECT id FROM users WHERE active = 1 AND id IN (${to.map(() => '?').join(',')})`)
    .all(...to)
    .map((r) => r.id);
  if (!exists.length) return res.status(400).json({ error: 'Избраните получатели не са активни потребители.' });

  const clean = sanitizeHtml(body.body);
  const text = plainText(clean);
  if (!text) return res.status(400).json({ error: 'Съобщението не може да е празно.' });
  if (text.length > MAX_LEN) {
    return res.status(400).json({ error: `Съобщението надвишава ${MAX_LEN} знака.` });
  }

  const at = now();
  const tx = db.transaction(() => {
    const info = db
      .prepare(
        `INSERT INTO msg_threads (subject, created_by, created_at, last_at, last_user_id, locked, hide_participants)
         VALUES (?,?,?,?,?,?,?)`
      )
      .run(
        String(body.subject || '').trim().slice(0, 300) || '(без тема)',
        me.id,
        at,
        at,
        me.id,
        body.lock_replies ? 1 : 0,
        body.hide_participants ? 1 : 0
      );
    const id = info.lastInsertRowid;
    const insPart = db.prepare(
      `INSERT OR IGNORE INTO msg_participants (thread_id, user_id, role, joined_at, last_read_at, important)
       VALUES (?,?,?,?,?,?)`
    );
    insPart.run(id, me.id, 'creator', at, at, body.important ? 1 : 0);
    exists.forEach((uid) => insPart.run(id, uid, 'member', at, null, 0));
    db.prepare('INSERT INTO msg_messages (thread_id, user_id, body, created_at) VALUES (?,?,?,?)').run(
      id,
      me.id,
      clean,
      at
    );
    return id;
  });

  const id = tx();
  audit(req, 'create', 'msg_threads', id, { to: exists, subject: body.subject || '' });
  res.status(201).json({ id });
});

// Отговор в тема
router.post('/msg/threads/:id/messages', (req, res) => {
  const id = Number(req.params.id);
  const me = req.user;
  const thread = threadRow(id);
  const part = participant(id, me.id);
  if (!thread || thread.deleted || !part) {
    return res.status(404).json({ error: 'Съобщението не е намерено.' });
  }

  const isCreator = thread.created_by === me.id || part.role === 'creator';
  if (thread.locked && !isCreator && !isSys(me)) {
    return res.status(403).json({ error: 'Създателят на дискусията е забранил отговорите в нея.' });
  }

  const clean = sanitizeHtml((req.body || {}).body);
  const text = plainText(clean);
  if (!text) return res.status(400).json({ error: 'Съобщението не може да е празно.' });
  if (text.length > MAX_LEN) return res.status(400).json({ error: `Съобщението надвишава ${MAX_LEN} знака.` });

  const at = now();
  const info = db
    .prepare('INSERT INTO msg_messages (thread_id, user_id, body, created_at) VALUES (?,?,?,?)')
    .run(id, me.id, clean, at);
  touch(id, me.id);
  markRead(id, me.id);
  audit(req, 'create', 'msg_messages', info.lastInsertRowid, { thread: id });
  res.status(201).json({ id: info.lastInsertRowid, created_at: at });
});

// Настройки на темата – създател (или системен администратор)
router.put('/msg/threads/:id', (req, res) => {
  const id = Number(req.params.id);
  const thread = threadRow(id);
  const part = participant(id, req.user.id);
  if (!thread || thread.deleted || !part) return res.status(404).json({ error: 'Съобщението не е намерено.' });

  const isCreator = thread.created_by === req.user.id || part.role === 'creator';
  if (!isCreator && !isSys(req.user)) {
    return res.status(403).json({ error: 'Само създателят на дискусията може да променя настройките.' });
  }

  const b = req.body || {};
  const data = {};
  if ('subject' in b) data.subject = String(b.subject || '').trim().slice(0, 300) || '(без тема)';
  if ('lock_replies' in b) data.locked = b.lock_replies ? 1 : 0;
  if ('hide_participants' in b) data.hide_participants = b.hide_participants ? 1 : 0;
  if (!Object.keys(data).length) return res.status(400).json({ error: 'Няма промени.' });

  db.prepare(`UPDATE msg_threads SET ${Object.keys(data).map((k) => `${k} = ?`).join(', ')} WHERE id = ?`).run(
    ...Object.values(data),
    id
  );
  audit(req, 'update', 'msg_threads', id, data);
  res.json({ ok: true, ...data });
});

// Участници – добавяне / премахване
router.post('/msg/threads/:id/participants', (req, res) => {
  const id = Number(req.params.id);
  const thread = threadRow(id);
  const part = participant(id, req.user.id);
  if (!thread || thread.deleted || !part) return res.status(404).json({ error: 'Съобщението не е намерено.' });

  const isCreator = thread.created_by === req.user.id || part.role === 'creator';
  if (!isCreator && !isSys(req.user)) {
    return res.status(403).json({ error: 'Само създателят на дискусията управлява участниците.' });
  }

  const add = [...new Set((req.body.add || []).map(Number).filter((n) => n > 0))];
  const remove = [...new Set((req.body.remove || []).map(Number).filter((n) => n > 0))].filter(
    (n) => n !== thread.created_by
  );

  const tx = db.transaction(() => {
    const ins = db.prepare(
      `INSERT OR IGNORE INTO msg_participants (thread_id, user_id, role, joined_at, last_read_at)
       VALUES (?,?,'member',?,NULL)`
    );
    add.forEach((uid) => {
      if (db.prepare('SELECT 1 FROM users WHERE id = ? AND active = 1').get(uid)) ins.run(id, uid, now());
    });
    remove.forEach((uid) =>
      db.prepare('DELETE FROM msg_participants WHERE thread_id = ? AND user_id = ?').run(id, uid)
    );
  });
  tx();

  audit(req, 'update', 'msg_threads', id, { add, remove });
  res.json({ ok: true });
});

// Напускане
router.post('/msg/threads/:id/leave', (req, res) => {
  const id = Number(req.params.id);
  const thread = threadRow(id);
  const part = participant(id, req.user.id);
  if (!thread || !part) return res.status(404).json({ error: 'Съобщението не е намерено.' });

  const tx = db.transaction(() => {
    db.prepare('DELETE FROM msg_participants WHERE thread_id = ? AND user_id = ?').run(id, req.user.id);
    const rest = db
      .prepare("SELECT user_id FROM msg_participants WHERE thread_id = ? ORDER BY (role = 'creator') DESC, joined_at LIMIT 1")
      .get(id);
    if (!rest) {
      db.prepare('UPDATE msg_threads SET deleted = 1 WHERE id = ?').run(id);
    } else if (thread.created_by === req.user.id) {
      // Създателят напуска – правата преминават към най-стария участник.
      db.prepare("UPDATE msg_participants SET role = 'creator' WHERE thread_id = ? AND user_id = ?").run(id, rest.user_id);
      db.prepare('UPDATE msg_threads SET created_by = ? WHERE id = ?').run(rest.user_id, id);
    }
  });
  tx();
  audit(req, 'update', 'msg_threads', id, { left: req.user.id });
  res.json({ ok: true });
});

// Лични флагове на участника: архив, важна, папка, прочетено
router.post('/msg/threads/:id/flags', (req, res) => {
  const id = Number(req.params.id);
  const part = participant(id, req.user.id);
  if (!part) return res.status(404).json({ error: 'Съобщението не е намерено.' });

  const b = req.body || {};
  const data = {};
  if ('archived' in b) data.archived = b.archived ? 1 : 0;
  if ('important' in b) data.important = b.important ? 1 : 0;
  if ('folder_id' in b) data.folder_id = b.folder_id ? Number(b.folder_id) : null;
  if ('read' in b) data.last_read_at = b.read ? now() : null;
  if (!Object.keys(data).length) return res.status(400).json({ error: 'Няма промени.' });

  db.prepare(
    `UPDATE msg_participants SET ${Object.keys(data).map((k) => `${k} = ?`).join(', ')} WHERE thread_id = ? AND user_id = ?`
  ).run(...Object.values(data), id, req.user.id);
  res.json({ ok: true, counts: countsFor(req.user.id) });
});

// Изтриване: създателят – за всички; останалите – само за себе си
router.delete('/msg/threads/:id', (req, res) => {
  const id = Number(req.params.id);
  const thread = threadRow(id);
  const part = participant(id, req.user.id);
  if (!thread || !part) return res.status(404).json({ error: 'Съобщението не е намерено.' });

  const isCreator = thread.created_by === req.user.id || part.role === 'creator';
  if (isCreator || isSys(req.user)) {
    db.prepare('UPDATE msg_threads SET deleted = 1 WHERE id = ?').run(id);
  } else {
    db.prepare('DELETE FROM msg_participants WHERE thread_id = ? AND user_id = ?').run(id, req.user.id);
  }
  audit(req, 'delete', 'msg_threads', id, { by: req.user.id, whole: isCreator });
  res.json({ ok: true });
});

// Групови операции от кутията
router.post('/msg/bulk', (req, res) => {
  const ids = [...new Set((req.body.ids || []).map(Number).filter((n) => n > 0))];
  const action = String(req.body.action || '');
  const value = req.body.value;
  if (!ids.length) return res.status(400).json({ error: 'Не са избрани съобщения.' });

  const marks = ids.map(() => '?').join(',');
  const mine = db
    .prepare(`SELECT thread_id FROM msg_participants WHERE user_id = ? AND thread_id IN (${marks})`)
    .all(req.user.id, ...ids)
    .map((r) => r.thread_id);
  if (!mine.length) return res.status(404).json({ error: 'Няма избрани ваши съобщения.' });

  const set = (sql, ...args) =>
    db.prepare(`UPDATE msg_participants SET ${sql} WHERE user_id = ? AND thread_id IN (${mine.map(() => '?').join(',')})`)
      .run(...args, req.user.id, ...mine);

  switch (action) {
    case 'archive':
      set('archived = 1');
      break;
    case 'unarchive':
      set('archived = 0');
      break;
    case 'important':
      set('important = 1');
      break;
    case 'unimportant':
      set('important = 0');
      break;
    case 'read':
      set('last_read_at = ?', now());
      break;
    case 'unread':
      set('last_read_at = NULL');
      break;
    case 'folder':
      set('folder_id = ?', value ? Number(value) : null);
      break;
    case 'delete':
      mine.forEach((id) => {
        const t = threadRow(id);
        const p = participant(id, req.user.id);
        if (!t || !p) return;
        if (t.created_by === req.user.id || p.role === 'creator') {
          db.prepare('UPDATE msg_threads SET deleted = 1 WHERE id = ?').run(id);
        } else {
          db.prepare('DELETE FROM msg_participants WHERE thread_id = ? AND user_id = ?').run(id, req.user.id);
        }
      });
      break;
    default:
      return res.status(400).json({ error: 'Непозната операция.' });
  }

  audit(req, 'update', 'msg_threads', null, { action, ids: mine });
  res.json({ ok: true, counts: countsFor(req.user.id) });
});

// ---------------------------------------------------------------- папки
router.get('/msg/folders', (req, res) => {
  res.json(
    db
      .prepare('SELECT * FROM msg_folders WHERE user_id = ? ORDER BY sort, name')
      .all(req.user.id)
  );
});

router.post('/msg/folders', (req, res) => {
  const name = String((req.body || {}).name || '').trim().slice(0, 60);
  if (!name) return res.status(400).json({ error: 'Въведете име на папката.' });
  const info = db
    .prepare('INSERT INTO msg_folders (user_id, name, color) VALUES (?,?,?)')
    .run(req.user.id, name, (req.body || {}).color || null);
  res.status(201).json(db.prepare('SELECT * FROM msg_folders WHERE id = ?').get(info.lastInsertRowid));
});

router.delete('/msg/folders/:id', (req, res) => {
  const id = Number(req.params.id);
  const folder = db.prepare('SELECT * FROM msg_folders WHERE id = ? AND user_id = ?').get(id, req.user.id);
  if (!folder) return res.status(404).json({ error: 'Папката не е намерена.' });
  db.prepare('UPDATE msg_participants SET folder_id = NULL WHERE user_id = ? AND folder_id = ?').run(req.user.id, id);
  db.prepare('DELETE FROM msg_folders WHERE id = ?').run(id);
  res.json({ ok: true });
});

module.exports = router;
module.exports.sanitizeHtml = sanitizeHtml;
module.exports.plainText = plainText;
