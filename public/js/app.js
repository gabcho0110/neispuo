import { api, $, esc, icon, initials, toast, setToken } from './core.js';
import { renderResource, renderStudent } from './views/crud.js';
import { renderDashboard, renderControl, renderInstitution, renderYear } from './views/dashboard.js';
import { renderJournal } from './views/journal.js';
import { renderObrazec1, renderReports, renderPortal } from './views/reports.js';
import { renderJournalCheck } from './views/school.js';
import { renderMessages } from './views/messages.js';

export const state = {
  user: null,
  institution: null,
  year: null,
  classes: [],
  roles: {},
  meta: [],
  byKey: {},
};

const CUSTOM_PAGES = [
  { key: 'dashboard', label: 'Начало', icon: 'dashboard', group: 'Начало', perm: 'dashboard' },
  { key: 'control', label: 'Контрол на директора', icon: 'shield', group: 'Начало', perm: 'control' },
  { key: 'portal', label: 'Портал за родители и ученици', icon: 'heart', group: 'Начало', perm: 'portal' },
  { key: 'institution', label: 'Институция и профил', icon: 'file', group: 'Институция', perm: 'institution', first: true },
  { key: 'obrazec1', label: 'Списък-образец № 1', icon: 'clipboard', group: 'Институция', perm: 'obrazec1', first: true },
  { key: 'year', label: 'Нова учебна година', icon: 'refresh', group: 'Институция', perm: 'year_rollover' },
  { key: 'journal', label: 'Дневник', icon: 'book', group: 'Дневник', perm: 'lessons', first: true },
  { key: 'journalcheck', label: 'Проверка на дневници', icon: 'shield', group: 'Дневник', perm: 'control' },
  { key: 'reports', label: 'Справки и статистика', icon: 'activity', group: 'Справки', perm: 'reports', first: true },
  { key: 'messages', label: 'Съобщения', icon: 'mail', group: 'Администрация', perm: 'messages' },
];

const GROUP_ORDER = [
  'Начало', 'Институция', 'Деца и ученици', 'Персонал', 'Дневник',
  'Физическа среда', 'Учебници', 'Списък на професиите', 'Документация',
  'Справки', 'Оценка и самооценка', 'Подкрепа за личностно развитие',
  'Екскурзии и извънучилищни дейности', 'Администрация',
];

const VIEWS = {
  dashboard: renderDashboard,
  control: renderControl,
  institution: renderInstitution,
  obrazec1: renderObrazec1,
  year: renderYear,
  journal: renderJournal,
  journalcheck: renderJournalCheck,
  reports: renderReports,
  portal: renderPortal,
  messages: renderMessages,
  student: renderStudent,
};

const can = (perm) => state.user && (state.user.permissions.includes(perm) || state.user.can_write.includes(perm));

// ------------------------------------------------------------------ вход
const API_HINT =
  'Връзката със сървъра на системата не е установена. Отворете адреса в нов раздел на браузъра – ' +
  'при споделен линк е нужен целият адрес, включително кодът след „?sharecode=“.';

let loginWired = false;

function showLogin(reason) {
  $('#login').classList.remove('hidden');
  $('#app').classList.add('hidden');

  const warn = $('#login-warning');
  if (reason) {
    warn.textContent = reason;
    warn.classList.remove('hidden');
  } else {
    warn.classList.add('hidden');
  }

  if (loginWired) return;
  loginWired = true;

  const form = $('#login-form');
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(form);
    const errBox = $('#login-error');
    errBox.classList.add('hidden');
    const btn = form.querySelector('button[type=submit]');
    btn.disabled = true;
    btn.textContent = 'Влизане…';
    try {
      const res = await api('/auth/login', {
        method: 'POST',
        body: { username: fd.get('username'), password: fd.get('password') },
      });
      // токенът се пази и в localStorage – работи и когато прегледът блокира бисквитки
      if (res && res.token) setToken(res.token);
      await boot(true);
    } catch (err) {
      if (err.apiMissing || err.status === 404) {
        warn.textContent = API_HINT;
        warn.classList.remove('hidden');
      } else {
        errBox.textContent = err.message;
        errBox.classList.remove('hidden');
      }
    } finally {
      btn.disabled = false;
      btn.textContent = 'Вход';
    }
  });
}

// ------------------------------------------------------------------ обвивка
// Падащото меню „Дневник“ показва паралелките по клас (1 А, 1 Б, 5 А ...).
// Клик върху буквата отваря дневника на съответната паралелка.
function journalDropdown() {
  const classes = [...(state.classes || [])].sort((a, b) => {
    const ga = Number(a.grade) || 0;
    const gb = Number(b.grade) || 0;
    return ga - gb || String(a.letter || '').localeCompare(String(b.letter || ''), 'bg');
  });
  const byGrade = new Map();
  classes.forEach((c) => {
    const g = Number(c.grade) || 0;
    if (!byGrade.has(g)) byGrade.set(g, []);
    byGrade.get(g).push(c);
  });
  const rows = [...byGrade.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(
      ([grade, cs]) => `<div class="wk-class-row">
        <span class="wk-class-grade">${grade || '—'}</span>
        ${cs
          .map(
            (c) => `<a href="#/journal?class=${c.id}" data-jclass="${c.id}" class="wk-class-link"
              title="${esc(c.name)}">${esc(c.letter || c.name)}</a>`
          )
          .join('')}
      </div>`
    )
    .join('');
  return `<div class="nav-dropdown">
    <button type="button" class="nav-dropdown-toggle" data-nav="journal" aria-expanded="true">
      ${icon('book')}<span>Дневник</span><span class="caret">▾</span>
    </button>
    <div class="nav-dropdown-list open">
      <a href="#/journal" class="wk-class-all">Всички дневници</a>
      ${rows || '<div class="wk-class-empty">Няма създадени паралелки.</div>'}
    </div>
  </div>`;
}

function renderSidebar() {
  const groups = new Map();
  const add = (group, item) => {
    if (!groups.has(group)) groups.set(group, []);
    groups.get(group).push(item);
  };

  const journalAllowed = can('lessons');
  CUSTOM_PAGES.filter((p) => can(p.perm) && p.key !== 'journal').forEach((p) =>
    add(p.group, { ...p, custom: true, first: p.first })
  );
  if (journalAllowed && !groups.has('Дневник')) groups.set('Дневник', []);

  state.meta.forEach((r) => {
    // „Съобщения“ е собствен изглед (поща), а не плосък регистър
    if (r.key === 'messages') return;
    add(r.group || 'Друго', { key: r.key, label: r.label, icon: r.icon || 'list', group: r.group, restricted: r.restricted });
  });

  const ordered = [...groups.keys()].sort((a, b) => {
    const ia = GROUP_ORDER.indexOf(a);
    const ib = GROUP_ORDER.indexOf(b);
    return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
  });

  const html = ordered
    .map((g) => {
      const items = groups.get(g).sort((a, b) => (b.first ? 1 : 0) - (a.first ? 1 : 0));
      return `<div class="nav-group"><div class="label">${esc(g)}</div>
        ${g === 'Дневник' && journalAllowed ? journalDropdown() : ''}
        ${items
          .map(
            (i) => `<a href="#/${i.custom ? i.key : 'r/' + i.key}" data-nav="${i.custom ? i.key : 'r/' + i.key}">
              ${icon(i.icon)}<span>${esc(i.label)}</span>${i.restricted ? '<span class="badge-dot" title="Ограничен достъп">!</span>' : ''}
            </a>`
          )
          .join('')}
      </div>`;
    })
    .join('');

  $('#sidebar').innerHTML = `
    <div class="side-brand">
      <img src="/img/emblem.svg" alt="" width="34" height="34">
      <div>
        <div class="t">ПИГ „Св. Климент Охридски“</div>
        <div class="s">Информационна система</div>
      </div>
    </div>
    <div class="side-year">Текуща учебна година<b>${esc(state.year ? state.year.name : '—')}</b></div>
    <nav class="nav">${html}</nav>
    <div style="margin-top:auto;padding:14px 18px;font-size:10.5px;line-height:1.5;color:#7b93ad;border-top:1px solid rgba(255,255,255,.07)">
      Институционална система по модела на НЕИСПУО.<br>Не е свързана с държавната НЕИСПУО на МОН.
    </div>`;

  const toggle = $('.nav-dropdown-toggle', $('#sidebar'));
  toggle?.addEventListener('click', () => {
    const list = $('.nav-dropdown-list', $('#sidebar'));
    const open = list.classList.toggle('open');
    toggle.setAttribute('aria-expanded', String(open));
  });
  $('.nav-dropdown-list a', $('#sidebar'))?.addEventListener('click', () => {
    $('#sidebar').classList.remove('open');
  });
}

function renderTopbar(crumb = '') {
  const u = state.user;
  $('#topbar').innerHTML = `
    <button class="btn btn-ghost btn-sm" id="nav-toggle" aria-label="Меню" style="display:none">☰</button>
    <div class="crumb">${crumb}</div>
    <div class="spacer"></div>
    <div class="userbox">
      <div class="avatar">${esc(initials(u.full_name))}</div>
      <div>
        <div class="n">${esc(u.full_name)}</div>
        <div class="r">${esc(state.roles[u.role] || u.role)}</div>
      </div>
    </div>
    <button class="btn btn-ghost btn-sm" id="logout" title="Изход">${icon('logout')}</button>`;

  $('#logout').addEventListener('click', async () => {
    try {
      await api('/auth/logout', { method: 'POST' });
    } catch (e) {
      /* сесията може вече да е изтекла */
    }
    setToken('');
    location.hash = '';
    location.reload();
  });
  const toggle = $('#nav-toggle');
  if (window.innerWidth < 1000) {
    toggle.style.display = '';
    toggle.addEventListener('click', () => $('#sidebar').classList.toggle('open'));
  }
}

function setActiveNav(key) {
  document.querySelectorAll('.nav a').forEach((a) => {
    a.classList.toggle('active', a.dataset.nav === key);
  });
  document.querySelectorAll('.nav-dropdown-toggle').forEach((b) => {
    b.classList.toggle('active', b.dataset.nav === key);
  });
  const classId = Number(new URLSearchParams(location.hash.split('?')[1] || '').get('class'));
  document.querySelectorAll('.wk-class-link').forEach((a) => {
    a.classList.toggle('active', Number(a.dataset.jclass) === classId);
  });
}

function crumbFor(route) {
  if (route.type === 'custom') {
    if (route.key === 'journal') {
      const id = Number(new URLSearchParams(location.hash.split('?')[1] || '').get('class'));
      const cls = (state.classes || []).find((c) => c.id === id);
      return `Дневник <b>/ ${esc(cls ? cls.name : 'Дневник')}</b>`;
    }
    const p = CUSTOM_PAGES.find((x) => x.key === route.key);
    return p ? `${esc(p.group)} <b>/ ${esc(p.label)}</b>` : '';
  }
  const r = state.byKey[route.key];
  if (!r) return '';
  return `${esc(r.group)} <b>/ ${esc(r.label)}</b>`;
}

// ------------------------------------------------------------------ рутер
function parseHash() {
  const raw = location.hash.replace(/^#\/?/, '');
  const [path] = raw.split('?');
  const parts = path.split('/').filter(Boolean);
  if (!parts.length) return { type: 'custom', key: 'dashboard' };
  if (parts[0] === 'r') return { type: 'resource', key: parts[1] };
  if (parts[0] === 'student') return { type: 'custom', key: 'student', id: parts[1] };
  if (parts[0] === 'messages') {
    if (parts[1] === 'new') return { type: 'custom', key: 'messages', sub: 'new' };
    if (parts[1] === 't' && parts[2]) return { type: 'custom', key: 'messages', sub: 'thread', id: parts[2] };
    return { type: 'custom', key: 'messages' };
  }
  return { type: 'custom', key: parts[0] };
}

async function route() {
  const route = parseHash();
  const navKey = route.type === 'resource' ? `r/${route.key}` : route.key === 'student' ? '' : route.key;
  setActiveNav(navKey);
  renderTopbar(crumbFor(route));
  const view = $('#view');
  view.innerHTML = '<div class="empty-state">Зареждане…</div>';
  try {
    if (route.type === 'resource') {
      const r = state.byKey[route.key];
      if (!r) return (view.innerHTML = emptyState('Регистърът не е наличен', 'Няма достъп или регистърът не съществува.'));
      await renderResource(view, r, state);
    } else {
      if (route.key === 'student') {
        await VIEWS.student(view, route.id, state);
      } else {
        const fn = VIEWS[route.key];
        if (!fn) return (view.innerHTML = emptyState('Страницата не е намерена', 'Проверете адреса.'));
        if (!can(CUSTOM_PAGES.find((p) => p.key === route.key)?.perm || route.key)) {
          return (view.innerHTML = emptyState('Няма достъп', 'Профилът Ви не разполага с права за този раздел.'));
        }
        await fn(view, state, route);
      }
    }
  } catch (e) {
    view.innerHTML = `<div class="alert alert-error">${esc(e.message)}</div>`;
  }
}

export function emptyState(title, text) {
  return `<div class="card"><div class="empty-state"><h3>${esc(title)}</h3><p>${esc(text)}</p></div></div>`;
}

// ------------------------------------------------------------------ старт
async function boot(fromLogin = false) {
  const me = await api('/me');
  state.user = me.user;
  state.institution = me.institution;
  state.year = me.year;
  state.roles = me.roles;
  const [meta, classList] = await Promise.all([
    api('/meta'),
    api('/classes?limit=200').catch(() => ({ rows: [] })),
  ]);
  state.meta = meta.resources;
  state.byKey = Object.fromEntries(meta.resources.map((r) => [r.key, r]));
  state.classes = classList.rows || [];

  $('#login').classList.add('hidden');
  $('#app').classList.remove('hidden');
  renderSidebar();

  if (!location.hash || location.hash === '#/dashboard' || fromLogin) {
    location.hash = '#/dashboard';
  }
  await route();
}

window.addEventListener('hashchange', () => {
  if (state.user) route();
});

// След създаване на нови дневници лявото меню се обновява без презареждане.
window.addEventListener('neispuo:classes-changed', async () => {
  if (!state.user) return;
  state.classes = (await api('/classes?limit=200').catch(() => ({ rows: [] }))).rows || [];
  renderSidebar();
  const r = parseHash();
  setActiveNav(r.type === 'resource' ? `r/${r.key}` : r.key);
});

(async function start() {
  try {
    await boot();
  } catch (e) {
    // изтекла или невалидна сесия – изчиства се запазеният токен
    if (e && e.status === 401) setToken('');
    showLogin(e && (e.apiMissing || e.status === 404) ? API_HINT : null);
  }
})();

export { can, toast };
