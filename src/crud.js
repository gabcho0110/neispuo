'use strict';

const express = require('express');
const { db, audit, currentYear } = require('./db');
const { RESOURCES, ROLES } = require('./meta');
const { canAny } = require('./auth');

const router = express.Router();

// всички заявки към регистрите изискват активна сесия
router.use((req, res, next) => {
  if (!req.user) return res.status(401).json({ error: 'Изисква се вход в системата.' });
  next();
});

// --------------------------------------------------------------- помощни
function tableOf(resource) {
  // основната таблица е тази след FROM в sql
  const m = /FROM\s+([a-z_]+)\s+t/i.exec(resource.sql);
  return m ? m[1] : null;
}

function safeColumns(resource) {
  const set = new Set(resource.columns.map((c) => c.key));
  return set;
}

const columnCache = new Map();
function hasColumn(table, column) {
  if (!columnCache.has(table)) {
    columnCache.set(table, new Set(db.prepare(`PRAGMA table_info(${table})`).all().map((c) => c.name)));
  }
  return columnCache.get(table).has(column);
}

function buildWhere(resource, req) {
  const where = [];
  const params = [];
  const cols = safeColumns(resource);

  (resource.filters || []).forEach((flt) => {
    const raw = req.query[flt.key];
    if (raw === undefined || raw === '' || raw === null) return;
    if (!cols.has(flt.key)) return;
    where.push(`t.${flt.key} = ?`);
    params.push(raw);
  });

  if (req.query.q && resource.search && resource.search.length) {
    const like = `%${String(req.query.q).trim()}%`;
    where.push('(' + resource.search.map((c) => `t.${c} LIKE ?`).join(' OR ') + ')');
    resource.search.forEach(() => params.push(like));
  }

  // допълнителни филтри по година (ако има колона year_id)
  if (req.query.year_id && cols.has('year_id')) {
    where.push('t.year_id = ?');
    params.push(req.query.year_id);
  }

  return { sql: where.length ? ' WHERE ' + where.join(' AND ') : '', params };
}

function csvEscape(v) {
  if (v === null || v === undefined) return '';
  const s = String(v).replace(/"/g, '""');
  return /[";\n]/.test(s) ? `"${s}"` : s;
}

function toCsv(columns, rows) {
  const head = columns.map((c) => csvEscape(c.label)).join(';');
  const body = rows
    .map((r) => columns.map((c) => csvEscape(formatCell(r[c.key], c))).join(';'))
    .join('\r\n');
  return '\uFEFF' + head + '\r\n' + body;
}

function formatCell(v, col) {
  if (v === null || v === undefined) return '';
  if (col.type === 'bool') return Number(v) ? 'да' : 'не';
  if (col.type === 'dow') return ['', 'понеделник', 'вторник', 'сряда', 'четвъртък', 'петък'][Number(v)] || v;
  return v;
}

function cleanPayload(resource, body) {
  const out = {};
  (resource.fields || []).forEach((fld) => {
    if (fld.virtual) return;
    if (!(fld.key in body)) return;
    let v = body[fld.key];
    if (v === '' ) v = null;
    if (fld.type === 'checkbox') v = v === true || v === 1 || v === '1' || v === 'true' ? 1 : 0;
    if (fld.type === 'number' && v !== null && v !== '') v = Number(v);
    if (typeof v === 'string') v = v.trim();
    out[fld.key] = v;
  });
  return out;
}

function validate(resource, data, isCreate) {
  const errors = [];
  (resource.fields || []).forEach((fld) => {
    if (fld.virtual) return;
    if (fld.required && (isCreate || fld.key in data)) {
      if (data[fld.key] === undefined || data[fld.key] === null || data[fld.key] === '') {
        errors.push(`Полето „${fld.label}“ е задължително.`);
      }
    }
  });
  if (data.value !== undefined && data.value !== null && data.value !== '') {
    const v = Number(data.value);
    if (Number.isNaN(v) || v < 2 || v > 6) errors.push('Оценката трябва да е между 2 и 6.');
  }
  return errors;
}

// --------------------------------------------------------------- номерация
function nextDocumentNumber(registerId, dateStr) {
  const year = dateStr ? Number(String(dateStr).slice(0, 4)) : new Date().getFullYear();
  const reg = db.prepare('SELECT * FROM document_registers WHERE id = ?').get(registerId);
  if (!reg) return null;
  let seq = db.prepare('SELECT * FROM document_sequences WHERE register_id = ?').get(registerId);
  if (!seq) {
    db.prepare('INSERT INTO document_sequences (register_id, last_number, year) VALUES (?,0,?)').run(registerId, year);
    seq = { last_number: 0, year };
  }
  const last = seq.year === year ? seq.last_number : 0;
  const next = last + 1;
  db.prepare('UPDATE document_sequences SET last_number = ?, year = ? WHERE register_id = ?').run(next, year, registerId);
  return `${reg.code}-${String(next).padStart(4, '0')}/${year}`;
}

// --------------------------------------------------------------- hooks
const hooks = {
  users: {
    beforeCreate(data, req) {
      const password = String((req.body || {}).password || '');
      if (password.length < 8) {
        throw new Error('Паролата е задължителна и трябва да е поне 8 символа.');
      }
      data.password_hash = require('./auth').hashPassword(password);
      delete data.password;
      delete data.roles;
      if (data.role && !ROLES[data.role]) throw new Error('Невалидна роля.');
      if (data.active === undefined || data.active === null) data.active = 1;
    },
    beforeUpdate(data, req, before) {
      if (req.body.password) {
        if (String(req.body.password).length < 8) {
          throw new Error('Паролата трябва да е поне 8 символа.');
        }
        data.password_hash = require('./auth').hashPassword(req.body.password);
      }
      delete data.password;
      delete data.roles;
      if (data.active === 0 && String(before.id) === String(req.user.id)) {
        throw new Error('Не можете да деактивирате собствения си профил.');
      }
    },
    afterWrite(row, req, action) {
      // основната роля винаги е част от проекта, допълнителните се пазят в user_roles
      const raw = req.body && req.body.roles;
      const roles = raw === undefined
        ? db.prepare('SELECT role FROM user_roles WHERE user_id = ?').all(row.id).map((r) => r.role)
        : (Array.isArray(raw) ? raw : String(raw).split(',')).map((r) => String(r).trim()).filter((r) => ROLES[r]);
      if (!roles.includes(row.role)) roles.push(row.role);
      db.prepare('DELETE FROM user_roles WHERE user_id = ?').run(row.id);
      const ins = db.prepare('INSERT OR IGNORE INTO user_roles (user_id, role) VALUES (?,?)');
      roles.forEach((r) => ins.run(row.id, r));
      if (action === 'update' && row.active === 0) {
        db.prepare('DELETE FROM sessions WHERE user_id = ?').run(row.id);
      }
    },
  },
  documents: {
    beforeCreate(data) {
      if (!data.number && data.register_id) {
        data.number = nextDocumentNumber(data.register_id, data.date);
      }
      if (!data.date) data.date = new Date().toISOString().slice(0, 10);
    },
  },
  students: {
    beforeCreate(data) {
      // Ученикът трябва да е „записан“, за да се появи в дневника на паралелката.
      if (!data.status || !String(data.status).trim()) data.status = 'записан';
      if (!data.form || !String(data.form).trim()) data.form = 'дневна';
      if (!data.enrollment_date) data.enrollment_date = new Date().toISOString().slice(0, 10);
    },
    beforeUpdate(data, req, before) {
      if (data.status !== undefined && (!data.status || !String(data.status).trim())) data.status = 'записан';
      if (data.status && data.status !== before.status) data.status_date = new Date().toISOString().slice(0, 10);
    },
    afterWrite(row, req, action, before) {
      if (action === 'update' && before && before.class_id !== row.class_id) {
        db.prepare(
          'INSERT INTO student_history (student_id, class_id, form, action, from_date, note) VALUES (?,?,?,?,?,?)'
        ).run(
          row.id,
          row.class_id,
          row.form,
          before.class_id ? 'промяна на паралелка' : 'записване',
          new Date().toISOString().slice(0, 10),
          `Автоматичен запис при промяна на паралелка (от ${before.class_id || '—'} на ${row.class_id || '—'}).`
        );
      }
      if (action === 'update' && before && before.status !== row.status) {
        db.prepare(
          'INSERT INTO student_history (student_id, class_id, form, action, from_date, note) VALUES (?,?,?,?,?,?)'
        ).run(row.id, row.class_id, row.form, row.status, new Date().toISOString().slice(0, 10), 'Автоматичен запис при промяна на статус.');
      }
    },
  },
  tickets: {
    beforeCreate(data) {
      if (!data.number) {
        const n = db.prepare('SELECT COUNT(*) c FROM tickets').get().c + 1;
        data.number = `ЗАЯВКА-${String(n).padStart(4, '0')}`;
      }
    },
  },
  excursions: {
    beforeUpdate(data, req, before) {
      if (data.status === 'очаква одобрение' && before.status !== 'очаква одобрение') {
        data.submitted_at = new Date().toISOString().slice(0, 10);
      }
      if (data.status === 'одобрена' && before.status !== 'одобрена') {
        data.approved_at = new Date().toISOString().slice(0, 10);
      }
    },
  },
  grades: {
    checkEdit(req, row) {
      return canEditJournal(req, row, 'grades');
    },
    beforeCreate(data, req) {
      if (!data.teacher_id && req.user.staff_id) data.teacher_id = req.user.staff_id;
      if (!data.class_id && data.student_id) {
        const s = db.prepare('SELECT class_id FROM students WHERE id = ?').get(data.student_id);
        if (s) data.class_id = s.class_id;
      }
      if (!data.year_id) {
        const y = currentYear();
        if (y) data.year_id = y.id;
      }
      data.created_by = req.user.id;
    },
  },
  absences: {
    checkEdit(req, row) {
      return canEditJournal(req, row, 'absences');
    },
    beforeCreate(data) {
      if (!data.class_id && data.student_id) {
        const s = db.prepare('SELECT class_id FROM students WHERE id = ?').get(data.student_id);
        if (s) data.class_id = s.class_id;
      }
      if (!data.year_id) {
        const y = currentYear();
        if (y) data.year_id = y.id;
      }
    },
  },
  lessons: {
    checkEdit(req, row) {
      return canEditJournal(req, row, 'lessons');
    },
    beforeCreate(data, req) {
      if (!data.teacher_id && req.user.staff_id) data.teacher_id = req.user.staff_id;
      if (!data.year_id) {
        const y = currentYear();
        if (y) data.year_id = y.id;
      }
      data.created_by = req.user.id;
    },
  },
  homework: {
    beforeCreate(data, req) {
      if (!data.teacher_id && req.user.staff_id) data.teacher_id = req.user.staff_id;
      if (!data.assigned_date) data.assigned_date = new Date().toISOString().slice(0, 10);
    },
  },
  remarks: {
    beforeCreate(data, req) {
      if (!data.author_id && req.user.staff_id) data.author_id = req.user.staff_id;
      if (!data.date) data.date = new Date().toISOString().slice(0, 10);
    },
  },
  messages: {
    beforeCreate(data, req) {
      data.from_user_id = req.user.id;
    },
  },
  ticket_messages: {
    beforeCreate(data, req) {
      data.author_id = req.user.id;
    },
  },
  excursions_participants: {},
};

/**
 * Правило от публичното ръководство на НЕИСПУО:
 * учител, който не е класен ръководител или администратор, може да коригира
 * въведени от него оценки/теми/отсъствия само в рамките на 1 час.
 */
function canEditJournal(req, row, kind) {
  const role = req.user.role;
  if (['director', 'deputy_academic', 'sysadmin', 'class_teacher'].includes(role)) return true;
  if (role !== 'teacher') return false;
  if (row.created_by && row.created_by === req.user.id) {
    const created = row.created_at ? new Date(row.created_at.replace(' ', 'T')).getTime() : Date.now();
    return Date.now() - created < 60 * 60 * 1000;
  }
  return false;
}

// --------------------------------------------------------------- маршрути
router.get('/meta', (req, res) => {
  const user = req.user;
  const list = Object.entries(RESOURCES)
    .filter(([key]) => canAny(user, key, 'read') || canAny(user, key, 'write'))
    .map(([key, r]) => ({
      key,
      label: r.label,
      group: r.group,
      icon: r.icon,
      restricted: !!r.restricted,
      readOnly: !!r.readOnly,
      noDelete: !!r.noDelete,
      detail: r.detail || null,
      columns: r.columns,
      fields: (r.fields || []).map((fld) => ({
        key: fld.key, label: fld.label, type: fld.type || 'text', required: !!fld.required,
        options: fld.options, ref: fld.ref, help: fld.help, span: fld.span, virtual: fld.virtual,
        default: fld.default,
      })),
      filters: r.filters || [],
      canWrite: canAny(user, key, 'write') && !r.readOnly,
    }));
  res.json({ resources: list, roles: ROLES });
});

router.get('/ref/:key', (req, res) => {
  const key = req.params.key;
  const map = {
    classes: "SELECT id, name || COALESCE(' (' || profile || ')','') AS label FROM classes ORDER BY year_id DESC, grade, letter",
    subjects: 'SELECT id, name AS label FROM subjects ORDER BY name',
    staff: "SELECT id, first_name || ' ' || last_name || COALESCE(' — ' || position,'') AS label FROM staff ORDER BY last_name",
    students: "SELECT s.id, s.first_name || ' ' || s.last_name || COALESCE(' — ' || c.name,'') AS label FROM students s LEFT JOIN classes c ON c.id = s.class_id ORDER BY s.first_name",
    academic_years: 'SELECT id, name AS label FROM academic_years ORDER BY name DESC',
    terms: "SELECT id, name || COALESCE(' (' || start_date || ')','') AS label FROM terms ORDER BY id",
    groups: 'SELECT id, name AS label FROM groups ORDER BY name',
    parents: "SELECT id, first_name || ' ' || last_name AS label FROM parents ORDER BY last_name",
    document_registers: "SELECT id, code || ' — ' || name AS label FROM document_registers ORDER BY code",
    shifts: 'SELECT id, name AS label FROM shifts ORDER BY id',
    positions: 'SELECT id, name AS label FROM positions ORDER BY name',
    curricula: 'SELECT id, name AS label FROM curricula ORDER BY id DESC',
    professions: 'SELECT id, name || COALESCE(\' — \' || code,\'\') AS label FROM professions ORDER BY name',
    users: 'SELECT id, full_name || \' (\' || username || \')\' AS label FROM users ORDER BY full_name',
    support_plans: "SELECT p.id, s.first_name || ' ' || s.last_name || ' — ' || p.kind AS label FROM support_plans p LEFT JOIN students s ON s.id = p.student_id ORDER BY p.id DESC",
    self_evaluations: "SELECT e.id, COALESCE(y.name,'') || ' — ' || e.status AS label FROM self_evaluations e LEFT JOIN academic_years y ON y.id = e.year_id",
    tickets: "SELECT id, COALESCE(number,'') || ' ' || subject AS label FROM tickets ORDER BY id DESC",
    excursions: "SELECT id, COALESCE(number,'') || ' ' || title AS label FROM excursions ORDER BY id DESC",
  };
  const sql = map[key];
  if (!sql) return res.status(404).json({ error: 'Непознат справочник.' });
  res.json(db.prepare(sql).all());
});

router.get('/:resource', (req, res, next) => {
  const key = req.params.resource;
  const resource = RESOURCES[key];
  if (!resource) return next();
  if (!canAny(req.user, key, 'read') && !canAny(req.user, key, 'write')) {
    return res.status(403).json({ error: 'Нямате права за този регистър.' });
  }

  const { sql: whereSql, params } = buildWhere(resource, req);
  let order = resource.order || 't.id DESC';
  if (req.query.sort && safeColumns(resource).has(req.query.sort)) {
    order = `t.${req.query.sort} ${String(req.query.dir).toLowerCase() === 'asc' ? 'ASC' : 'DESC'}`;
  }

  const limit = Math.min(Number(req.query.limit) || 50, 1000);
  const page = Math.max(Number(req.query.page) || 1, 1);
  const offset = (page - 1) * limit;

  const total = db.prepare(`SELECT COUNT(*) c FROM (${resource.sql}${whereSql})`).get(...params).c;
  const rows = db.prepare(`${resource.sql}${whereSql} ORDER BY ${order} LIMIT ? OFFSET ?`).all(...params, limit, offset);

  if (req.query.export === 'csv') {
    const all = db.prepare(`${resource.sql}${whereSql} ORDER BY ${order}`).all(...params);
    audit(req, 'export', key, null, { rows: all.length });
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${key}.csv"`);
    return res.send(toCsv(resource.columns, all));
  }

  res.json({ rows, total, page, limit, pages: Math.ceil(total / limit) || 1 });
});

router.get('/:resource/:id', (req, res, next) => {
  const key = req.params.resource;
  const resource = RESOURCES[key];
  if (!resource) return next();
  if (!canAny(req.user, key, 'read') && !canAny(req.user, key, 'write')) {
    return res.status(403).json({ error: 'Нямате права.' });
  }
  const row = db.prepare(`${resource.sql} WHERE t.id = ?`).get(req.params.id);
  if (!row) return res.status(404).json({ error: 'Записът не е намерен.' });
  res.json(row);
});

router.post('/:resource', (req, res, next) => {
  const key = req.params.resource;
  const resource = RESOURCES[key];
  if (!resource) return next();
  if (!canAny(req.user, key, 'write') || resource.readOnly) {
    return res.status(403).json({ error: 'Нямате права за въвеждане.' });
  }
  const table = tableOf(resource);
  let data = cleanPayload(resource, req.body || {});
  const errors = validate(resource, data, true);
  if (errors.length) return res.status(400).json({ error: errors.join(' ') });

  const hook = hooks[key] || {};
  try {
    if (hook.beforeCreate) hook.beforeCreate(data, req);
    if (!Object.keys(data).length) return res.status(400).json({ error: 'Няма данни за запис.' });
    const cols = Object.keys(data);
    const info = db
      .prepare(`INSERT INTO ${table} (${cols.join(',')}) VALUES (${cols.map(() => '?').join(',')})`)
      .run(...cols.map((c) => data[c]));
    const row = db.prepare(`${resource.sql} WHERE t.id = ?`).get(info.lastInsertRowid);
    audit(req, 'create', key, info.lastInsertRowid, data);
    if (hook.afterWrite) hook.afterWrite(row, req, 'create', null);
    res.status(201).json(row);
  } catch (e) {
    if (/UNIQUE constraint failed/.test(e.message)) {
      return res.status(400).json({ error: 'Вече съществува запис с тези данни (нарушена уникалност).' });
    }
    res.status(400).json({ error: e.message });
  }
});

router.put('/:resource/:id', (req, res, next) => {
  const key = req.params.resource;
  const resource = RESOURCES[key];
  if (!resource) return next();
  if (!canAny(req.user, key, 'write') || resource.readOnly) {
    return res.status(403).json({ error: 'Нямате права за редакция.' });
  }
  const table = tableOf(resource);
  const before = db.prepare(`SELECT * FROM ${table} WHERE id = ?`).get(req.params.id);
  if (!before) return res.status(404).json({ error: 'Записът не е намерен.' });

  const hook = hooks[key] || {};
  if (hook.checkEdit && !hook.checkEdit(req, before)) {
    return res.status(403).json({
      error: 'Редакцията е отказана: изтекъл е едночасовият срок за корекция от учителя. Обърнете се към класния ръководител или администратор.',
    });
  }

  const data = cleanPayload(resource, req.body || {});
  const errors = validate(resource, data, false);
  if (errors.length) return res.status(400).json({ error: errors.join(' ') });
  if (!Object.keys(data).length) return res.status(400).json({ error: 'Няма данни за запис.' });

  try {
    if (hook.beforeUpdate) hook.beforeUpdate(data, req, before);
    if (table !== 'users' && hasColumn(table, 'updated_at')) {
      data.updated_at = new Date().toISOString().replace('T', ' ').slice(0, 19);
    }
    const cols = Object.keys(data);
    db.prepare(`UPDATE ${table} SET ${cols.map((c) => `${c} = ?`).join(', ')} WHERE id = ?`).run(
      ...cols.map((c) => data[c]),
      req.params.id
    );
    const row = db.prepare(`${resource.sql} WHERE t.id = ?`).get(req.params.id);
    audit(req, 'update', key, req.params.id, { changed: data });
    if (hook.afterWrite) hook.afterWrite(row, req, 'update', before);
    res.json(row);
  } catch (e) {
    if (/UNIQUE constraint failed/.test(e.message)) {
      return res.status(400).json({ error: 'Вече съществува запис с тези данни.' });
    }
    res.status(400).json({ error: e.message });
  }
});

router.delete('/:resource/:id', (req, res, next) => {
  const key = req.params.resource;
  const resource = RESOURCES[key];
  if (!resource) return next();
  if (!canAny(req.user, key, 'write') || resource.readOnly) {
    return res.status(403).json({ error: 'Нямате права за изтриване.' });
  }
  if (resource.noDelete) {
    return res.status(400).json({
      error: 'Записите в този регистър не се изтриват. Използвайте анулиране/деактивиране съгласно нормативните изисквания.',
    });
  }
  const table = tableOf(resource);
  const row = db.prepare(`SELECT * FROM ${table} WHERE id = ?`).get(req.params.id);
  if (!row) return res.status(404).json({ error: 'Записът не е намерен.' });
  try {
    db.prepare(`DELETE FROM ${table} WHERE id = ?`).run(req.params.id);
    audit(req, 'delete', key, req.params.id, row);
    res.json({ ok: true });
  } catch (e) {
    res.status(400).json({ error: 'Записът се използва от други данни и не може да бъде изтрит.' });
  }
});

module.exports = router;
module.exports.nextDocumentNumber = nextDocumentNumber;
