// Общи помощни функции за интерфейса.

const CFG = (typeof window !== 'undefined' && window.NEISPUO_CONFIG) || {};
const API_BASE = String(CFG.apiBase || '').replace(/\/+$/, '');
const FALLBACK_CODE = CFG.shareCode || '';

// Адресът на сървъра се определя при първата успешна заявка: първо се пробва
// същият адрес (нормална работа), а при неуспех – публичният адрес от config.js.
// Така интерфейсът работи и когато е отворен във вграден преглед или от копие.
let resolvedBase = null;

// --- сесия -----------------------------------------------------------------
// Основният механизъм е HttpOnly бисквитка. Токенът се пази и в localStorage,
// за да работи входът и когато страницата е отворена във вграден преглед, който
// блокира бисквитки (тогава заявките носят Authorization: Bearer).
const TOKEN_KEY = 'neispuo_token';

export function getToken() {
  try {
    return localStorage.getItem(TOKEN_KEY) || '';
  } catch (e) {
    return '';
  }
}

export function setToken(token) {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch (e) {
    /* режим без хранилище – остава само бисквитката */
  }
}

// --- код за достъп до споделена инстанция ----------------------------------
// При публикувано копие адресът съдържа ?sharecode=…; предава се и към API
// заявките, за да не зависи достъпът от бисквитки на проксито.
function shareCode() {
  try {
    const fromUrl = new URLSearchParams(window.location.search).get('sharecode');
    if (fromUrl) return fromUrl;
  } catch (e) {
    /* игнорира се */
  }
  return FALLBACK_CODE;
}

export function apiUrl(path) {
  let url = `/api${path}`;
  const params = [];
  const code = shareCode();
  if (code) params.push('sharecode=' + encodeURIComponent(code));
  const token = getToken();
  if (token) params.push('token=' + encodeURIComponent(token));
  if (params.length) url += (url.includes('?') ? '&' : '?') + params.join('&');
  return url;
}

function fullUrl(path) {
  const base = resolvedBase === null ? '' : resolvedBase;
  return base + apiUrl(path);
}

async function request(path, opts) {
  let res;
  let error = null;
  try {
    res = await fetch(fullUrl(path), opts);
  } catch (e) {
    error = e;
  }
  if (res) {
    const ct = res.headers.get('content-type') || '';
    // отговор, който не е JSON, означава че заявката не е стигнала до API-то
    if (ct.includes('application/json')) {
      resolvedBase = resolvedBase === null ? '' : resolvedBase;
      return res;
    }
    if (resolvedBase === null && API_BASE) {
      // страницата е от друг адрес – пробва се публичният адрес
      resolvedBase = API_BASE;
      return fetch(fullUrl(path), opts);
    }
    return res;
  }
  if (API_BASE) {
    resolvedBase = API_BASE;
    try {
      return await fetch(fullUrl(path), opts);
    } catch (e) {
      throw error || e;
    }
  }
  throw error;
}

export async function api(path, options = {}) {
  const opts = { credentials: 'same-origin', headers: {}, ...options };
  if (opts.body && typeof opts.body !== 'string') {
    opts.headers['Content-Type'] = 'application/json';
    opts.body = JSON.stringify(opts.body);
  }
  const token = getToken();
  if (token) {
    // три начина едновременно: бисквитка (автоматично), заглавки и адрес
    if (!opts.headers.Authorization) opts.headers.Authorization = `Bearer ${token}`;
    if (!opts.headers['X-Session-Token']) opts.headers['X-Session-Token'] = token;
  }

  const res = await request(path, opts);
  const ct = res.headers.get('content-type') || '';
  if (!res.ok) {
    let msg = `Грешка ${res.status}`;
    if (ct.includes('application/json')) {
      const data = await res.json().catch(() => ({}));
      msg = data.error || msg;
    } else if (res.status === 404) {
      msg =
        'Адресът на системата не е пълен. Отворете целия адрес, включително кода за достъп ' +
        '(частта след „?sharecode=“).';
    }
    const err = new Error(msg);
    err.status = res.status;
    // отговор, който не е JSON, означава че заявката не е стигнала до API-то
    err.apiMissing = !ct.includes('application/json');
    err.payload = ct.includes('application/json') ? await res.json().catch(() => null) : null;
    throw err;
  }
  if (ct.includes('application/json')) return res.json();
  return res.text();
}

export const esc = (v) =>
  String(v === null || v === undefined ? '' : v)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

export function el(html) {
  const t = document.createElement('template');
  t.innerHTML = html.trim();
  return t.content.firstElementChild;
}

export function toast(message, type = '') {
  const root = $('#toast-root');
  const node = el(`<div class="toast ${type}">${esc(message)}</div>`);
  root.appendChild(node);
  setTimeout(() => {
    node.style.transition = 'opacity .2s';
    node.style.opacity = '0';
    setTimeout(() => node.remove(), 220);
  }, 3600);
}

const ICONS = {
  dashboard: 'M3 3h7v7H3zM14 3h7v5h-7zM14 12h7v9h-7zM3 14h7v7H3z',
  calendar: 'M8 2v4M16 2v4M3 9h18M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z',
  users: 'M17 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9.5 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75',
  user: 'M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z',
  briefcase: 'M4 7h16a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2zM9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2M2 12h20',
  book: 'M4 19.5A2.5 2.5 0 0 1 6.5 17H20M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z',
  star: 'M12 2l3.1 6.3 6.9 1-5 4.9 1.2 6.8-6.2-3.3-6.2 3.3L7 14.2 2 9.3l6.9-1L12 2z',
  clock: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM12 6v6l4 2',
  message: 'M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z',
  file: 'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6M9 13h6M9 17h6',
  layers: 'M12 2l9 5-9 5-9-5 9-5zM3 12l9 5 9-5M3 17l9 5 9-5',
  list: 'M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01',
  grid: 'M3 3h7v7H3zM14 3h7v7h-7zM14 14h7v7h-7zM3 14h7v7H3z',
  history: 'M3 3v6h6M3.5 9a9 9 0 1 1 2 9.7M12 7v5l4 2',
  family: 'M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM17 13a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM2 21v-1.5A3.5 3.5 0 0 1 5.5 16h7A3.5 3.5 0 0 1 16 19.5V21M16 16h1.5a3 3 0 0 1 3 3v2',
  link: 'M10 13a5 5 0 0 0 7 0l2-2a5 5 0 0 0-7-7l-1 1M14 11a5 5 0 0 0-7 0l-2 2a5 5 0 0 0 7 7l1-1',
  award: 'M12 15a6 6 0 1 0 0-12 6 6 0 0 0 0 12zM8.2 13.5L7 22l5-3 5 3-1.2-8.5',
  target: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM12 18a6 6 0 1 0 0-12 6 6 0 0 0 0 12zM12 14a2 2 0 1 0 0-4 2 2 0 0 0 0 4z',
  check: 'M20 6L9 17l-5-5',
  heart: 'M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8l1 1.1L12 21l7.8-7.5 1-1.1a5.5 5.5 0 0 0 0-7.8z',
  map: 'M21 10c0 7-9 13-9 13S3 17 3 10a9 9 0 0 1 18 0zM12 13a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
  key: 'M21 2l-2 2m-7.6 7.6a5.5 5.5 0 1 1-7.8 7.8 5.5 5.5 0 0 1 7.8-7.8zm0 0L15.5 7.5m0 0l3 3L22 7l-3-3',
  shield: 'M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z',
  activity: 'M22 12h-4l-3 9L9 3l-3 9H2',
  help: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM9.1 9a3 3 0 0 1 5.8 1c0 2-3 2.5-3 4M12 17h.01',
  bell: 'M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9M13.7 21a2 2 0 0 1-3.4 0',
  mail: 'M4 4h16a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM22 6l-10 7L2 6',
  clipboard: 'M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2M9 2h6a1 1 0 0 1 1 1v2a1 1 0 0 1-1 1H9a1 1 0 0 1-1-1V3a1 1 0 0 1 1-1z',
  edit: 'M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7M18.5 2.5a2.1 2.1 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z',
  search: 'M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM21 21l-4.3-4.3',
  plus: 'M12 5v14M5 12h14',
  download: 'M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3',
  print: 'M6 9V2h12v7M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2M6 14h12v8H6z',
  logout: 'M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9',
  chevron: 'M9 18l6-6-6-6',
  refresh: 'M23 4v6h-6M1 20v-6h6M3.5 9a9 9 0 0 1 14.9-3.4L23 10M1 14l4.6 4.4A9 9 0 0 0 20.5 15',
};

export function icon(name, cls = '') {
  const path = ICONS[name] || ICONS.file;
  return `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"
    stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${path}"/></svg>`;
}

export function modal({ title, body, submitText = 'Запази', cancelText = 'Отказ', wide = false, onSubmit, footer = true }) {
  const root = $('#modal-root');
  const backdrop = el(`<div class="modal-backdrop"></div>`);
  const box = el(`<div class="modal ${wide ? 'wide' : ''}">
    <div class="modal-head"><h3>${esc(title)}</h3>
      <button class="btn btn-ghost btn-sm x" type="button" aria-label="Затвори">✕</button></div>
    <div class="modal-body">${body}</div>
    ${footer ? `<div class="modal-foot">
      <button class="btn" data-act="cancel" type="button">${esc(cancelText)}</button>
      <button class="btn btn-primary" data-act="submit" type="button">${esc(submitText)}</button>
    </div>` : ''}
  </div>`);
  backdrop.appendChild(box);
  root.appendChild(backdrop);

  const close = () => backdrop.remove();
  const onClick = (e) => {
    if (e.target === backdrop || e.target.closest('[data-act=cancel]') || e.target.closest('.x')) close();
  };
  backdrop.addEventListener('click', onClick);
  document.addEventListener('keydown', function onEsc(e) {
    if (e.key === 'Escape') { close(); document.removeEventListener('keydown', onEsc); }
  });

  const collect = () => {
    const out = {};
    const fields = Array.from(box.querySelectorAll('input[name], select[name], textarea[name]'));
    const counts = {};
    fields.forEach((i) => { counts[i.name] = (counts[i.name] || 0) + 1; });
    fields.forEach((inp) => {
      if (inp.type === 'checkbox' && counts[inp.name] > 1) {
        if (!Array.isArray(out[inp.name])) out[inp.name] = [];
        if (inp.checked) out[inp.name].push(inp.value);
      } else if (inp.type === 'checkbox') out[inp.name] = inp.checked;
      else if (inp.type === 'number') out[inp.name] = inp.value === '' ? null : Number(inp.value);
      else out[inp.name] = inp.value;
    });
    return out;
  };

  if (onSubmit) {
    const submitBtn = box.querySelector('[data-act=submit]');
    const doSubmit = async () => {
      submitBtn.disabled = true;
      try {
        const ok = await onSubmit(collect(), box);
        if (ok !== false) close();
      } catch (e) {
        const errBox = box.querySelector('.modal-error') || el('<div class="alert alert-error modal-error"></div>');
        errBox.textContent = e.message;
        if (!errBox.parentElement) box.querySelector('.modal-body').prepend(errBox);
      } finally {
        submitBtn.disabled = false;
      }
    };
    submitBtn.addEventListener('click', doSubmit);
    box.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && e.target.tagName !== 'TEXTAREA') { e.preventDefault(); doSubmit(); }
    });
  } else {
    box.querySelector('.modal-foot')?.remove();
  }
  return { close, box };
}

export function confirmDialog(title, text, confirmText = 'Потвърди') {
  return new Promise((resolve) => {
    const backdrop = el(`<div class="modal-backdrop">
      <div class="modal" style="max-width:460px">
        <div class="modal-head"><h3>${esc(title)}</h3></div>
        <div class="modal-body"><p style="margin:0">${esc(text)}</p></div>
        <div class="modal-foot">
          <button class="btn" data-act="no" type="button">Отказ</button>
          <button class="btn btn-danger" data-act="yes" type="button">${esc(confirmText)}</button>
        </div>
      </div>
    </div>`);
    document.getElementById('modal-root').appendChild(backdrop);
    const done = (v) => { backdrop.remove(); resolve(v); };
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop || e.target.closest('[data-act=no]')) done(false);
      if (e.target.closest('[data-act=yes]')) done(true);
    });
    document.addEventListener('keydown', function onEsc(e) {
      if (e.key === 'Escape') { done(false); document.removeEventListener('keydown', onEsc); }
    });
  });
}

export const fmtDate = (v) => {
  if (!v) return '—';
  const s = String(v).slice(0, 10);
  const [y, m, d] = s.split('-');
  if (!y || !m || !d) return s;
  return `${d}.${m}.${y}`;
};

export function fmtValue(v, col) {
  if (v === null || v === undefined || v === '') return '<span class="muted">—</span>';
  if (col.type === 'bool') return Number(v) ? '<span class="badge ok">да</span>' : '<span class="badge">не</span>';
  if (col.type === 'dow') return ['', 'пн', 'вт', 'ср', 'чт', 'пт'][Number(v)] || esc(v);
  if (/date|_at$/.test(col.key) && typeof v === 'string' && /^\d{4}-\d{2}-\d{2}/.test(v)) {
    return esc(col.key.endsWith('_at') ? v.slice(0, 16) : fmtDate(v));
  }
  if (col.key === 'status' || col.key === 'kind') {
    const s = String(v);
    const map = { записан: 'ok', активен: 'ok', утвърден: 'ok', одобрена: 'ok', изпълнена: 'ok', решена: 'ok',
      отписан: 'bad', освободен: 'bad', отказана: 'bad', анулиран: 'bad', 'изтекъл срок': 'bad',
      'очаква одобрение': 'warn', 'в процес': 'warn', преместен: 'warn', завършил: 'info', подаден: 'info' };
    const cls = map[s];
    return `<span class="badge ${cls || ''}">${esc(s)}</span>`;
  }
  if (col.key === 'is_demo' && Number(v)) return '<span class="badge demo">демо</span>';
  return esc(v);
}

export function debounce(fn, ms = 300) {
  let t;
  return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); };
}

export function downloadCsv(path) {
  window.location.href = `/api${path}`;
}

export function initials(name) {
  return String(name || '')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join('');
}
