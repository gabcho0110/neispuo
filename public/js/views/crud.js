import { api, esc, icon, modal, confirmDialog, toast, fmtValue, fmtDate, downloadCsv, $ } from '../core.js';
import { renderClassWorkspace, renderCurriculumWorkspace, renderScheduleWorkspace, renderTeacherAbsenceWorkspace } from './school.js';

const ui = {};

function uiFor(key) {
  if (!ui[key]) ui[key] = { q: '', filters: {}, page: 1, limit: 25, sort: null, dir: 'asc' };
  return ui[key];
}

// --------------------------------------------------------------- помощни
function queryString(key, extra = {}) {
  const s = uiFor(key);
  const params = new URLSearchParams();
  if (s.q) params.set('q', s.q);
  Object.entries(s.filters).forEach(([k, v]) => { if (v !== '' && v !== null) params.set(k, v); });
  if (s.sort) { params.set('sort', s.sort); params.set('dir', s.dir); }
  params.set('page', s.page);
  params.set('limit', s.limit);
  Object.entries(extra).forEach(([k, v]) => params.set(k, v));
  return params.toString();
}

async function refOptions(resourceKey) {
  try {
    return await api(`/ref/${resourceKey}`);
  } catch {
    return [];
  }
}

function fieldHtml(fld, value, options) {
  const req = fld.required ? 'required' : '';
  const help = fld.help ? `<span class="hint">${esc(fld.help)}</span>` : '';
  const span = fld.span === 2 || fld.type === 'textarea' || fld.type === 'multi' ? 'span-2' : '';
  const val = value === null || value === undefined ? '' : value;
  let input = '';

  if (fld.type === 'textarea') {
    input = `<textarea name="${fld.key}" ${req}>${esc(val)}</textarea>`;
  } else if (fld.type === 'select') {
    const opts = (fld.options || [])
      .map((o) => {
        const v = typeof o === 'object' ? o.value : o;
        const l = typeof o === 'object' ? o.label : o;
        return `<option value="${esc(v)}" ${String(v) === String(val) ? 'selected' : ''}>${esc(l === '' ? '—' : l)}</option>`;
      })
      .join('');
    input = `<select name="${fld.key}" ${req}><option value="">— изберете —</option>${opts}</select>`;
  } else if (fld.type === 'ref') {
    const opts = (options || [])
      .map((o) => `<option value="${o.id}" ${String(o.id) === String(val) ? 'selected' : ''}>${esc(o.label)}</option>`)
      .join('');
    input = `<select name="${fld.key}" ${req}><option value="">— изберете —</option>${opts}</select>`;
  } else if (fld.type === 'checkbox') {
    input = `<label style="display:flex;align-items:center;gap:8px;padding-top:6px">
      <input type="checkbox" name="${fld.key}" ${Number(val) ? 'checked' : ''}> <span class="muted">да</span></label>`;
  } else if (fld.type === 'multi') {
    const chosen = Array.isArray(val) ? val : String(val || '').split(',').map((x) => x.trim()).filter(Boolean);
    input = `<div class="wk-inline" style="gap:12px;flex-wrap:wrap;padding-top:5px">${(fld.options || [])
      .map((o) => `<label style="display:inline-flex;align-items:center;gap:4px;font-weight:500">
        <input type="checkbox" name="${fld.key}" value="${esc(o)}" ${chosen.includes(o) ? 'checked' : ''}> ${esc(o)}</label>`)
      .join('')}</div>`;
  } else {
    const type = fld.type === 'password' ? 'password' : fld.type === 'number' ? 'number' : fld.type === 'date' ? 'date' : fld.type === 'time' ? 'time' : 'text';
    input = `<input type="${type}" name="${fld.key}" value="${esc(val)}" ${req} ${fld.type === 'number' ? 'step="any"' : ''}>`;
  }
  return `<label class="field ${span}"><span>${esc(fld.label)}${fld.required ? ' *' : ''}</span>${input}${help}</label>`;
}

export async function openForm(resource, row = null, state) {
  const fields = resource.fields.filter((f) => !f.virtual);
  const refFields = fields.filter((f) => f.type === 'ref');
  const refData = {};
  await Promise.all(refFields.map(async (f) => { refData[f.key] = await refOptions(f.ref); }));

  const body = `<form class="form-grid" onsubmit="return false">
    ${fields.map((f) => fieldHtml(f, row ? row[f.key] : (f.default !== undefined ? f.default : ''), refData[f.key])).join('')}
  </form>`;

  modal({
    title: row ? `Редакция: ${resource.label}` : `Нов запис: ${resource.label}`,
    body,
    wide: fields.length > 8,
    submitText: row ? 'Запази промените' : 'Създай запис',
    onSubmit: async (values) => {
      const payload = { ...values };
      Object.keys(payload).forEach((k) => { if (payload[k] === '') payload[k] = null; });
      if (row) await api(`/${resource.key}/${row.id}`, { method: 'PUT', body: payload });
      else await api(`/${resource.key}`, { method: 'POST', body: payload });
      toast(row ? 'Промените са запазени.' : 'Записът е създаден.', 'ok');
      await renderResource($('#view'), resource, state);
    },
  });
}

async function openView(resource, row) {
  const fields = resource.fields.length ? resource.fields : resource.columns.map((c) => ({ key: c.key, label: c.label, type: c.type }));
  const rows = fields
    .map((f) => `<div>${esc(f.label)}</div><div>${fmtValue(row[f.key], f)}</div>`)
    .join('');
  modal({
    title: resource.label,
    body: `<div class="kv">${rows}</div>`,
    footer: false,
    wide: true,
  });
}

// --------------------------------------------------------------- основен изглед
export async function renderResource(view, resource, state) {
  // Модулите на учебния процес ползват единен изглед с дневника
  const WORKSPACES = {
    classes: renderClassWorkspace,
    curricula: renderCurriculumWorkspace,
    curriculum_items: renderCurriculumWorkspace,
    schedule: renderScheduleWorkspace,
    teacher_absences: renderTeacherAbsenceWorkspace,
  };
  if (WORKSPACES[resource.key]) return WORKSPACES[resource.key](view, state);

  const s = uiFor(resource.key);
  const data = await api(`/${resource.key}?${queryString(resource.key)}`);

  const filterControls = (resource.filters || [])
    .map((f) => {
      if (f.ref) {
        return `<select data-filter="${f.key}" data-ref="${f.ref}"><option value="">${esc(f.label)}: всички</option></select>`;
      }
      const opts = (f.options || [])
        .map((o) => `<option value="${esc(typeof o === 'object' ? o.value : o)}">${esc(typeof o === 'object' ? o.label : o)}</option>`)
        .join('');
      return `<select data-filter="${f.key}"><option value="">${esc(f.label)}: всички</option>${opts}</select>`;
    })
    .join('');

  const head = resource.columns
    .map((c) => `<th ${c.type === 'bool' ? 'class="center"' : ''} data-sort="${c.key}" style="cursor:pointer">${esc(c.label)}${s.sort === c.key ? (s.dir === 'asc' ? ' ↑' : ' ↓') : ''}</th>`)
    .join('');

  view.innerHTML = `
    <div class="page-head">
      <div>
        <h1>${esc(resource.label)}</h1>
        <div class="sub">${esc(resource.group)}${resource.restricted ? ' · ограничен достъп' : ''}${resource.readOnly ? ' · само за четене' : ''}</div>
      </div>
      <div class="actions">
        <button class="btn" id="export">${icon('download')} Експорт CSV</button>
        ${resource.canWrite ? `<button class="btn btn-primary" id="add">${icon('plus')} Нов запис</button>` : ''}
      </div>
    </div>

    <div class="card">
      <div class="toolbar">
        ${resource.search && resource.search.length ? `<div class="search">${icon('search')}<input id="q" placeholder="Търсене…" value="${esc(s.q)}"></div>` : ''}
        ${filterControls}
        <button class="btn btn-sm" id="reset">Изчисти</button>
        <div class="spacer"></div>
        <div class="count">${data.total} записа</div>
      </div>
      <div class="table-wrap">
        <table class="data">
          <thead><tr>${head}${resource.canWrite || true ? '<th></th>' : ''}</tr></thead>
          <tbody>
            ${
              data.rows.length
                ? data.rows
                    .map(
                      (r) => `<tr class="clickable" data-id="${r.id}">
                        ${resource.columns.map((c) => `<td ${c.type === 'bool' ? 'class="center"' : ''}>${fmtValue(r[c.key], c)}</td>`).join('')}
                        <td class="right nowrap">
                          ${resource.canWrite ? `<button class="btn btn-ghost btn-sm" data-edit="${r.id}" title="Редакция">${icon('edit')}</button>` : ''}
                          ${resource.canWrite && !resource.noDelete ? `<button class="btn btn-ghost btn-sm" data-del="${r.id}" title="Изтриване" style="color:#b3261e">✕</button>` : ''}
                        </td>
                      </tr>`
                    )
                    .join('')
                : `<tr><td class="empty" colspan="${resource.columns.length + 1}">Няма намерени записи.</td></tr>`
            }
          </tbody>
        </table>
      </div>
      <div class="pager">
        <span>Страница ${data.page} от ${data.pages}</span>
        <button class="btn btn-sm" id="prev" ${data.page <= 1 ? 'disabled' : ''}>Предишна</button>
        <button class="btn btn-sm" id="next" ${data.page >= data.pages ? 'disabled' : ''}>Следваща</button>
      </div>
    </div>`;

  // ---- събития
  const reload = () => renderResource(view, resource, state);
  const q = $('#q', view);
  if (q) {
    let timer;
    q.addEventListener('input', () => {
      clearTimeout(timer);
      timer = setTimeout(() => { s.q = q.value.trim(); s.page = 1; reload(); }, 350);
    });
  }

  view.querySelectorAll('[data-filter]').forEach(async (sel) => {
    sel.value = s.filters[sel.dataset.filter] || '';
    if (sel.dataset.ref) {
      const opts = await refOptions(sel.dataset.ref);
      opts.forEach((o) => sel.appendChild(new Option(o.label, o.id)));
      sel.value = s.filters[sel.dataset.filter] || '';
    }
    sel.addEventListener('change', () => {
      s.filters[sel.dataset.filter] = sel.value;
      s.page = 1;
      reload();
    });
  });

  $('#reset', view)?.addEventListener('click', () => {
    s.q = ''; s.filters = {}; s.page = 1; s.sort = null;
    reload();
  });
  $('#export', view)?.addEventListener('click', () => downloadCsv(`/${resource.key}?${queryString(resource.key)}&export=csv`));
  $('#add', view)?.addEventListener('click', () => openForm(resource, null, state));
  $('#prev', view)?.addEventListener('click', () => { s.page = Math.max(1, s.page - 1); reload(); });
  $('#next', view)?.addEventListener('click', () => { s.page += 1; reload(); });

  view.querySelectorAll('th[data-sort]').forEach((th) => {
    th.addEventListener('click', () => {
      const key = th.dataset.sort;
      if (s.sort === key) s.dir = s.dir === 'asc' ? 'desc' : 'asc';
      else { s.sort = key; s.dir = 'asc'; }
      reload();
    });
  });

  view.querySelectorAll('tbody tr[data-id]').forEach((tr) => {
    const row = data.rows.find((r) => String(r.id) === tr.dataset.id);
    tr.addEventListener('click', (e) => {
      if (e.target.closest('[data-edit]') || e.target.closest('[data-del]')) return;
      if (resource.detail === 'student') { location.hash = `#/student/${row.id}`; return; }
      if (resource.canWrite) openForm(resource, row, state);
      else openView(resource, row);
    });
  });

  view.querySelectorAll('[data-edit]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const row = data.rows.find((r) => String(r.id) === btn.dataset.edit);
      openForm(resource, row, state);
    });
  });

  view.querySelectorAll('[data-del]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const ok = await confirmDialog('Изтриване на запис', 'Сигурни ли сте, че искате да изтриете записа? Действието се записва в регистъра на действията.', 'Изтрий');
      if (!ok) return;
      try {
        await api(`/${resource.key}/${btn.dataset.del}`, { method: 'DELETE' });
        toast('Записът е изтрит.', 'ok');
        reload();
      } catch (e) {
        toast(e.message, 'error');
      }
    });
  });
}

// --------------------------------------------------------------- ученическо досие (ЛОД)
export async function renderStudent(view, id, state) {
  const d = await api(`/students/${id}/dossier`);
  const st = d.student;

  view.innerHTML = `
    <div class="page-head">
      <div>
        <h1>${esc(st.first_name)} ${esc(st.middle_name || '')} ${esc(st.last_name)}</h1>
        <div class="sub">Лично образователно дело (ЛОД) · ${esc(st.class_name || 'без паралелка')} · ${esc(st.form || '')}</div>
      </div>
      <div class="actions">
        <a class="btn" href="#/r/students">← Назад към регистъра</a>
        <button class="btn" onclick="window.print()">${icon('print')} Печат</button>
      </div>
    </div>

    <div class="grid grid-4" style="margin-bottom:16px">
      <div class="card stat"><div class="k">Среден успех</div><div class="v">${d.bySubject.length ? (d.bySubject.reduce((a, b) => a + (b.avg || 0), 0) / d.bySubject.length).toFixed(2) : '—'}</div><div class="d">по предмети с оценки</div></div>
      <div class="card stat"><div class="k">Извинени отсъствия</div><div class="v">${d.absenceSummary.excused}</div><div class="d">учебни часа</div></div>
      <div class="card stat ${d.absenceSummary.unexcused ? 'warn' : ''}"><div class="k">Неизвинени</div><div class="v">${d.absenceSummary.unexcused}</div><div class="d">учебни часа</div></div>
      <div class="card stat"><div class="k">ЛОН</div><div class="v" style="font-size:16px">${st.lon ? esc(st.lon) : '<span class="muted">не е въведен</span>'}</div><div class="d">от НЕИСПУО</div></div>
    </div>

    <div class="tabs" id="tabs">
      <button class="active" data-tab="overview">Обобщение</button>
      <button data-tab="grades">Оценки</button>
      <button data-tab="absences">Отсъствия</button>
      <button data-tab="docs">Документи</button>
      <button data-tab="history">История</button>
      <button data-tab="family">Родители</button>
      <button data-tab="support">Подкрепа</button>
    </div>
    <div id="tab-body"></div>`;

  const tabs = {
    overview: () => `
      <div class="split">
        <div class="card"><div class="card-head"><h3>Лични данни</h3></div><div class="card-body">
          <div class="kv">
            <div>Три имена</div><div>${esc(st.first_name)} ${esc(st.middle_name || '')} ${esc(st.last_name)}</div>
            <div>ЕГН</div><div>${st.egn ? esc(st.egn) : '<span class="muted">не е въведено</span>'}</div>
            <div>Дата на раждане</div><div>${fmtDate(st.birth_date)}</div>
            <div>Място на раждане</div><div>${esc(st.birth_place || '—')}</div>
            <div>Пол</div><div>${esc(st.gender || '—')}</div>
            <div>Гражданство</div><div>${esc(st.citizenship || '—')}</div>
            <div>Адрес</div><div>${esc(st.address || '—')}</div>
            <div>Паралелка</div><div>${esc(st.class_name || '—')}</div>
            <div>Форма на обучение</div><div>${esc(st.form || '—')}</div>
            <div>Статус</div><div>${fmtValue(st.status, { key: 'status' })}</div>
            <div>Дата на записване</div><div>${fmtDate(st.enrollment_date)}</div>
            <div>СОП / ресурсна подкрепа</div><div>${st.has_sop ? 'да' : 'не'} / ${st.resource_support ? 'да' : 'не'}</div>
            <div>Стипендия</div><div>${st.scholarship ? 'да' : 'не'}</div>
          </div>
        </div></div>
        <div>
          <div class="card" style="margin-bottom:16px"><div class="card-head"><h3>Успех по предмети</h3></div>
            <div class="table-wrap"><table class="data">
              <thead><tr><th>Предмет</th><th class="num">Оценки</th><th class="num">Среден</th><th class="num">Срочна</th></tr></thead>
              <tbody>${d.bySubject.map((b) => `<tr><td>${esc(b.subject)}</td><td class="num">${b.count}</td><td class="num">${b.avg ?? '—'}</td><td class="num">${b.term_grade ?? '—'}</td></tr>`).join('') || '<tr><td colspan="4" class="empty">Няма оценки</td></tr>'}</tbody>
            </table></div>
          </div>
          <div class="card"><div class="card-head"><h3>Индивидуални планове и изпити</h3></div><div class="card-body">
            ${d.plans.map((p) => `<div class="pill-row" style="margin-bottom:6px"><span class="pill">${esc(p.kind)} · ${fmtDate(p.from_date)} – ${fmtDate(p.to_date)}</span></div>`).join('') || '<p class="muted small">Няма въведени ИУП.</p>'}
            ${d.exams.map((e) => `<div class="small">${esc(e.kind)} · ${esc(e.subject_name || '')} · ${e.grade ?? '—'} (${fmtDate(e.date)})</div>`).join('') || ''}
          </div></div>
        </div>
      </div>`,

    grades: () => `<div class="card"><div class="card-head"><h3>Оценки</h3><div class="actions small muted">${d.grades.length} записа</div></div>
      <div class="table-wrap"><table class="data">
        <thead><tr><th>Дата</th><th>Предмет</th><th>Оценка</th><th>Вид</th><th>Бележка</th></tr></thead>
        <tbody>${d.grades.map((g) => `<tr><td>${fmtDate(g.date)}</td><td>${esc(g.subject_name || '')}</td>
          <td><b>${g.value ?? esc(g.text_value || '—')}</b></td><td>${esc(g.kind)}</td><td>${esc(g.note || '')}</td></tr>`).join('') || '<tr><td colspan="5" class="empty">Няма оценки</td></tr>'}</tbody>
      </table></div></div>`,

    absences: () => `<div class="card"><div class="card-head"><h3>Отсъствия</h3></div>
      <div class="table-wrap"><table class="data">
        <thead><tr><th>Дата</th><th>Предмет</th><th>Вид</th><th>Причина</th><th>Документ</th></tr></thead>
        <tbody>${d.absences.map((a) => `<tr><td>${fmtDate(a.date)}</td><td>${esc(a.subject_name || '')}</td>
          <td>${fmtValue(a.kind, { key: 'kind' })}</td><td>${esc(a.reason || '')}</td><td>${esc(a.document_no || '')}</td></tr>`).join('') || '<tr><td colspan="5" class="empty">Няма отсъствия</td></tr>'}</tbody>
      </table></div></div>`,

    docs: () => `<div class="card"><div class="card-head"><h3>Издадени документи</h3></div>
      <div class="table-wrap"><table class="data">
        <thead><tr><th>Номер</th><th>Дата</th><th>Вид</th><th>Наименование</th><th>Статус</th></tr></thead>
        <tbody>${d.documents.map((x) => `<tr><td>${esc(x.number || '')}</td><td>${fmtDate(x.date)}</td><td>${esc(x.kind)}</td><td>${esc(x.title)}</td><td>${fmtValue(x.status, { key: 'status' })}</td></tr>`).join('') || '<tr><td colspan="5" class="empty">Няма издадени документи</td></tr>'}</tbody>
      </table></div></div>`,

    history: () => `<div class="card"><div class="card-head"><h3>История на обучението</h3></div><div class="card-body">
      <ul class="timeline">${d.history.map((h) => `<li><div><b>${esc(h.action)}</b> ${h.class_name ? '· ' + esc(h.class_name) : ''}</div>
        <div class="t">${fmtDate(h.from_date)}${h.to_date ? ' – ' + fmtDate(h.to_date) : ''} ${h.document_no ? '· док. ' + esc(h.document_no) : ''}</div>
        ${h.note ? `<div class="small muted">${esc(h.note)}</div>` : ''}</li>`).join('') || '<li class="muted">Няма записи</li>'}</ul>
    </div></div>`,

    family: () => `<div class="card"><div class="card-head"><h3>Родители и настойници</h3></div>
      <div class="table-wrap"><table class="data">
        <thead><tr><th>Име</th><th>Родство</th><th>Телефон</th><th>Електронна поща</th><th>Основен контакт</th></tr></thead>
        <tbody>${d.parents.map((p) => `<tr><td>${esc(p.first_name)} ${esc(p.last_name)}</td><td>${esc(p.relation || '')}</td>
          <td>${esc(p.phone || '')}</td><td>${esc(p.email || '')}</td><td>${p.primary_contact ? 'да' : 'не'}</td></tr>`).join('') || '<tr><td colspan="5" class="empty">Няма въведени родители</td></tr>'}</tbody>
      </table></div></div>`,

    support: () => `<div class="card"><div class="card-head"><h3>Подкрепа за личностно развитие</h3></div><div class="card-body">
      ${d.support.length ? d.support.map((p) => `<div style="margin-bottom:14px">
        <div><b>${esc(p.kind)} подкрепа</b> · ${fmtValue(p.status, { key: 'status' })}</div>
        <div class="small muted">${fmtDate(p.start_date)} – ${fmtDate(p.end_date)}</div>
        <div class="small" style="margin-top:4px"><b>Цели:</b> ${esc(p.goals || '—')}</div>
        <div class="small"><b>Мерки:</b> ${esc(p.measures || '—')}</div>
        <div class="small"><b>Напредък:</b> ${esc(p.progress || '—')}</div>
      </div>`).join('') : '<p class="muted">Няма активни планове за подкрепа.</p>'}
    </div></div>`,
  };

  const body = $('#tab-body', view);
  const show = (name) => {
    body.innerHTML = tabs[name]();
    view.querySelectorAll('#tabs button').forEach((b) => b.classList.toggle('active', b.dataset.tab === name));
  };
  view.querySelectorAll('#tabs button').forEach((b) => b.addEventListener('click', () => show(b.dataset.tab)));
  show('overview');
}
