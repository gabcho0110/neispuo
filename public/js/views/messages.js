// Модул „Съобщения“ – кутия, ново съобщение и дискусия.
import { api, esc, icon, initials, toast, modal, confirmDialog, $, $$ } from '../core.js';

const MAX_LEN = 15000;

const state = {
  folder: 'inbox',
  q: '',
  user: '',
  selected: new Set(),
  recipients: [],
};

// ------------------------------------------------------------------ помощни
function fmtWhen(ts) {
  if (!ts) return '—';
  const s = String(ts);
  const date = s.slice(0, 10);
  const time = s.slice(11, 16);
  const today = new Date().toISOString().slice(0, 10);
  if (date === today) return `<span class="msg-when"><span class="ic">🕘</span>${esc(time)}</span>`;
  const [y, m, d] = date.split('-');
  return `<span class="msg-when"><span class="ic">🗓</span>${d}.${m}.${y}</span>`;
}

function fmtFull(ts) {
  if (!ts) return '';
  const s = String(ts);
  const [y, m, d] = s.slice(0, 10).split('-');
  return `${s.slice(11, 19)} · ${d}.${m}.${y}`;
}

const ROLE_ICON = {
  sysadmin: 'key',
  director: 'award',
  deputy_academic: 'shield',
  deputy_admin: 'shield',
  teacher: 'user',
  class_teacher: 'user',
  student: 'book',
  parent: 'family',
  accountant: 'briefcase',
  admin_staff: 'clipboard',
  counselor: 'heart',
  resource_teacher: 'heart',
  medical: 'heart',
};

function roleMarks(roles) {
  return (roles || [])
    .slice(0, 4)
    .map((r) => `<span class="msg-role-ic" title="${esc(r)}">${icon(ROLE_ICON[r] || 'user')}</span>`)
    .join('');
}

function avatar(name, cls = '') {
  return `<span class="msg-avatar ${cls}">${esc(initials(name))}</span>`;
}

function folderIcon(key) {
  if (key === 'inbox') return 'mail';
  if (key === 'archive') return 'layers';
  if (key === 'important') return 'bell';
  return 'file';
}

// ------------------------------------------------------------------ кутия
export async function renderMessages(view, appState, route) {
  if (route.sub === 'new') return renderCompose(view, appState);
  if (route.sub === 'thread') return renderThread(view, appState, Number(route.id));
  return renderInbox(view, appState);
}

async function renderInbox(view) {
  const boot = await api('/msg/bootstrap');
  const params = new URLSearchParams();
  params.set('folder', state.folder);
  if (state.q) params.set('q', state.q);
  if (state.user) params.set('user', state.user);
  const data = await api(`/msg/threads?${params.toString()}`);

  const counts = data.counts || boot.counts;
  const folders = boot.folders || [];

  const folderItem = (key, label, count, extra = '') => `
    <button class="msg-folder ${state.folder === key ? 'active' : ''}" data-folder="${key}">
      <span class="fi">${icon(folderIcon(key))}</span>
      <span class="fl">${esc(label)}</span>
      ${count ? `<span class="fc">${count}</span>` : ''}
      ${extra}
    </button>`;

  const rows = (data.threads || [])
    .map((t) => {
      const names = t.participants_names || [];
      const preview = names.slice(0, 2).join(', ') + (names.length > 2 ? ` +${names.length - 2}` : '');
      return `<tr class="msg-row ${t.unread ? 'unread' : ''} ${t.important ? 'red' : ''}" data-id="${t.id}">
        <td class="msg-check"><input type="checkbox" data-check="${t.id}" ${state.selected.has(t.id) ? 'checked' : ''}></td>
        <td class="msg-from">
          <span class="msg-env">${icon('mail')}</span>
          <span class="msg-author">${esc(t.author_name || '—')}</span>
        </td>
        <td class="msg-subj">
          <span class="s">${esc(t.subject || '(без тема)')}</span>
          <span class="snip">${esc(t.snippet || '')}</span>
        </td>
        <td class="msg-last">${esc(t.last_sender_name || '—')}</td>
        <td class="msg-parts" title="${esc(names.join(', '))}">
          ${icon('users')} <span>${names.length > 1 ? names.length : t.participants_count}</span>
          <span class="pn">${esc(preview)}</span>
        </td>
        <td class="msg-date">${fmtWhen(t.last_at)}</td>
      </tr>`;
    })
    .join('');

  view.innerHTML = `
    <div class="page-head">
      <div>
        <h1>Съобщения</h1>
        <div class="sub">${counts.unread ? `${counts.unread} непрочетени` : 'Всичко е прочетено'} · ${data.threads.length} теми</div>
      </div>
      <div class="actions">
        <a class="btn btn-primary" href="#/messages/new">${icon('plus')} Ново съобщение</a>
      </div>
    </div>

    <div class="msg-layout">
      <aside class="msg-folders">
        <a class="msg-new" href="#/messages/new">${icon('plus')} Ново съобщение</a>
        <div class="msg-folder-group">
          ${folderItem('inbox', 'Кутия', counts.inbox)}
          ${folderItem('archive', 'Архив', counts.archive)}
          ${folderItem('important', 'ВАЖНО', counts.important)}
        </div>
        <div class="msg-folder-sep"></div>
        <div class="msg-folder-group">
          ${folders
            .map(
              (f) => `<div class="msg-folder-row">
                ${folderItem('f:' + f.id, f.name, f.count)}
                <button class="msg-folder-del" data-del-folder="${f.id}" title="Изтрий папката">✕</button>
              </div>`
            )
            .join('')}
          <button class="msg-add-folder" id="msg-add-folder">${icon('plus')} Добави папка</button>
        </div>
      </aside>

      <div class="card msg-card">
        <div class="msg-toolbar">
          <details class="msg-menu" id="msg-menu">
            <summary class="btn btn-sm">Операции ▾</summary>
            <div class="msg-menu-list">
              <button data-op="read">${icon('check')} Маркирай като прочетено</button>
              <button data-op="unread">${icon('mail')} Маркирай като непрочетено</button>
              <button data-op="important">${icon('bell')} Маркирай като важна</button>
              <button data-op="unimportant">${icon('bell')} Премахни важност</button>
              <button data-op="archive">${icon('layers')} Премести в архив</button>
              <button data-op="unarchive">${icon('refresh')} Върни от архив</button>
              <button data-op="folder">${icon('file')} Премести в папка…</button>
              <button data-op="delete" class="danger">${icon('logout')} Изтрий</button>
            </div>
          </details>

          <div class="search msg-search">${icon('search')}<input id="msg-q" placeholder="Търсене в съобщенията…" value="${esc(state.q)}"></div>

          <div class="spacer"></div>

          <select id="msg-user-filter" class="msg-user-filter">
            <option value="">Изберете потребител</option>
          </select>
          <button class="btn btn-sm" id="msg-filters">${icon('search')} Филтри</button>
        </div>

        <div class="table-wrap">
          <table class="data msg-table">
            <thead>
              <tr>
                <th class="msg-check"><input type="checkbox" id="msg-all"></th>
                <th>Автор</th>
                <th>Тема</th>
                <th>Последен подател</th>
                <th>Участници</th>
                <th>Дата</th>
              </tr>
            </thead>
            <tbody>
              ${rows || `<tr><td class="empty" colspan="6">Няма съобщения в тази папка.</td></tr>`}
            </tbody>
          </table>
        </div>
      </div>
    </div>`;

  // ---- папки
  $$('[data-folder]', view).forEach((b) =>
    b.addEventListener('click', () => {
      state.folder = b.dataset.folder;
      state.selected.clear();
      renderInbox(view);
    })
  );

  $('#msg-add-folder', view)?.addEventListener('click', () => {
    modal({
      title: 'Нова папка',
      body: `<label class="field"><span>Име на папката</span><input name="name" type="text" placeholder="напр. Дневници"></label>`,
      submitText: 'Създай',
      onSubmit: async (v) => {
        if (!String(v.name || '').trim()) throw new Error('Въведете име на папката.');
        await api('/msg/folders', { method: 'POST', body: { name: v.name } });
        toast('Папката е създадена.', 'ok');
        renderInbox(view);
      },
    });
  });

  $$('[data-del-folder]', view).forEach((b) =>
    b.addEventListener('click', async (e) => {
      e.stopPropagation();
      const ok = await confirmDialog('Изтриване на папка', 'Съобщенията в нея остават в кутията.', 'Изтрий');
      if (!ok) return;
      await api(`/msg/folders/${b.dataset.delFolder}`, { method: 'DELETE' });
      if (state.folder === 'f:' + b.dataset.delFolder) state.folder = 'inbox';
      renderInbox(view);
    })
  );

  // ---- търсене
  const q = $('#msg-q', view);
  let timer;
  q?.addEventListener('input', () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      state.q = q.value.trim();
      renderInbox(view);
    }, 350);
  });

  // ---- филтър по потребител
  const sel = $('#msg-user-filter', view);
  if (sel) {
    const users = await api('/msg/users?q=').catch(() => []);
    users.forEach((u) => sel.appendChild(new Option(u.name, u.id)));
    sel.value = state.user;
    sel.addEventListener('change', () => {
      state.user = sel.value;
      renderInbox(view);
    });
  }
  $('#msg-filters', view)?.addEventListener('click', () => {
    state.q = '';
    state.user = '';
    renderInbox(view);
  });

  // ---- избор
  const syncAll = () => {
    const all = $('#msg-all', view);
    if (!all) return;
    const boxes = $$('[data-check]', view);
    all.checked = boxes.length > 0 && boxes.every((b) => b.checked);
    all.indeterminate = !all.checked && boxes.some((b) => b.checked);
  };
  $$('[data-check]', view).forEach((cb) =>
    cb.addEventListener('click', (e) => {
      e.stopPropagation();
      const id = Number(cb.dataset.check);
      if (cb.checked) state.selected.add(id);
      else state.selected.delete(id);
      syncAll();
    })
  );
  $('#msg-all', view)?.addEventListener('click', (e) => {
    e.stopPropagation();
    const on = e.target.checked;
    $$('[data-check]', view).forEach((cb) => {
      cb.checked = on;
      const id = Number(cb.dataset.check);
      if (on) state.selected.add(id);
      else state.selected.delete(id);
    });
    syncAll();
  });

  // ---- отваряне на тема
  $$('.msg-row', view).forEach((tr) => {
    tr.addEventListener('click', (e) => {
      if (e.target.closest('.msg-check')) return;
      location.hash = `#/messages/t/${tr.dataset.id}`;
    });
  });

  // ---- операции
  const runBulk = async (action, value) => {
    if (!state.selected.size) {
      toast('Изберете поне едно съобщение.', 'error');
      return;
    }
    try {
      await api('/msg/bulk', { method: 'POST', body: { ids: [...state.selected], action, value } });
      state.selected.clear();
      toast('Готово.', 'ok');
      renderInbox(view);
    } catch (e) {
      toast(e.message, 'error');
    }
  };

  $$('#msg-menu [data-op]', view).forEach((b) =>
    b.addEventListener('click', async () => {
      const op = b.dataset.op;
      $('#msg-menu', view)?.removeAttribute('open');
      if (op === 'folder') {
        if (!state.selected.size) return toast('Изберете поне едно съобщение.', 'error');
        const list = folders.length
          ? folders.map((f) => `<option value="${f.id}">${esc(f.name)}</option>`).join('')
          : '<option value="">Няма създадени папки</option>';
        modal({
          title: 'Преместване в папка',
          body: `<label class="field"><span>Папка</span><select name="folder_id">${list}</select></label>`,
          submitText: 'Премести',
          onSubmit: async (v) => {
            await runBulk('folder', v.folder_id || null);
          },
        });
        return;
      }
      runBulk(op);
    })
  );

  syncAll();
}

// ------------------------------------------------------------------ композер
async function renderCompose(view) {
  state.recipients = [];

  view.innerHTML = `
    <div class="msg-compose-head">
      <h1>${icon('edit')} Ново съобщение</h1>
      <div class="actions">
        <a class="btn" href="#/messages">‹ Назад</a>
        <button class="btn" id="cmp-plain" title="Премахни форматирането">A</button>
        <button class="btn" id="cmp-attach" title="Прикачи файл">📎</button>
        <button class="btn" id="cmp-preview">👁 Преглед</button>
        <button class="btn btn-primary" id="cmp-send">➤ Изпрати</button>
      </div>
    </div>

    <div class="card msg-compose">
      <div class="msg-field msg-to-field">
        <label>До:</label>
        <div class="msg-recipients" id="cmp-to">
          <input id="cmp-to-input" type="text" autocomplete="off" placeholder="Търсене по име…">
        </div>
        <div class="msg-suggest hidden" id="cmp-suggest"></div>
      </div>

      <div class="msg-field">
        <label>Тема:</label>
        <input id="cmp-subject" type="text" placeholder="Тема на съобщението">
      </div>

      <div class="msg-field msg-flag">
        <label>Забрани отговори <span class="info" title="Само вие ще можете да пишете в дискусията.">i</span> :</label>
        <button type="button" class="msg-toggle" data-flag="lock_replies" data-on="0">НЕ</button>
      </div>
      <div class="msg-field msg-flag">
        <label>Скрий участници <span class="info" title="Останалите няма да виждат кой участва.">i</span> :</label>
        <button type="button" class="msg-toggle" data-flag="hide_participants" data-on="0">НЕ</button>
      </div>
      <div class="msg-field msg-flag">
        <label>Маркирай като червена <span class="info" title="Съобщението се откроява в кутията.">i</span> :</label>
        <button type="button" class="msg-toggle" data-flag="important" data-on="0">НЕ</button>
      </div>

      <div class="msg-editor">
        <div class="msg-rt">
          <button type="button" data-cmd="bold" title="Полудебел"><b>B</b></button>
          <button type="button" data-cmd="italic" title="Курсив"><i>I</i></button>
          <button type="button" data-cmd="underline" title="Подчертан"><u>U</u></button>
          <span class="sep"></span>
          <button type="button" data-cmd="insertUnorderedList" title="Списък">•</button>
          <button type="button" data-cmd="insertOrderedList" title="Номериран списък">1.</button>
          <button type="button" data-cmd="outdent" title="Намали отстъп">⇤</button>
          <button type="button" data-cmd="indent" title="Увеличи отстъп">⇥</button>
          <span class="sep"></span>
          <input type="color" id="cmp-color" value="#1b2a3b" title="Цвят на текста">
          <button type="button" data-cmd="createLink" title="Връзка">🔗</button>
        </div>
        <div class="msg-body" id="cmp-body" contenteditable="true" role="textbox" aria-multiline="true"></div>
        <div class="msg-counter"><b id="cmp-count">0</b> / ${MAX_LEN} · Форматирането на текста оказва влияние на използвания брой символи!</div>
      </div>
    </div>`;

  // ---- получатели
  const toBox = $('#cmp-to', view);
  const input = $('#cmp-to-input', view);
  const suggest = $('#cmp-suggest', view);

  const drawChips = () => {
    $$('.msg-chip', toBox).forEach((c) => c.remove());
    state.recipients.forEach((r) => {
      const chip = document.createElement('span');
      chip.className = 'msg-chip';
      chip.innerHTML = `<span class="nm">${esc(r.name)}</span><button type="button" data-rm="${r.id}" aria-label="Премахни">✕</button>`;
      chip.title = r.roles.join(', ');
      toBox.insertBefore(chip, input);
    });
  };
  drawChips();

  toBox.addEventListener('click', (e) => {
    const rm = e.target.closest('[data-rm]');
    if (rm) {
      state.recipients = state.recipients.filter((r) => r.id !== Number(rm.dataset.rm));
      drawChips();
      return;
    }
    input.focus();
  });

  let usersCache = null;
  const loadUsers = async () => {
    if (!usersCache) usersCache = await api('/msg/users?q=').catch(() => []);
    return usersCache;
  };

  const showSuggest = (list) => {
    if (!list.length) {
      suggest.classList.add('hidden');
      suggest.innerHTML = '';
      return;
    }
    suggest.innerHTML = list
      .map(
        (u) => `<button type="button" data-add="${u.id}">
          ${avatar(u.name, 'sm')}
          <span class="nm">${esc(u.name)}</span>
          <span class="rl">${esc(u.roles.join(', '))}</span>
        </button>`
      )
      .join('');
    suggest.classList.remove('hidden');
  };

  const refreshSuggest = async () => {
    const q = input.value.trim().toLowerCase();
    const all = await loadUsers();
    const chosen = new Set(state.recipients.map((r) => r.id));
    const list = all
      .filter((u) => !chosen.has(u.id))
      .filter((u) => !q || u.name.toLowerCase().includes(q) || u.username.toLowerCase().includes(q))
      .slice(0, 8);
    showSuggest(list);
  };

  input.addEventListener('input', refreshSuggest);
  input.addEventListener('focus', refreshSuggest);
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Backspace' && !input.value && state.recipients.length) {
      state.recipients.pop();
      drawChips();
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      const first = suggest.querySelector('[data-add]');
      if (first) first.click();
    }
  });
  suggest.addEventListener('click', (e) => {
    const b = e.target.closest('[data-add]');
    if (!b) return;
    const all = usersCache || [];
    const u = all.find((x) => x.id === Number(b.dataset.add));
    if (u && !state.recipients.some((r) => r.id === u.id)) {
      state.recipients.push(u);
      drawChips();
    }
    input.value = '';
    suggest.classList.add('hidden');
    input.focus();
  });
  document.addEventListener('click', function hideSuggest(ev) {
    if (!suggest.isConnected) {
      document.removeEventListener('click', hideSuggest);
      return;
    }
    if (!suggest.contains(ev.target) && ev.target !== input) suggest.classList.add('hidden');
  });

  // ---- превключватели
  $$('.msg-toggle', view).forEach((b) =>
    b.addEventListener('click', () => {
      const on = b.dataset.on === '1';
      b.dataset.on = on ? '0' : '1';
      b.textContent = on ? 'НЕ' : 'ДА';
      b.classList.toggle('on', !on);
    })
  );

  // ---- редактор
  const body = $('#cmp-body', view);
  const count = $('#cmp-count', view);
  const updateCount = () => {
    const n = (body.innerText || '').replace(/\u00a0/g, ' ').length;
    count.textContent = n;
    count.parentElement.classList.toggle('over', n > MAX_LEN);
  };
  body.addEventListener('input', updateCount);

  $$('.msg-rt [data-cmd]', view).forEach((b) =>
    b.addEventListener('click', () => {
      body.focus();
      const cmd = b.dataset.cmd;
      if (cmd === 'createLink') {
        const url = prompt('Адрес на връзката (https://…)');
        if (!url) return;
        document.execCommand('createLink', false, url);
      } else {
        document.execCommand(cmd, false, null);
      }
      updateCount();
    })
  );
  $('#cmp-color', view)?.addEventListener('change', (e) => {
    body.focus();
    document.execCommand('foreColor', false, e.target.value);
  });

  // ---- plain / preview
  $('#cmp-plain', view)?.addEventListener('click', () => {
    const text = body.innerText;
    body.textContent = text;
    updateCount();
  });
  $('#cmp-preview', view)?.addEventListener('click', () => {
    modal({
      title: $('#cmp-subject', view).value || '(без тема)',
      body: `<div class="msg-preview">
        <div class="msg-preview-to">До: ${state.recipients.map((r) => esc(r.name)).join(', ') || '<span class="muted">—</span>'}</div>
        <div class="msg-text">${body.innerHTML || '<span class="muted">Празно съобщение</span>'}</div>
      </div>`,
      footer: false,
      wide: true,
    });
  });

  // ---- изпращане
  $('#cmp-send', view)?.addEventListener('click', async () => {
    const subject = $('#cmp-subject', view).value.trim();
    if (!state.recipients.length) return toast('Изберете поне един получател.', 'error');
    const text = (body.innerText || '').trim();
    if (!text) return toast('Напишете съобщение.', 'error');
    if (text.length > MAX_LEN) return toast(`Съобщението надвишава ${MAX_LEN} знака.`, 'error');

    const flags = {};
    $$('.msg-toggle', view).forEach((b) => {
      flags[b.dataset.flag] = b.dataset.on === '1';
    });

    const btn = $('#cmp-send', view);
    btn.disabled = true;
    try {
      const res = await api('/msg/threads', {
        method: 'POST',
        body: {
          to: state.recipients.map((r) => r.id),
          subject,
          body: body.innerHTML,
          lock_replies: !!flags.lock_replies,
          hide_participants: !!flags.hide_participants,
          important: !!flags.important,
        },
      });
      toast('Съобщението е изпратено.', 'ok');
      location.hash = `#/messages/t/${res.id}`;
    } catch (e) {
      toast(e.message, 'error');
    } finally {
      btn.disabled = false;
    }
  });
}

// ------------------------------------------------------------------ дискусия
async function renderThread(view, appState, id) {
  if (!id) return (view.innerHTML = '<div class="alert alert-error">Липсва съобщение.</div>');
  const d = await api(`/msg/threads/${id}`);
  const t = d.thread;

  const messages = d.messages
    .map(
      (m) => `<div class="msg-item ${m.is_me ? 'mine' : ''}">
        ${avatar(m.author_name || '—')}
        <div class="msg-bubble">
          <div class="msg-meta">
            <span class="nm">${esc(m.author_name || 'Изтрит потребител')}</span>
            <span class="tm">🕘 ${esc(String(m.created_at || '').slice(11, 19))}</span>
            <span class="dt">🗓 ${esc(String(m.created_at || '').slice(8, 10))}.${esc(String(m.created_at || '').slice(5, 7))}.${esc(String(m.created_at || '').slice(0, 4))}</span>
          </div>
          <div class="msg-text">${m.body}</div>
        </div>
      </div>`
    )
    .join('');

  const participants = d.participants.length
    ? `<div class="msg-participants card" id="msg-parts">
        <div class="msg-parts-head">
          <h3>${icon('users')} УЧАСТНИЦИ (${d.participants.length})</h3>
          <button class="btn btn-ghost btn-sm" id="msg-parts-toggle">— Скрий</button>
        </div>
        <div class="msg-parts-list">
          ${d.participants
            .map(
              (p) => `<div class="msg-part-row">
                ${avatar(p.name, 'sm')}
                <div class="pn">
                  <div class="nm">${esc(p.name)}${p.is_creator ? ' <span class="msg-owner" title="Създател на дискусията">✎</span>' : ''}</div>
                  <div class="rl">${roleMarks(p.roles)} ${esc(p.roles.join(', '))}</div>
                </div>
                <div class="st">${p.unread ? `${p.unread} ✉ Непрочетени` : '✓ Прочетено'}</div>
              </div>`
            )
            .join('')}
        </div>
      </div>`
    : d.participants_hidden
      ? `<div class="msg-hidden-note">${icon('shield')} Участниците са скрити от създателя на дискусията.</div>`
      : '';

  const replyBox = d.me.can_reply
    ? `<div class="msg-reply">
        <div class="msg-reply-head">
          <span class="rl-title">Отговор</span>
          <span class="spacer"></span>
          <button class="btn btn-sm" data-rcmd="bold" title="Полудебел"><b>B</b></button>
          <button class="btn btn-sm" data-rcmd="italic" title="Курсив"><i>I</i></button>
          <button class="btn btn-sm" data-rcmd="underline" title="Подчертан"><u>U</u></button>
          <button class="btn btn-sm" id="th-preview">👁 Преглед</button>
          <button class="btn btn-primary btn-sm" id="th-send">➤ Изпрати</button>
        </div>
        <div class="msg-body" id="th-body" contenteditable="true" role="textbox" aria-multiline="true"></div>
        <div class="msg-counter"><b id="th-count">0</b> / ${MAX_LEN} · Форматирането на текста оказва влияние на използвания брой символи!</div>
      </div>`
    : `<div class="msg-locked">Създателят на дискусията е забранил отговорите в нея.</div>`;

  view.innerHTML = `
    <div class="msg-thread-head">
      <h1><span class="th-ico">${icon('mail')}</span> ${esc(t.subject || '(без тема)')}</h1>
      <div class="actions">
        <a class="btn" href="#/messages">‹ Назад</a>
        <button class="btn btn-danger" id="th-leave">${icon('logout')} Напусни</button>
        <button class="btn" id="th-parts-btn">${icon('users')} Участници</button>
        <button class="btn" id="th-settings">${icon('edit')} Настройки</button>
        <button class="btn btn-danger" id="th-delete">✕ Изтрий</button>
      </div>
    </div>

    <div class="msg-thread card">
      ${t.important ? '<div class="msg-flag-red">Маркирано като важна</div>' : ''}
      <div class="msg-list">${messages || '<div class="empty-state">Няма съобщения.</div>'}</div>
      ${replyBox}
    </div>
    ${participants}`;

  // ---- участници: скрий / покажи
  $('#msg-parts-toggle', view)?.addEventListener('click', (e) => {
    const list = $('.msg-parts-list', view);
    const hidden = list.classList.toggle('hidden');
    e.target.textContent = hidden ? '+ Покажи' : '— Скрий';
  });
  $('#th-parts-btn', view)?.addEventListener('click', () => {
    const box = $('#msg-parts', view);
    if (box) {
      box.scrollIntoView({ behavior: 'smooth', block: 'center' });
      $('.msg-parts-list', box).classList.remove('hidden');
    } else {
      openParticipants(id, d, () => renderThread(view, appState, id));
    }
  });

  // ---- отговор
  const body = $('#th-body', view);
  if (body) {
    const count = $('#th-count', view);
    const upd = () => {
      const n = (body.innerText || '').replace(/\u00a0/g, ' ').length;
      count.textContent = n;
      count.parentElement.classList.toggle('over', n > MAX_LEN);
    };
    body.addEventListener('input', upd);

    $$('[data-rcmd]', view).forEach((b) =>
      b.addEventListener('click', () => {
        body.focus();
        document.execCommand(b.dataset.rcmd, false, null);
      })
    );

    const send = async () => {
      const text = (body.innerText || '').trim();
      if (!text) return toast('Напишете отговор.', 'error');
      try {
        await api(`/msg/threads/${id}/messages`, { method: 'POST', body: { body: body.innerHTML } });
        renderThread(view, appState, id);
      } catch (e) {
        toast(e.message, 'error');
      }
    };
    $('#th-send', view)?.addEventListener('click', send);
    $('#th-preview', view)?.addEventListener('click', () =>
      modal({
        title: t.subject || '(без тема)',
        body: `<div class="msg-preview"><div class="msg-text">${body.innerHTML || '<span class="muted">Празно</span>'}</div></div>`,
        footer: false,
        wide: true,
      })
    );
  }

  // ---- действия
  $('#th-settings', view)?.addEventListener('click', () => openSettings(id, d, () => renderThread(view, appState, id)));

  $('#th-leave', view)?.addEventListener('click', async () => {
    const ok = await confirmDialog(
      'Напускане на дискусията',
      d.me.is_creator
        ? 'Вие сте създател. Правата ще преминат към най-стария участник.'
        : 'Съобщението ще изчезне от вашата кутия.',
      'Напусни'
    );
    if (!ok) return;
    try {
      await api(`/msg/threads/${id}/leave`, { method: 'POST' });
      toast('Напуснахте дискусията.', 'ok');
      location.hash = '#/messages';
    } catch (e) {
      toast(e.message, 'error');
    }
  });

  $('#th-delete', view)?.addEventListener('click', async () => {
    const ok = await confirmDialog(
      'Изтриване',
      d.me.is_creator ? 'Дискусията ще бъде изтрита за всички участници.' : 'Съобщението ще изчезне от вашата кутия.',
      'Изтрий'
    );
    if (!ok) return;
    try {
      await api(`/msg/threads/${id}`, { method: 'DELETE' });
      toast('Изтрито.', 'ok');
      location.hash = '#/messages';
    } catch (e) {
      toast(e.message, 'error');
    }
  });
}

function openSettings(id, d, done) {
  const t = d.thread;
  modal({
    title: 'Настройки на дискусията',
    body: `<form class="form-grid" onsubmit="return false">
      <label class="field span-2"><span>Тема</span><input name="subject" type="text" value="${esc(t.subject || '')}"></label>
      <label class="field"><span>Забрани отговори</span>
        <select name="lock_replies"><option value="0" ${!t.locked ? 'selected' : ''}>не</option><option value="1" ${t.locked ? 'selected' : ''}>да</option></select>
      </label>
      <label class="field"><span>Скрий участници</span>
        <select name="hide_participants"><option value="0" ${!t.hide_participants ? 'selected' : ''}>не</option><option value="1" ${t.hide_participants ? 'selected' : ''}>да</option></select>
      </label>
      <label class="field"><span>Маркирай като червена</span>
        <select name="important"><option value="0" ${!t.important ? 'selected' : ''}>не</option><option value="1" ${t.important ? 'selected' : ''}>да</option></select>
      </label>
      <div class="span-2 small muted" style="padding-top:6px">
        Когато отговорите са забранени, само вие можете да пишете в дискусията.
      </div>
    </form>`,
    submitText: 'Запази',
    onSubmit: async (v) => {
      const flags = {};
      if (!d.me.can_manage) {
        throw new Error('Само създателят на дискусията може да променя тези настройки.');
      }
      await api(`/msg/threads/${id}`, {
        method: 'PUT',
        body: {
          subject: v.subject,
          lock_replies: v.lock_replies === '1',
          hide_participants: v.hide_participants === '1',
        },
      });
      await api(`/msg/threads/${id}/flags`, { method: 'POST', body: { important: v.important === '1' } });
      toast('Настройките са запазени.', 'ok');
      done();
    },
  });
}

async function openParticipants(id, d, done) {
  const all = await api('/msg/users?q=').catch(() => []);
  const inThread = new Set(d.participants.map((p) => p.user_id));
  const me = d.me;

  if (!me.can_manage) {
    toast('Само създателят управлява участниците.', 'error');
    return;
  }

  modal({
    title: 'Участници в дискусията',
    body: `<div class="msg-pick">
      <div class="msg-pick-list">
        ${all
          .map(
            (u) => `<label class="msg-pick-row">
              <input type="checkbox" name="p" value="${u.id}" ${inThread.has(u.id) ? 'checked' : ''} ${u.id === me.id ? 'disabled' : ''}>
              ${avatar(u.name, 'sm')}
              <span class="nm">${esc(u.name)}</span>
              <span class="rl">${esc(u.roles.join(', '))}</span>
            </label>`
          )
          .join('')}
      </div>
    </div>`,
    submitText: 'Запази участниците',
    wide: true,
    onSubmit: async (v, box) => {
      const checked = Array.from(box.querySelectorAll('input[name=p]:checked')).map((i) => Number(i.value));
      const add = checked.filter((x) => !inThread.has(x));
      const remove = [...inThread].filter((x) => !checked.includes(x));
      await api(`/msg/threads/${id}/participants`, { method: 'POST', body: { add, remove } });
      toast('Участниците са обновени.', 'ok');
      done();
    },
  });
}
