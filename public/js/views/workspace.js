// Общ изглед за модулите от учебния процес: дневници, паралелки,
// тематични разпределения, разписания и учителски отсъствия.
// Една и съща шапка, табове, таблици, филтри и диалози – по терминологията
// на публичното ръководство на НЕИСПУО (docs-dnevnik.mon.bg).

import { esc, icon } from '../core.js';

export function pageHead({ title, subtitle = '', actions = '', context = '' }) {
  return `<div class="wk-head">
    <div class="wk-head-main">
      <h1>${esc(title)}</h1>
      ${subtitle ? `<div class="wk-sub">${subtitle}</div>` : ''}
      ${context ? `<div class="wk-context">${context}</div>` : ''}
    </div>
    <div class="wk-actions">${actions}</div>
  </div>`;
}

export function selectBox(id, options, value, label) {
  return `<label class="wk-select"><span>${esc(label)}</span>
    <select id="${id}">${options
      .map((o) => `<option value="${esc(o.id ?? o.value)}" ${String(o.id ?? o.value) === String(value) ? 'selected' : ''}>${esc(o.name ?? o.label)}</option>`)
      .join('')}</select></label>`;
}

export function tabs(items, active, id = 'wk-tabs') {
  return `<div class="wk-tabs" id="${id}" role="tablist">${items
    .map((t) => `<button type="button" role="tab" data-tab="${esc(t.key)}" class="${t.key === active ? 'active' : ''}">${esc(t.label)}${t.count !== undefined ? `<span class="wk-count">${t.count}</span>` : ''}</button>`)
    .join('')}</div>`;
}

export function wireTabs(root, onChange) {
  const bar = root.querySelector('.wk-tabs');
  if (!bar) return;
  bar.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-tab]');
    if (!btn) return;
    bar.querySelectorAll('button').forEach((b) => b.classList.toggle('active', b === btn));
    onChange(btn.dataset.tab);
  });
}

export function card({ title = '', subtitle = '', actions = '', body = '', cls = '' }) {
  return `<section class="wk-card ${cls}">
    ${title || actions ? `<div class="wk-card-head">
      <div><h3>${title}</h3>${subtitle ? `<div class="wk-sub">${subtitle}</div>` : ''}</div>
      <div class="wk-card-actions">${actions}</div>
    </div>` : ''}
    <div class="wk-card-body">${body}</div>
  </section>`;
}

export function statRow(items) {
  return `<div class="wk-stats">${items
    .map((s) => `<div class="wk-stat ${s.tone || ''}"><div class="k">${esc(s.label)}</div><div class="v">${esc(s.value ?? '—')}</div><div class="d">${esc(s.detail || '')}</div></div>`)
    .join('')}</div>`;
}

/**
 * columns: [{ key, label, width, cls, render(row) }]
 */
export function dataTable({ columns, rows = [], empty = 'Няма записи.', cls = '', foot = '' }) {
  return `<div class="wk-table-wrap"><table class="wk-table ${cls}">
    <thead><tr>${columns
      .map((c) => `<th ${c.width ? `style="width:${c.width}"` : ''} class="${c.cls || ''}">${esc(c.label)}</th>`)
      .join('')}</tr></thead>
    <tbody>${rows.length
      ? rows.map((r) => `<tr>${columns.map((c) => `<td class="${c.cls || ''}">${c.render ? c.render(r) : esc(r[c.key] ?? '—')}</td>`).join('')}</tr>`).join('')
      : `<tr><td colspan="${columns.length}" class="wk-empty">${esc(empty)}</td></tr>`}</tbody>
    ${foot ? `<tfoot><tr>${foot}</tr></tfoot>` : ''}
  </table></div>`;
}

export function badge(text, tone = '') {
  if (text === null || text === undefined || text === '') return '<span class="wk-muted">—</span>';
  return `<span class="wk-badge ${tone}">${esc(text)}</span>`;
}

export function note(text, tone = 'info') {
  return `<div class="wk-note ${tone}">${icon('info')}<span>${text}</span></div>`;
}

export function filterBar(fields) {
  return `<div class="wk-filters">${fields
    .map((f) => `<label class="wk-filter"><span>${esc(f.label)}</span>${f.control}</label>`)
    .join('')}</div>`;
}

export function actionBar(buttons) {
  return `<div class="wk-toolbar">${buttons.join('')}</div>`;
}

export function btn(label, opts = {}) {
  const { iconName = '', tone = '', id = '', attrs = '' } = opts;
  return `<button type="button" class="wk-btn ${tone}" ${id ? `id="${id}"` : ''} ${attrs}>${iconName ? icon(iconName) : ''}${esc(label)}</button>`;
}

export function linkBtn(label, href, opts = {}) {
  return `<a class="wk-btn ${opts.tone || ''}" href="${href}">${opts.iconName ? icon(opts.iconName) : ''}${esc(label)}</a>`;
}

export function check(value, label = '') {
  return `<span class="wk-check ${value ? 'on' : ''}" title="${esc(label)}">${value ? '✓' : ''}</span>`;
}

export function grid(blocks) {
  return `<div class="wk-grid ${blocks.length > 2 ? 'wk-grid-3' : ''}">${blocks.join('')}</div>`;
}
