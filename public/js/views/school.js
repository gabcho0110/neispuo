// Паралелки, учебни планове (тематични разпределения), разписания и
// учителски отсъствия – единен изглед и логика с електронния дневник.
// Източник: docs-dnevnik.mon.bg – ръководства на администратора и учителя.

import { api, esc, icon, modal, toast, fmtDate, confirmDialog, $ } from '../core.js';
import {
  pageHead, selectBox, tabs, wireTabs, card, statRow, dataTable,
  badge, note, filterBar, actionBar, btn, check, grid,
} from './workspace.js';

const today = () => new Date().toISOString().slice(0, 10);
const opts = (rows, value, label = 'name') => rows.map((r) => `<option value="${r.id}" ${String(r.id) === String(value) ? 'selected' : ''}>${esc(r[label] || r.name || '—')}</option>`).join('');
const staffOpts = (rows, value = '') => opts(rows.map((s) => ({ id: s.id, name: `${s.first_name} ${s.last_name}` })), value);
const q = (key, extra = {}) => {
  const p = new URLSearchParams({ limit: 500, ...extra });
  return `/${key}?${p.toString()}`;
};

async function refs(...keys) {
  const out = {};
  await Promise.all(keys.map(async (k) => {
    try { out[k] = (await api(q(k))).rows; } catch (e) { out[k] = []; }
  }));
  return out;
}

// =============================================================== ПАРАЛЕЛКИ
export async function renderClassWorkspace(view, state) {
  const hashQ = new URLSearchParams(location.hash.split('?')[1] || '');
  const id = Number(hashQ.get('id'));
  const canWrite = state.user.can_write.includes('classes') || state.user.role === 'sysadmin';

  if (id) return renderClassDetail(view, state, id, canWrite);

  const rows = (await api(q('classes'))).rows;
  const years = (await api(q('academic_years'))).rows;
  const activeTab = hashQ.get('tab') === 'close' ? 'close' : 'list';

  const head = pageHead({
    title: 'Паралелки',
    subtitle: 'Създаване, настройване, проверка и приключване на дневниците',
    context: `<span class="wk-tag">Дневници <b>${rows.length}</b></span>
      <span class="wk-tag">Приключени <b>${rows.filter((r) => r.status === 'приключен').length}</b></span>`,
    actions: canWrite ? btn('Създай дневници', { iconName: 'plus', tone: 'primary', attrs: 'data-a="class-new"' }) : '',
  });

  view.innerHTML = `${head}
    ${statRow([
      { label: 'Паралелки', value: rows.length, tone: 'accent' },
      { label: 'Ученици', value: rows.reduce((s, r) => s + (r.students_count || 0), 0) },
      { label: 'Приключени', value: rows.filter((r) => r.status === 'приключен').length, tone: 'good' },
      { label: 'Архивирани', value: rows.filter((r) => r.status === 'архивиран').length, tone: 'warn' },
    ])}
    ${tabs([{ key: 'list', label: 'Паралелки' }, { key: 'close', label: 'Приключване' }], activeTab)}
    <div id="wk-body"></div>`;

  const body = $('#wk-body', view);
  const list = () => card({
    title: 'Паралелки',
    subtitle: 'Отворете паралелка, за да видите основните данни, предметите, учениците и разписанието.',
    body: dataTable({
      columns: [
        { key: 'name', label: 'Паралелка', render: (r) => `<a href="#/r/classes?id=${r.id}">${esc(r.name || `${r.grade}${r.letter}`)}</a>` },
        { key: 'grade', label: 'Клас', cls: 'num' },
        { key: 'form', label: 'Форма' },
        { key: 'profile', label: 'Профил' },
        { key: 'teacher', label: 'Класен ръководител', render: (r) => esc(r.teacher_name || '—') },
        { key: 'plan', label: 'Учебен план', render: (r) => esc(r.plan_name || '—') },
        { key: 'students', label: 'Ученици', cls: 'num' },
        { key: 'status', label: 'Статус', render: (r) => badge(r.status, r.status === 'активна' ? 'good' : r.status === 'приключен' ? 'warn' : 'mute') },
        { key: 'journal', label: '', render: (r) => `<a class="wk-btn sm" href="#/journal?class=${r.id}">Дневник</a>` },
      ],
      rows, empty: 'Няма паралелки. Създайте дневник с „Създай дневници“.',
    }),
  });

  const close = () => card({
    title: 'Приключване',
    subtitle: 'Приключен дневник не може да се променя; при нужда приключването се премахва.',
    body: `${note('При приключване се създава PDF от дневника и се поставя статус „приключен“. Подписване с КЕП не е реализирано в тази институционална система.')}
      ${dataTable({
        columns: [
          { key: 'name', label: 'Паралелка', render: (r) => esc(r.name || `${r.grade}${r.letter}`) },
          { key: 'teacher', label: 'Класен ръководител', render: (r) => esc(r.teacher_name || '—') },
          { key: 'status', label: 'Статус', render: (r) => badge(r.status, r.status === 'приключен' ? 'warn' : 'good') },
          { key: 'act', label: 'Приключи', render: (r) => canWrite ? `<label class="wk-inline"><input type="checkbox" data-close="${r.id}" ${r.status === 'приключен' ? 'checked' : ''}> да</label>` : '—' },
        ],
        rows, empty: 'Няма паралелки за приключване.',
      })}
      ${canWrite ? actionBar([btn('Приключи', { tone: 'primary', attrs: 'data-a="close-save"' })]) : ''}`,
  });

  body.innerHTML = activeTab === 'close' ? close() : list();
  wireTabs(view, (key) => { body.innerHTML = key === 'close' ? close() : list(); });

  body.addEventListener('click', async (e) => {
    const el = e.target.closest('[data-a]');
    if (!el) return;
    if (el.dataset.a === 'class-new') {
      const r = await refs('academic_years', 'staff', 'shifts', 'curricula');
      classModal(r, view, state);
    }
    if (el.dataset.a === 'close-save') {
      const chosen = Array.from(body.querySelectorAll('[data-close]'));
      try {
        for (const cb of chosen) {
          await api('/journal/close', { method: 'POST', body: { class_id: Number(cb.dataset.close), status: cb.checked ? 'приключен' : 'активна' } });
        }
        toast('Статусът на дневниците е обновен.', 'ok');
        renderClassWorkspace(view, state);
      } catch (err) { toast(err.message, 'error'); }
    }
  });
}

function classModal(r, view, state) {
  modal({
    title: 'Създай дневници',
    body: `<div class="form-grid">
      <label class="field"><span>Учебна година</span><select name="year_id">${opts(r.academic_years, r.academic_years[0]?.id)}</select></label>
      <label class="field"><span>Клас</span><input type="number" name="grade" value="8" min="1" max="12"></label>
      <label class="field"><span>Буква</span><input name="letter" value="А" required></label>
      <label class="field"><span>Наименование</span><input name="name" placeholder="8А"></label>
      <label class="field"><span>Форма на обучение</span><select name="form">${['дневна', 'вечерна', 'задочна', 'индивидуална', 'комбинирана'].map((f) => `<option>${f}</option>`).join('')}</select></label>
      <label class="field"><span>Смяна</span><select name="shift_id"><option value="">—</option>${opts(r.shifts, '')}</select></label>
      <label class="field"><span>Класен ръководител</span><select name="class_teacher_id"><option value="">—</option>${staffOpts(r.staff)}</select></label>
      <label class="field"><span>Учебен план</span><select name="plan_id"><option value="">—</option>${opts(r.curricula, '')}</select></label>
    </div>`,
    submitText: 'Запази',
    onSubmit: async (v) => {
      await api('/classes', { method: 'POST', body: { ...v, grade: Number(v.grade), year_id: Number(v.year_id), status: 'активна' } });
      toast('Дневникът е създаден.', 'ok');
      renderClassWorkspace(view, state);
    },
  });
}

async function renderClassDetail(view, state, id, canWrite) {
  const [classes, students, schedule, plans, staff] = await Promise.all([
    api(q('classes')), api(q('students', { class_id: id })), api(q('schedule', { class_id: id })),
    api(q('curricula')), api(q('staff')),
  ]);
  const cls = classes.rows.find((c) => c.id === id);
  if (!cls) return (view.innerHTML = note('Паралелката не е намерена.'));
  const plan = plans.rows.find((p) => p.id === cls.plan_id);
  const items = plan ? (await api(q('curriculum_items', { curriculum_id: plan.id }))).rows : [];
  const teacherName = (sid) => {
    const s = staff.rows.find((x) => x.id === sid);
    return s ? `${s.first_name} ${s.last_name}` : '—';
  };

  view.innerHTML = `${pageHead({
    title: `${cls.name || `${cls.grade}${cls.letter}`} – дневник`,
    subtitle: `${esc(cls.kind || '')} · ${esc(cls.form || '')} · класен ръководител: ${esc(cls.teacher_name || 'не е въведен')}`,
    context: `<span class="wk-tag">Учебен план <b>${esc(plan?.name || '—')}</b></span>
      <span class="wk-tag">Смяна <b>${esc(cls.shift_name || '—')}</b></span>
      <span class="wk-tag">Статус <b>${esc(cls.status)}</b></span>`,
    actions: `<a class="wk-btn" href="#/r/classes">Паралелки</a>
      <a class="wk-btn primary" href="#/journal?class=${id}">Отвори дневника</a>
      ${btn('Печат', { iconName: 'print', attrs: 'onclick="window.print()"' })}`,
  })}
  ${tabs([
    { key: 'main', label: 'Основни данни' }, { key: 'subjects', label: 'Предмети' },
    { key: 'students', label: 'Ученици' }, { key: 'schedule', label: 'Разписания' },
    { key: 'plan', label: 'Годишна програма' },
  ], 'main')}
  <div id="wk-body"></div>`;

  const body = $('#wk-body', view);
  const sections = {
    main: () => card({
      title: 'Основни данни',
      body: `<div class="wk-grid">${[
        ['Паралелка', cls.name], ['Клас', cls.grade], ['Вид', cls.kind], ['Форма на обучение', cls.form],
        ['Профил', cls.profile || '—'], ['Смяна', cls.shift_name || '—'],
        ['Класен ръководител', cls.teacher_name || '—'], ['Кабинет', cls.room || '—'],
        ['Учебен план', plan?.name || '—'], ['Статус', cls.status],
      ].map(([k, v]) => `<div class="wk-inline"><b style="min-width:160px">${esc(k)}</b><span>${esc(v || '—')}</span></div>`).join('')}</div>`,
    }),
    subjects: () => card({
      title: 'Предмети',
      subtitle: 'Предметите от учебния план и разписанието на паралелката.',
      body: dataTable({
        columns: [
          { key: 'subject', label: 'Предмет', render: (i) => esc(i.subject_name || i.name) },
          { key: 'hours', label: 'Седмични часове', cls: 'num', render: (i) => i.weekly_hours ?? '—' },
          { key: 'teacher', label: 'Учител', render: (i) => esc(i.teacher_name || '—') },
        ],
        rows: items.length ? items.map((i) => ({ ...i, teacher_name: teacherName((schedule.rows.find((s) => s.subject_id === i.subject_id) || {}).teacher_id) }))
          : schedule.rows.map((s) => ({ subject_name: s.subject_name, teacher_name: s.teacher_name })),
        empty: 'Няма предмети.',
      }),
    }),
    students: () => card({
      title: 'Ученици',
      body: dataTable({
        columns: [
          { key: 'n', label: '№', cls: 'num', render: (_, i) => i + 1 },
          { key: 'name', label: 'Ученик', render: (s) => `<a href="#/student/${s.id}">${esc(s.first_name)} ${esc(s.last_name)}</a>` },
          { key: 'lon', label: 'ЛОН' },
          { key: 'status', label: 'Статус', render: (s) => badge(s.status, 'good') },
          { key: 'journal', label: '', render: (s) => `<a class="wk-btn sm" href="#/student/${s.id}">ЛОД</a>` },
        ],
        rows: students.rows, empty: 'Няма записани ученици.',
      }),
    }),
    schedule: () => card({
      title: 'Разписания',
      body: dataTable({
        columns: [
          { key: 'day', label: 'Ден', render: (s) => ['', 'Понеделник', 'Вторник', 'Сряда', 'Четвъртък', 'Петък'][s.day_of_week] || '—' },
          { key: 'period', label: 'Час', cls: 'num', render: (s) => s.period_no },
          { key: 'subject', label: 'Предмет', render: (s) => esc(s.subject_name || '—') },
          { key: 'teacher', label: 'Учител', render: (s) => esc(s.teacher_name || '—') },
          { key: 'room', label: 'Стая' },
          { key: 'kind', label: 'Вид', render: (s) => badge(s.kind, s.kind === 'редовен' ? 'mute' : 'warn') },
        ],
        rows: schedule.rows, empty: 'Няма разписание.',
      }),
    }),
    plan: () => card({
      title: 'Годишна програма',
      subtitle: plan ? `${esc(plan.name)} · ${esc(plan.kind)} · утвърден ${fmtDate(plan.approved_at)}` : 'Няма учебен план.',
      body: dataTable({
        columns: [
          { key: 'subject', label: 'Предмет', render: (i) => esc(i.subject_name) },
          { key: 'section', label: 'Раздел' },
          { key: 'weekly', label: 'Седмично', cls: 'num', render: (i) => i.weekly_hours },
          { key: 'annual', label: 'Годишно', cls: 'num', render: (i) => i.annual_hours },
          { key: 'weeks', label: 'Седмици', cls: 'num', render: (i) => i.weeks },
        ],
        rows: items, empty: 'Няма теми.',
      }),
    }),
  };
  body.innerHTML = sections.main();
  wireTabs(view, (key) => { body.innerHTML = sections[key](); });
}

// =============================================================== УЧЕБНИ ПЛАНОВЕ
export async function renderCurriculumWorkspace(view, state) {
  const plans = (await api(q('curricula'))).rows;
  const allItems = (await api(q('curriculum_items'))).rows;
  const subjects = (await api(q('subjects'))).rows;
  const years = (await api(q('academic_years'))).rows;
  const canWrite = state.user.can_write.includes('curricula') || state.user.role === 'sysadmin';
  const hashQ = new URLSearchParams(location.hash.split('?')[1] || '');
  let active = hashQ.get('tab') === 'items' ? 'items' : 'plans';
  let planId = Number(hashQ.get('plan')) || plans[0]?.id || 0;

  const render = () => {
    view.innerHTML = `${pageHead({
      title: 'Тематични разпределения',
      subtitle: 'Учебни планове, раздели и теми за дневниците',
      context: `<span class="wk-tag">Планове <b>${plans.length}</b></span><span class="wk-tag">Теми <b>${allItems.length}</b></span>`,
      actions: canWrite ? `${btn('Ново тематично разпределение', { iconName: 'plus', tone: 'primary', attrs: 'data-a="plan-new"' })}
        ${btn('Нова тема', { iconName: 'plus', attrs: 'data-a="item-new"' })}` : '',
    })}
    ${tabs([{ key: 'plans', label: 'Разпределения' }, { key: 'items', label: 'Теми' }], active)}
    <div id="wk-body"></div>`;
    const body = $('#wk-body', view);
    const plansView = () => card({
      title: 'Тематични разпределения',
      subtitle: 'Ново разпределение → наименование → теми с номер и наименование.',
      body: dataTable({
        columns: [
          { key: 'name', label: 'Наименование', render: (p) => `<a href="#/r/curricula?tab=items&plan=${p.id}">${esc(p.name)}</a>` },
          { key: 'kind', label: 'Вид', render: (p) => badge(p.kind, 'mute') },
          { key: 'grade', label: 'Клас', cls: 'num' },
          { key: 'year', label: 'Учебна година', render: (p) => esc(p.year_name || '—') },
          { key: 'items', label: 'Предмети', cls: 'num', render: (p) => p.items_count },
          { key: 'hours', label: 'Седмични часове', cls: 'num', render: (p) => p.weekly_total },
          { key: 'status', label: 'Статус', render: (p) => badge(p.status, 'good') },
        ],
        rows: plans, empty: 'Няма учебни планове.',
      }),
    });
    const itemsView = () => {
      const items = allItems.filter((i) => i.curriculum_id === planId);
      return card({
        title: 'Теми на разпределението',
        subtitle: plans.find((p) => p.id === planId)?.name || 'Изберете разпределение',
        actions: selectBox('wk-plan', plans.map((p) => ({ id: p.id, name: p.name })), planId, 'Разпределение'),
        body: `${note('Всяка тема има <b>номер</b> и <b>наименование</b>. В дневника те се отбелязват с „Взет“ или се избират от това разпределение.')}
          ${dataTable({
            columns: [
              { key: 'subject', label: 'Предмет', render: (i) => esc(i.subject_name) },
              { key: 'section', label: 'Раздел', render: (i) => badge(i.section, 'mute') },
              { key: 'weekly', label: 'Седмично', cls: 'num', render: (i) => i.weekly_hours },
              { key: 'annual', label: 'Годишно', cls: 'num', render: (i) => i.annual_hours },
              { key: 'weeks', label: 'Седмици', cls: 'num', render: (i) => i.weeks },
              { key: 'act', label: '', render: (i) => canWrite ? btn('✕', { tone: 'danger sm', attrs: `data-a="item-del" data-id="${i.id}"` }) : '' },
            ],
            rows: items, empty: 'Няма теми. Добавете с „Нова тема“.',
          })}`,
      });
    };
    body.innerHTML = active === 'items' ? itemsView() : plansView();
    wireTabs(view, (key) => { active = key; body.innerHTML = key === 'items' ? itemsView() : plansView(); });
    $('#wk-plan', view)?.addEventListener('change', (e) => { planId = Number(e.target.value); body.innerHTML = itemsView(); });
  };
  render();

  view.onclick = async (e) => {
    const el = e.target.closest('[data-a]');
    if (!el) return;
    if (el.dataset.a === 'plan-new') {
      modal({
        title: 'Ново тематично разпределение',
        body: `<div class="form-grid">
          <label class="field span-2"><span>Наименование *</span><input name="name" required></label>
          <label class="field"><span>Вид</span><select name="kind"><option>училищен</option><option>рамков</option><option>типов</option></select></label>
          <label class="field"><span>Клас</span><input type="number" name="grade" value="8"></label>
          <label class="field"><span>Учебна година</span><select name="year_id">${opts(years, years[0]?.id)}</select></label>
          <label class="field"><span>Утвърден от</span><input name="approved_by"></label>
        </div>`,
        onSubmit: async (v) => {
          await api('/curricula', { method: 'POST', body: { ...v, grade: Number(v.grade), year_id: Number(v.year_id), status: 'действащ' } });
          toast('Разпределението е създадено.', 'ok');
          renderCurriculumWorkspace(view, state);
        },
      });
    } else if (el.dataset.a === 'item-new') {
      modal({
        title: 'Нова тема',
        body: `<div class="form-grid">
          <label class="field span-2"><span>Разпределение</span><select name="curriculum_id">${opts(plans, planId)}</select></label>
          <label class="field span-2"><span>Предмет</span><select name="subject_id">${opts(subjects, subjects[0]?.id)}</select></label>
          <label class="field"><span>Раздел</span><select name="section">${['задължителни', 'избираеми', 'факултативни', 'профилирани', 'професионална подготовка'].map((s) => `<option>${s}</option>`).join('')}</select></label>
          <label class="field"><span>Седмични часове</span><input type="number" step="0.5" name="weekly_hours" value="0"></label>
          <label class="field"><span>Годишни часове</span><input type="number" step="0.5" name="annual_hours" value="0"></label>
          <label class="field"><span>Седмици</span><input type="number" name="weeks" value="34"></label>
        </div>`,
        onSubmit: async (v) => {
          await api('/curriculum_items', { method: 'POST', body: { ...v, curriculum_id: Number(v.curriculum_id), subject_id: Number(v.subject_id), weekly_hours: Number(v.weekly_hours), annual_hours: Number(v.annual_hours), weeks: Number(v.weeks) } });
          toast('Темата е добавена.', 'ok');
          renderCurriculumWorkspace(view, state);
        },
      });
    } else if (el.dataset.a === 'item-del') {
      const ok = await confirmDialog('Изтриване на тема', 'Сигурни ли сте?', 'Изтрий');
      if (!ok) return;
      try { await api(`/curriculum_items/${el.dataset.id}`, { method: 'DELETE' }); toast('Темата е изтрита.', 'ok'); renderCurriculumWorkspace(view, state); }
      catch (err) { toast(err.message, 'error'); }
    }
  };
}

// =============================================================== РАЗПИСАНИЕ
export async function renderScheduleWorkspace(view, state) {
  const [slots, classes, subjects, staff, shifts, days] = await Promise.all([
    api(q('schedule')), api(q('classes')), api(q('subjects')), api(q('staff')),
    api(q('shifts')), api(q('non_school_days')),
  ]);
  const canWrite = state.user.can_write.includes('schedule') || state.user.role === 'sysadmin';
  const daysNames = ['', 'Понеделник', 'Вторник', 'Сряда', 'Четвъртък', 'Петък'];
  const maxPeriod = Math.max(7, ...slots.rows.map((s) => s.period_no || 0));

  const gridRows = Array.from({ length: maxPeriod }, (_, i) => {
    const n = i + 1;
    return { n, cells: daysNames.slice(1).map((_, di) => slots.rows.filter((s) => s.period_no === n && s.day_of_week === di + 1)) };
  });

  view.innerHTML = `${pageHead({
    title: 'Разписание',
    subtitle: 'Седмично разписание, смени и неучебни дни',
    context: `<span class="wk-tag">Часове <b>${slots.rows.length}</b></span><span class="wk-tag">Смени <b>${shifts.rows.length}</b></span><span class="wk-tag">Неучебни дни <b>${days.rows.length}</b></span>`,
    actions: canWrite ? btn('Ново разписание', { iconName: 'plus', tone: 'primary', attrs: 'data-a="slot-new"' }) : '',
  })}
  ${tabs([{ key: 'week', label: 'Седмично разписание' }, { key: 'shifts', label: 'Смени' }, { key: 'days', label: 'Неучебни дни' }], 'week')}
  <div id="wk-body"></div>`;

  const body = $('#wk-body', view);
  const week = () => card({
    title: 'Седмично разписание',
    subtitle: 'Всеки час съдържа предмет, учител и кабинет.',
    body: `<div class="wk-table-wrap"><table class="wk-table">
      <thead><tr><th>Час</th>${daysNames.slice(1).map((d) => `<th>${d}</th>`).join('')}</tr></thead>
      <tbody>${gridRows.map((r) => `<tr><td><b>${r.n}</b></td>${r.cells.map((cell) => `<td>${cell.map((s) => `<div class="s">${esc(s.subject_name || '—')}</div>
        <div class="t">${esc(s.class_name || '')} · ${esc(s.teacher_name || '—')}${s.room ? ' · ' + esc(s.room) : ''}</div>`).join('') || '<span class="wk-muted">—</span>'}</td>`).join('')}</tr>`).join('')}</tbody>
    </table></div>`,
  });
  const shiftTable = () => card({
    title: 'Смени',
    body: dataTable({
      columns: [
        { key: 'name', label: 'Смяна' }, { key: 'start_time', label: 'Начало' },
        { key: 'end_time', label: 'Край' }, { key: 'year', label: 'Учебна година', render: (s) => esc(s.year_name || '—') },
      ],
      rows: shifts.rows, empty: 'Няма смени.',
    }),
  });
  const daysTable = () => card({
    title: 'Неучебни дни',
    body: dataTable({
      columns: [
        { key: 'date', label: 'Дата', render: (d) => fmtDate(d.date) }, { key: 'name', label: 'Наименование' },
        { key: 'kind', label: 'Вид', render: (d) => badge(d.kind, 'warn') }, { key: 'note', label: 'Бележка' },
      ],
      rows: days.rows, empty: 'Няма неучебни дни.',
    }),
  });
  body.innerHTML = week();
  wireTabs(view, (key) => { body.innerHTML = key === 'shifts' ? shiftTable() : key === 'days' ? daysTable() : week(); });

  view.onclick = (e) => {
    if (!e.target.closest('[data-a="slot-new"]')) return;
    modal({
      title: 'Ново разписание',
      body: `<div class="form-grid">
        <label class="field"><span>Паралелка</span><select name="class_id">${opts(classes.rows, classes.rows[0]?.id)}</select></label>
        <label class="field"><span>Предмет</span><select name="subject_id">${opts(subjects.rows, subjects.rows[0]?.id)}</select></label>
        <label class="field"><span>Учител</span><select name="teacher_id"><option value="">—</option>${staffOpts(staff.rows)}</select></label>
        <label class="field"><span>Ден</span><select name="day_of_week">${daysNames.slice(1).map((d, i) => `<option value="${i + 1}">${d}</option>`).join('')}</select></label>
        <label class="field"><span>Час №</span><input type="number" name="period_no" value="1"></label>
        <label class="field"><span>Кабинет</span><input name="room"></label>
      </div>`,
      onSubmit: async (v) => {
        const y = (await api(q('academic_years'))).rows[0];
        await api('/schedule', { method: 'POST', body: { ...v, year_id: y?.id, class_id: Number(v.class_id), subject_id: Number(v.subject_id), teacher_id: v.teacher_id ? Number(v.teacher_id) : null, day_of_week: Number(v.day_of_week), period_no: Number(v.period_no), kind: 'редовен' } });
        toast('Разписанието е запазено.', 'ok');
        renderScheduleWorkspace(view, state);
      },
    });
  };
}

// =============================================================== ПРОВЕРКА НА ДНЕВНИЦИТЕ
export async function renderJournalCheck(view, state) {
  const d = await api('/journal/check');
  const tabsList = [
    { key: 'coverage', label: 'Покритие по паралелки' },
    { key: 'missing', label: 'Невписани теми', count: d.missing.length },
  ];
  view.innerHTML = `${pageHead({
    title: 'Проверка на дневниците',
    subtitle: 'Взети и проверени занятия по паралелки · справка за невписани теми',
    context: `<span class="wk-tag">Учебна година <b>${esc(d.year?.name || '—')}</b></span>
      <span class="wk-tag">Паралелки <b>${d.rows.length}</b></span>
      <span class="wk-tag">Невписани теми <b>${d.missing.length}</b></span>`,
    actions: btn('Печат', { iconName: 'print', attrs: 'onclick="window.print()"' }),
  })}
  ${statRow([
    { label: 'Занятия', value: d.rows.reduce((s, r) => s + r.lessons, 0), tone: 'accent' },
    { label: 'Взети теми', value: d.rows.reduce((s, r) => s + r.taken, 0), tone: 'good' },
    { label: 'Оценки', value: d.rows.reduce((s, r) => s + r.grades, 0) },
    { label: 'Отсъствия', value: d.rows.reduce((s, r) => s + r.absences, 0), tone: 'warn' },
  ])}
  ${tabs(tabsList, 'coverage')}
  <div id="wk-body"></div>`;

  const body = $('#wk-body', view);
  const coverage = () => card({
    title: 'Покритие по паралелки',
    subtitle: 'Процентът е от занятията с взета тема.',
    body: dataTable({
      columns: [
        { key: 'class', label: 'Паралелка', render: (r) => `<a href="#/journal?class=${r.id}">${esc(r.name)}</a>` },
        { key: 'students', label: 'Ученици', cls: 'num' },
        { key: 'lessons', label: 'Занятия', cls: 'num' },
        { key: 'taken', label: 'Взети теми', cls: 'num' },
        { key: 'grades', label: 'Оценки', cls: 'num' },
        { key: 'absences', label: 'Отсъствия', cls: 'num' },
        { key: 'coverage', label: 'Покритие', render: (r) => `<span class="wk-badge ${r.coverage >= 80 ? 'good' : r.coverage >= 50 ? 'warn' : 'bad'}">${r.coverage}%</span>` },
        { key: 'status', label: 'Статус', render: (r) => badge(r.status, r.status === 'приключен' ? 'warn' : 'good') },
      ],
      rows: d.rows, empty: 'Няма дневници за проверка.',
    }),
  });
  const missing = () => card({
    title: 'Невписани теми',
    subtitle: 'Занятия без тема – справка „Невписани теми“.',
    body: dataTable({
      columns: [
        { key: 'date', label: 'Дата', render: (m) => fmtDate(m.date) },
        { key: 'class', label: 'Паралелка', render: (m) => esc(m.class_name || '—') },
        { key: 'period', label: 'Час', cls: 'num', render: (m) => m.period_no },
        { key: 'teacher', label: 'Учител', render: (m) => esc(m.teacher_name || '—') },
        { key: 'act', label: '', render: (m) => `<a class="wk-btn sm" href="#/journal?class=${m.class_id}">Отвори</a>` },
      ],
      rows: d.missing, empty: 'Няма невписани теми.',
    }),
  });
  body.innerHTML = coverage();
  wireTabs(view, (key) => { body.innerHTML = key === 'missing' ? missing() : coverage(); });
}

// =============================================================== УЧИТЕЛСКИ ОТСЪСТВИЯ
export async function renderTeacherAbsenceWorkspace(view, state) {
  const [rows, staff, schedule] = await Promise.all([
    api(q('teacher_absences')), api(q('staff')), api(q('schedule')),
  ]);
  const canWrite = state.user.can_write.includes('teacher_absences') || state.user.role === 'sysadmin';
  const me = state.user.staff_id;

  view.innerHTML = `${pageHead({
    title: 'Учителски отсъствия',
    subtitle: 'Отсъствия, замествания и лекторски часове',
    context: `<span class="wk-tag">Отсъствия <b>${rows.rows.length}</b></span><span class="wk-tag">С заместващ <b>${rows.rows.filter((r) => r.substitute_id).length}</b></span>`,
    actions: canWrite ? btn('Ново отсъствие', { iconName: 'plus', tone: 'primary', attrs: 'data-a="ta-new"' }) : '',
  })}
  ${tabs([{ key: 'all', label: 'Всички отсъствия' }, { key: 'mine', label: 'Мои отсъствия' }, { key: 'subs', label: 'Мои замествания' }], 'all')}
  <div id="wk-body"></div>`;

  const body = $('#wk-body', view);
  const tableFor = (list) => dataTable({
    columns: [
      { key: 'teacher', label: 'Учител', render: (r) => esc(r.staff_name || '—') },
      { key: 'from', label: 'От', render: (r) => fmtDate(r.date_from) },
      { key: 'to', label: 'До', render: (r) => fmtDate(r.date_to) },
      { key: 'kind', label: 'Вид', render: (r) => badge(r.kind, 'warn') },
      { key: 'reason', label: 'Причина' },
      { key: 'sub', label: 'Заместващ', render: (r) => r.substitute_name ? `${esc(r.substitute_name)} <span class="wk-muted small">(зам)</span>` : badge('без постоянно заместващ учител', 'warn') },
      { key: 'doc', label: 'Документ №' },
    ],
    rows: list, empty: 'Няма отсъствия.',
  });
  body.innerHTML = tableFor(rows.rows);
  wireTabs(view, (key) => {
    body.innerHTML = tableFor(key === 'mine' ? rows.rows.filter((r) => r.staff_id === me)
      : key === 'subs' ? rows.rows.filter((r) => r.substitute_id === me) : rows.rows);
  });

  view.onclick = (e) => {
    if (!e.target.closest('[data-a="ta-new"]')) return;
    modal({
      title: 'Ново отсъствие',
      wide: true,
      body: `<div class="form-grid">
        <label class="field"><span>Учител</span><select name="staff_id">${staffOpts(staff.rows, staff.rows[0]?.id)}</select></label>
        <label class="field"><span>Вид</span><select name="kind"><option>болничен</option><option>отпуск</option><option>обучение</option><option>друго</option></select></label>
        <label class="field"><span>От дата</span><input type="date" name="date_from" value="${today()}"></label>
        <label class="field"><span>До дата</span><input type="date" name="date_to" value="${today()}"></label>
        <label class="field"><span>Заместващ</span><select name="substitute_id"><option value="">— без постоянно заместващ учител —</option>${staffOpts(staff.rows)}</select></label>
        <label class="field"><span>Документ №</span><input name="document_no"></label>
        <label class="field span-2"><span>Причина / начин на заместване</span><input name="reason" placeholder="преподавател по предмета / заместник неспециалист / часа ще бъде свободен / външен лектор"></label>
      </div>`,
      onSubmit: async (v) => {
        await api('/teacher_absences', { method: 'POST', body: { ...v, staff_id: Number(v.staff_id), substitute_id: v.substitute_id ? Number(v.substitute_id) : null } });
        toast('Отсъствието е запазено.', 'ok');
        renderTeacherAbsenceWorkspace(view, state);
      },
    });
  };
}
