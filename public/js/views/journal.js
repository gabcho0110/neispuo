// Електронен дневник – единен изглед с останалите модули на учебния процес.
// Терминология и логика според публичното ръководство на НЕИСПУО:
// https://docs-dnevnik.mon.bg/rakovodstvo-na-uchitelya/dnevnik-V-XII и др.

import { api, esc, icon, modal, toast, fmtDate, confirmDialog, $ } from '../core.js';
import {
  pageHead, selectBox, tabs, wireTabs, card, statRow, dataTable,
  badge, note, filterBar, actionBar, btn, check, grid,
} from './workspace.js';

const params = () => new URLSearchParams(location.hash.split('?')[1] || '');
const today = () => new Date().toISOString().slice(0, 10);
let rememberedTab = 'grades';

// Ред и наименования според официалните обучаващи видеа на МОН за НЕИСПУО:
// Оценки · Отсъствия · Теми · Отзиви · Резултати · Срещи с родители ·
// Контролни · Индивидуална работа · Разписание · Общ. панел на учители ...
const TABS = [
  { key: 'grades', label: 'Оценки' },
  { key: 'absences', label: 'Отсъствия' },
  { key: 'topics', label: 'Теми' },
  { key: 'reviews', label: 'Отзиви' },
  { key: 'results', label: 'Резултати' },
  { key: 'meetings', label: 'Срещи с родители' },
  { key: 'controls', label: 'Контролни' },
  { key: 'individual', label: 'Индивидуална работа' },
  { key: 'schedule', label: 'Разписание' },
  { key: 'hours', label: 'Хорариум' },
  { key: 'plan', label: 'Тематично разпределение' },
  { key: 'support', label: 'Подкрепа' },
  { key: 'sanctions', label: 'Санкции' },
  { key: 'corrections', label: 'Поправки' },
];

export async function renderJournal(view, state) {
  const p = params();
  const classes = (await api('/classes?limit=200')).rows;
  if (!classes.length) {
    view.innerHTML = card({ title: 'Дневник', body: note('Няма създадени паралелки. Създайте дневници от „Паралелки“.') });
    return;
  }
  const classId = Number(p.get('class')) || classes[0].id;
  let subjectId = Number(p.get('subject')) || 0;
  const d = await api(`/journal?class_id=${classId}${subjectId ? `&subject_id=${subjectId}` : ''}`);
  if (!subjectId && d.subjects.length) subjectId = d.subjects[0].id;
  const full = subjectId ? await api(`/journal?class_id=${classId}&subject_id=${subjectId}`) : d;
  const hours = await api(`/schedule/hours?class_id=${classId}`).catch(() => ({ weeks: 34, rows: [] }));

  const cls = full.class;
  const subject = full.subjects.find((s) => s.id === subjectId);
  const term = full.terms.find((t) => t.id === Number(p.get('term'))) || null;
  const writable = (key) => state.user.can_write.includes(key) || state.user.role === 'sysadmin';
  const canGrade = writable('grades');
  const canAbsence = writable('absences');
  const canLesson = writable('lessons');
  const studentName = (id) => {
    const s = full.students.find((x) => x.id === id);
    return s ? `${s.first_name} ${s.last_name}` : '—';
  };
  const inTerm = (row) => !term || !row.date || (row.date >= term.start_date && row.date <= term.end_date);
  const grades = full.grades.filter(inTerm);
  const absences = full.absences.filter(inTerm);
  let activeTab = TABS.some((t) => t.key === p.get('tab')) ? p.get('tab') : rememberedTab;

  const classOptions = classes.map((c) => ({ id: c.id, name: `${c.name} · ${c.form || ''}` }));
  const subjectOptions = full.subjects.map((s) => ({ id: s.id, name: s.name }));
  const termOptions = [{ id: 0, name: 'За цялата година' }, ...full.terms.map((t) => ({ id: t.id, name: t.name }))];

  const head = pageHead({
    title: 'Дневник',
    subtitle: `${esc(cls.name)} · ${esc(cls.profile || cls.kind || '')} · класен ръководител: ${cls.class_teacher_id ? 'въведен' : 'не е въведен'}`,
    context: `<span class="wk-tag">Учебна година <b>${esc(state.year ? state.year.name : '—')}</b></span>
      <span class="wk-tag">Срок <b>${esc(term ? term.name : 'цялата година')}</b></span>
      <span class="wk-tag">Предмет <b>${esc(subject ? subject.name : '—')}</b></span>
      <span class="wk-tag">Статус <b>${esc(cls.status)}</b></span>`,
    actions: `${selectBox('wk-class', classOptions, classId, 'Паралелка')}
      ${selectBox('wk-subject', subjectOptions, subjectId, 'Предмет')}
      ${selectBox('wk-term', termOptions, term ? term.id : 0, 'Период')}
      ${btn('Печат', { iconName: 'print', attrs: 'onclick="window.print()"' })}`,
  });

  const stats = statRow([
    { label: 'Ученици', value: full.students.length, detail: 'активен статус' },
    { label: 'Оценки по предмета', value: grades.length, detail: subject ? subject.name : '' , tone: 'accent' },
    {
      label: 'Среден успех',
      value: grades.filter((g) => g.value != null).length
        ? (grades.filter((g) => g.value != null).reduce((a, b) => a + b.value, 0) / grades.filter((g) => g.value != null).length).toFixed(2)
        : '—',
      detail: 'срочните не се включват',
    },
    {
      label: 'Отсъствия',
      value: absences.length,
      detail: `${absences.filter((a) => a.kind === 'неизвинено').length} неизвинени`,
      tone: absences.some((a) => a.kind === 'неизвинено') ? 'warn' : '',
    },
  ]);

  const gradeChip = (g) => {
    const value = g.value ?? g.text_value ?? '—';
    const tone = g.value != null ? `g${Math.round(g.value)}` : 'qual';
    const marks = [
      g.kind === 'класна работа' ? 'work' : '',
      /друг клас|друго училище/.test(g.kind || '') ? 'foreign' : '',
      /(срочна|годишна)/.test(g.kind || '') ? 'term' : '',
    ].filter(Boolean).join(' ');
    return `<span class="wk-grade ${tone} ${marks}"
      title="${esc(g.kind)} · ${fmtDate(g.date)}${g.note ? ' · ' + esc(g.note) : ''}">${esc(value)}</span>`;
  };

  const sections = {
    grades: () => {
      const numeric = grades.filter((g) => g.value != null);
      const avg = (sid) => {
        const a = numeric.filter((g) => g.student_id === sid);
        return a.length ? (a.reduce((s, g) => s + g.value, 0) / a.length).toFixed(2) : '—';
      };
      return card({
        title: `Оценки – ${esc(subject ? subject.name : 'изберете предмет')}`,
        subtitle: 'Срочната оценка в скоби е прогнозна, докато не бъде потвърдена.',
        actions: canGrade ? btn('Нова оценка', { iconName: 'plus', tone: 'primary', attrs: 'data-action="grade-new"' }) : '',
        body: `${note('Учител, който не е класен ръководител, може да изтрива въведени от него оценки в рамките на <b>60 мин.</b> След това – само класният ръководител или администратор.', 'warn')}
          ${dataTable({
            columns: [
              { key: 'n', label: '№', width: '38px', cls: 'num', render: (_, i) => i + 1 },
              { key: 'name', label: 'Ученик', render: (s) => `<a href="#/student/${s.id}">${esc(s.first_name)} ${esc(s.last_name)}</a>` },
              { key: 'lon', label: 'ЛОН', render: (s) => `<span class="wk-muted small">${esc(s.lon || '—')}</span>` },
              {
                key: 'grades', label: 'Оценки', render: (s) => `${grades.filter((g) => g.student_id === s.id).map(gradeChip).join('')}
                  ${canGrade ? `<span class="wk-grade add" data-action="grade-add" data-id="${s.id}" title="Добави оценка">+</span>` : ''}`,
              },
              { key: 'avg', label: 'Срочна', cls: 'num', render: (s) => `<b>(${avg(s.id)})</b>` },
              {
                key: 'abs', label: 'Отсъствия', render: (s) => {
                  const n = absences.filter((a) => a.student_id === s.id && a.kind === 'неизвинено').length;
                  return n ? badge(`${n} неизв.`, 'bad') : '<span class="wk-muted">—</span>';
                },
              },
            ],
            rows: full.students,
            empty: 'Няма ученици в паралелката.',
          })}`,
      });
    },

    absences: () => card({
      title: 'Отсъствия',
      subtitle: 'Видът се избира при въвеждане: извинено, неизвинено или закъснение.',
      actions: canAbsence ? `${btn('Ново отсъствие', { iconName: 'plus', tone: 'primary', attrs: 'data-action="abs-new"' })}` : '',
      body: `${note('Само <b>неуваженото отсъствие</b> може да бъде уважено. Електронните медицински бележки от НЗИС уважават отсъствието автоматично.')}
        ${dataTable({
          columns: [
            { key: 'date', label: 'Дата', render: (a) => fmtDate(a.date) },
            { key: 'student', label: 'Ученик', render: (a) => esc(studentName(a.student_id)) },
            { key: 'kind', label: 'Вид', render: (a) => badge(a.kind, a.kind === 'неизвинено' ? 'bad' : a.kind === 'закъснение' ? 'warn' : 'good') },
            { key: 'reason', label: 'Причина' },
            { key: 'document_no', label: 'Документ №' },
            {
              key: 'act', label: '', render: (a) => canAbsence
                ? `${a.kind === 'неизвинено' ? btn('Уважи', { tone: 'sm', attrs: `data-action="abs-excuse" data-id="${a.id}"` }) : ''}
                   ${btn('✕', { tone: 'danger sm', attrs: `data-action="abs-del" data-id="${a.id}"` })}`
                : '',
            },
          ],
          rows: absences,
          empty: 'Няма въведени отсъствия.',
        })}`,
    }),

    topics: () => card({
      title: 'Теми',
      subtitle: 'Взетата тема се отбелязва с „Взет“; текстовете могат да се избират от тематичното разпределение.',
      actions: canLesson ? `${btn('Нова тема', { iconName: 'plus', tone: 'primary', attrs: 'data-action="topic-new"' })}` : '',
      body: `${note('Темата се записва към учебното занятие. Празните теми се откриват със справката „Невписани теми“.', 'warn')}
        ${dataTable({
          columns: [
            { key: 'date', label: 'Дата', render: (l) => fmtDate(l.date) },
            { key: 'period_no', label: 'Час', cls: 'num' },
            { key: 'taken', label: 'Взет', cls: 'center', render: (l) => check(!!(l.topic && l.topic.trim()), 'Взет') },
            { key: 'topic', label: 'Тема (занятие)', render: (l) => l.topic ? esc(l.topic) : badge('без тема', 'warn') },
            { key: 'homework', label: 'Домашна работа', render: (l) => `<span class="wk-muted small">${esc(l.homework || '—')}</span>` },
            { key: 'kind', label: 'Вид', render: (l) => badge(l.kind, l.kind === 'редовен' ? 'mute' : 'warn') },
            { key: 'act', label: '', render: (l) => canLesson ? btn('Отбележи взет', { tone: 'sm', attrs: `data-action="topic-take" data-id="${l.id}"` }) : '' },
          ],
          rows: full.lessons,
          empty: 'Няма учебни занятия. Добавете занятие от „Ново учебно занятие“.',
        })}`,
    }),

    reviews: () => card({
      title: 'Отзиви',
      subtitle: 'Забележки и похвали по ученик, предмет и дата.',
      actions: writable('remarks') ? `${btn('Добави Забележка', { iconName: 'plus', attrs: 'data-action="remark" data-kind="забележка"' })}
        ${btn('Добави Похвала', { iconName: 'plus', tone: 'primary', attrs: 'data-action="remark" data-kind="похвала"' })}` : '',
      body: dataTable({
        columns: [
          { key: 'date', label: 'Дата', render: (r) => fmtDate(r.date) },
          { key: 'student', label: 'Ученик', render: (r) => esc(r.student_name || studentName(r.student_id)) },
          { key: 'kind', label: 'Вид', render: (r) => badge(r.kind, r.kind === 'похвала' ? 'good' : 'warn') },
          { key: 'text', label: 'Текст' },
          { key: 'author', label: 'Автор' },
        ],
        rows: full.remarks,
        empty: 'Няма отзиви.',
      }),
    }),

    schedule: () => card({
      title: 'Разписание',
      subtitle: 'Седмично разписание на паралелката.',
      body: dataTable({
        columns: [
          { key: 'day', label: 'Ден', render: (s) => ['', 'Понеделник', 'Вторник', 'Сряда', 'Четвъртък', 'Петък'][s.day_of_week] || '—' },
          { key: 'period_no', label: 'Час', cls: 'num' },
          { key: 'subject', label: 'Предмет', render: (s) => esc(s.subject_name || '—') },
          { key: 'teacher', label: 'Учител', render: (s) => esc(s.teacher_name || '—') },
          { key: 'room', label: 'Стая' },
          { key: 'kind', label: 'Вид', render: (s) => badge(s.kind, 'mute') },
        ],
        rows: full.schedule,
        empty: 'Няма разписание за паралелката.',
      }),
    }),

    hours: () => card({
      title: `Хорариум – ${esc(cls.name)}`,
      subtitle: `Седмичните часове се изчисляват от разписанието; годишният хорариум е по ${hours.weeks} учебни седмици.`,
      body: `${note('Хорариумът е най-дясната колона в обобщението на учителите – данните се попълват автоматично от седмичното разписание.')}
        ${dataTable({
          columns: [
            { key: 'teacher', label: 'Учител', render: (h) => esc(h.teacher_name || '—') },
            { key: 'subject', label: 'Учебен предмет', render: (h) => esc(h.subject_name || '—') },
            { key: 'weekly', label: 'Седмично (ч.)', cls: 'num', render: (h) => h.weekly_hours },
            { key: 'annual', label: 'Годишно (ч.)', cls: 'num', render: (h) => h.annual_hours },
            { key: 'classes', label: 'Паралелки', cls: 'num' },
          ],
          rows: hours.rows,
          empty: 'Няма разпределени часове в разписанието.',
        })}`,
    }),

    meetings: () => card({
      title: 'Срещи с родители',
      body: dataTable({
        columns: [
          { key: 'date', label: 'Дата', render: (c) => fmtDate(c.date) },
          { key: 'student', label: 'Ученик', render: (c) => esc(c.student_name) },
          { key: 'topic', label: 'Тема' },
          { key: 'notes', label: 'Бележки' },
        ],
        rows: full.consultations.filter((c) => c.kind === 'работа с родители'),
        empty: 'Няма регистрирани срещи с родители.',
      }),
    }),

    individual: () => card({
      title: 'Индивидуална работа',
      body: dataTable({
        columns: [
          { key: 'date', label: 'Дата', render: (c) => fmtDate(c.date) },
          { key: 'student', label: 'Ученик', render: (c) => esc(c.student_name) },
          { key: 'topic', label: 'Тема' },
          { key: 'notes', label: 'Бележки' },
        ],
        rows: full.consultations.filter((c) => c.kind !== 'работа с родители'),
        empty: 'Няма индивидуална работа.',
      }),
    }),

    controls: () => card({
      title: 'Контролни',
      subtitle: 'Контролни, класни работи, изпитвания и самостоятелни работи.',
      actions: writable('assessments') ? btn('Ново контролно', { iconName: 'plus', tone: 'primary', attrs: 'data-action="assessment-new"' }) : '',
      body: dataTable({
        columns: [
          { key: 'date', label: 'Дата', render: (a) => fmtDate(a.date) },
          { key: 'title', label: 'Заглавие' },
          { key: 'kind', label: 'Вид', render: (a) => badge(a.kind, 'mute') },
          { key: 'subject', label: 'Предмет' },
          { key: 'note', label: 'Бележка' },
        ],
        rows: full.assessments,
        empty: 'Няма контролни работи.',
      }),
    }),

    sanctions: () => card({
      title: 'Санкции',
      body: `${note('Санкциите се налагат по реда на Наредба № 10 и се документират в съответните регистри, не като оценка в дневника.')}
        ${dataTable({
          columns: [
            { key: 'date', label: 'Дата', render: (r) => fmtDate(r.date) },
            { key: 'student', label: 'Ученик', render: (r) => esc(r.student_name || studentName(r.student_id)) },
            { key: 'text', label: 'Описание' },
          ],
          rows: full.remarks.filter((r) => r.kind === 'забележка'),
          empty: 'Няма санкции.',
        })}`,
    }),

    plan: () => card({
      title: 'Тематично разпределение',
      subtitle: cls.plan_id ? 'Тематичното разпределение на паралелката.' : 'Паралелката няма зададен учебен план.',
      body: dataTable({
        columns: [
          { key: 'subject', label: 'Предмет', render: (i) => esc(i.subject_name) },
          { key: 'section', label: 'Раздел' },
          { key: 'weekly_hours', label: 'Седмични часове', cls: 'num' },
          { key: 'annual_hours', label: 'Годишни часове', cls: 'num' },
          { key: 'weeks', label: 'Седмици', cls: 'num' },
        ],
        rows: full.curriculum,
        empty: 'Няма теми в разпределението.',
      }),
    }),

    support: () => card({
      title: 'Подкрепа',
      body: dataTable({
        columns: [
          { key: 'student', label: 'Ученик', render: (s) => esc(s.student_name) },
          { key: 'kind', label: 'Вид', render: (s) => badge(s.kind, 'mute') },
          { key: 'start', label: 'От', render: (s) => fmtDate(s.start_date) },
          { key: 'end', label: 'До', render: (s) => fmtDate(s.end_date) },
          { key: 'status', label: 'Статус', render: (s) => badge(s.status, s.status === 'активен' ? 'good' : 'mute') },
        ],
        rows: full.support,
        empty: 'Няма планове за подкрепа.',
      }),
    }),

    results: () => card({
      title: 'Резултати',
      subtitle: 'Поправителни сесии, НВО и ДЗИ. Въвеждането е само от класен ръководител или администратор.',
      body: dataTable({
        columns: [
          { key: 'date', label: 'Дата', render: (r) => fmtDate(r.date) },
          { key: 'student', label: 'Ученик', render: (r) => esc(r.student_name) },
          { key: 'kind', label: 'Вид', render: (r) => badge(r.kind, 'mute') },
          { key: 'subject', label: 'Предмет' },
          { key: 'points', label: 'Точки', cls: 'num' },
          { key: 'grade', label: 'Оценка', cls: 'num' },
          { key: 'protocol', label: 'Протокол №' },
        ],
        rows: full.results,
        empty: 'Няма резултати.',
      }),
    }),

    corrections: () => card({
      title: 'Поправки',
      subtitle: 'История на промените в оценките, отсъствията и занятията.',
      body: dataTable({
        columns: [
          { key: 'at', label: 'Време' },
          { key: 'username', label: 'Потребител' },
          { key: 'action', label: 'Действие', render: (r) => badge(r.action, 'mute') },
          { key: 'entity', label: 'Обект' },
          { key: 'entity_id', label: '№' },
          { key: 'details', label: 'Подробности', render: (r) => `<span class="wk-muted small">${esc(r.details || '')}</span>` },
        ],
        rows: full.corrections,
        empty: 'Няма поправки.',
      }),
    }),
  };

  view.innerHTML = `${head}${stats}
    ${tabs(TABS.map((t) => ({ ...t, count: {
      grades: grades.length, absences: absences.length, topics: full.lessons.filter((l) => !l.topic).length || undefined,
      reviews: full.remarks.length, controls: full.assessments.length,
    }[t.key] })), activeTab)}
    <div id="wk-body"></div>`;

  const body = $('#wk-body', view);
  body.innerHTML = sections[activeTab]();
  wireTabs(view, (key) => {
    activeTab = key;
    rememberedTab = key;
    body.innerHTML = sections[key]();
  });

  $('#wk-class', view).addEventListener('change', (e) => { location.hash = `#/journal?class=${e.target.value}`; });
  $('#wk-subject', view).addEventListener('change', (e) => { location.hash = `#/journal?class=${classId}&subject=${e.target.value}`; });
  $('#wk-term', view).addEventListener('change', (e) => {
    location.hash = `#/journal?class=${classId}&subject=${subjectId}${e.target.value ? `&term=${e.target.value}` : ''}`;
  });

  // ------------------------------------------------------------- действия
  body.addEventListener('click', async (e) => {
    const el = e.target.closest('[data-action]');
    if (!el) return;
    const act = el.dataset.action;
    const id = Number(el.dataset.id);

    if (act === 'grade-new' || act === 'grade-add') {
      const only = act === 'grade-add' ? full.students.filter((s) => s.id === id) : full.students;
      gradeModal(only);
    } else if (act === 'grade-del') {
      const g = grades.find((x) => x.id === id);
      if (!g) return;
      const ok = await confirmDialog('Изтриване на оценка', `Оценка ${g.value ?? g.text_value} от ${fmtDate(g.date)}. Действието се записва в регистъра.`, 'Изтрий');
      if (!ok) return;
      try { await api(`/grades/${id}`, { method: 'DELETE' }); toast('Оценката е изтрита.', 'ok'); renderJournal(view, state); }
      catch (err) { toast(err.message, 'error'); }
    } else if (act === 'abs-new') {
      absenceModal();
    } else if (act === 'abs-excuse') {
      try { await api(`/absences/${id}`, { method: 'PUT', body: { kind: 'извинено' } }); toast('Отсъствието е уважено.', 'ok'); renderJournal(view, state); }
      catch (err) { toast(err.message, 'error'); }
    } else if (act === 'abs-del') {
      const ok = await confirmDialog('Изтриване на отсъствие', 'Сигурни ли сте?', 'Изтрий');
      if (!ok) return;
      try { await api(`/absences/${id}`, { method: 'DELETE' }); toast('Отсъствието е изтрито.', 'ok'); renderJournal(view, state); }
      catch (err) { toast(err.message, 'error'); }
    } else if (act === 'topic-new' || act === 'topic-take') {
      const lesson = act === 'topic-take' ? full.lessons.find((l) => l.id === id) : null;
      topicModal(lesson);
    } else if (act === 'remark') {
      remarkModal(el.dataset.kind);
    } else if (act === 'assessment-new') {
      assessmentModal();
    }
  });

  function gradeModal(students) {
    modal({
      title: 'Нова оценка',
      wide: true,
      body: `<div class="wk-note warn">Изберете един или няколко ученици, дата, вид на оценката и оценка от цветните бутони.</div>
        <div class="wk-grid">
          <div>
            <label class="field"><span>Ученици</span>
              <div class="wk-student-list">${students.map((s) => `<label class="wk-student-row">
                <input type="checkbox" name="students" value="${s.id}" checked> ${esc(s.first_name)} ${esc(s.last_name)}</label>`).join('')}</div></label>
          </div>
          <div class="form-grid">
            <label class="field"><span>Дата</span><input type="date" name="date" value="${today()}"></label>
            <label class="field"><span>Вид на оценката</span><select name="kind">
              <option>текуща</option><option>класна работа</option><option>проект</option>
              <option>срочна</option><option>срочна от друг клас</option><option>срочна от друго училище</option>
              <option>годишна</option><option>качествена</option><option>без оценка</option></select></label>
            <label class="field span-2"><span>Занятие</span><select name="lesson_id"><option value="">— без занятие —</option>
              ${full.lessons.map((l) => `<option value="${l.id}">${fmtDate(l.date)} · ${esc((l.topic || l.subject_name || 'занятие').slice(0, 48))}</option>`).join('')}</select></label>
            <label class="field span-2"><span>Оценка</span><div class="wk-grade-picker">
              ${[6, 5, 4, 3, 2].map((v) => `<label class="wk-grade g${v}"><input type="radio" name="grade" value="${v}">${v}</label>`).join('')}
              </div></label>
            <label class="field span-2"><span>Качествена оценка / коментар</span><input name="note" placeholder="по избор"></label>
          </div>
        </div>`,
      submitText: 'Запази',
      onSubmit: async (v, box) => {
        const selected = Array.from(box.querySelectorAll('input[name=students]:checked')).map((i) => Number(i.value));
        if (!selected.length) { toast('Изберете поне един ученик.', 'error'); return false; }
        const checked = box.querySelector('input[name=grade]:checked');
        const kind = v.kind || 'текуща';
        if (kind !== 'качествена' && kind !== 'без оценка' && !checked) { toast('Изберете оценка.', 'error'); return false; }
        for (const sid of selected) {
          await api('/journal/grade', {
            method: 'POST',
            body: {
              student_id: sid, subject_id: subjectId, class_id: classId,
              value: kind === 'качествена' || kind === 'без оценка' ? null : Number(checked.value),
              text_value: kind === 'качествена' ? (v.note || '') : null,
              kind, date: v.date, note: kind === 'качествена' ? null : (v.note || null),
              lesson_id: v.lesson_id ? Number(v.lesson_id) : null,
            },
          });
        }
        toast(`Оценката е въведена за ${selected.length} ученика.`, 'ok');
        renderJournal(view, state);
      },
    });
  }

  function absenceModal() {
    modal({
      title: 'Ново отсъствие',
      body: `<div class="form-grid">
        <label class="field span-2"><span>Ученици (номера или имена)</span>
          <select name="student_id">${full.students.map((s) => `<option value="${s.id}">${esc(s.first_name)} ${esc(s.last_name)}</option>`).join('')}</select></label>
        <label class="field"><span>Дата</span><input type="date" name="date" value="${today()}"></label>
        <label class="field"><span>Вид</span><select name="kind">
          <option>неизвинено</option><option>извинено</option><option>закъснение</option></select></label>
        <label class="field span-2"><span>Причина</span><input name="reason"></label>
        <label class="field span-2"><span>Документ №</span><input name="document_no"></label>
      </div>`,
      submitText: 'Запази',
      onSubmit: async (v) => {
        await api('/journal/absence', {
          method: 'POST',
          body: { student_id: Number(v.student_id), subject_id: subjectId, class_id: classId, date: v.date, kind: v.kind, reason: v.reason || null },
        });
        toast('Отсъствието е въведено.', 'ok');
        renderJournal(view, state);
      },
    });
  }

  function topicModal(lesson) {
    modal({
      title: lesson ? 'Редакция на тема' : 'Нова тема',
      body: `<div class="form-grid">
        ${lesson ? '' : `<label class="field"><span>Дата</span><input type="date" name="date" value="${today()}"></label>
          <label class="field"><span>Час №</span><input type="number" name="period_no" value="1"></label>`}
        <label class="field span-2"><span>Взета тема</span><input name="topic" value="${esc(lesson ? lesson.topic || '' : '')}" placeholder="Тема от тематичното разпределение или нова тема"></label>
        <label class="field span-2"><span>Домашна работа</span><textarea name="homework">${esc(lesson ? lesson.homework || '' : '')}</textarea></label>
        ${full.curriculum.length ? `<label class="field span-2"><span>От тематично разпределение</span><select name="from_plan"><option value="">— изберете тема —</option>
          ${full.curriculum.map((i) => `<option value="${esc(i.subject_name)} · ${esc(i.section)}">${esc(i.subject_name)} · ${esc(i.section)}</option>`).join('')}</select></label>` : ''}
      </div>`,
      submitText: 'Запази',
      onSubmit: async (v, box) => {
        let topic = v.topic || '';
        const fromPlan = box.querySelector('[name=from_plan]');
        if (fromPlan && fromPlan.value) topic = fromPlan.value;
        if (!topic.trim()) { toast('Въведете тема.', 'error'); return false; }
        if (lesson) await api(`/lessons/${lesson.id}`, { method: 'PUT', body: { topic, homework: v.homework || null } });
        else await api('/lessons', {
          method: 'POST',
          body: { date: v.date, period_no: Number(v.period_no), topic, homework: v.homework || null, class_id: classId, subject_id: subjectId, kind: 'редовен' },
        });
        toast('Темата е запазена.', 'ok');
        renderJournal(view, state);
      },
    });
  }

  function remarkModal(kind) {
    modal({
      title: kind === 'похвала' ? 'Добави Похвала' : 'Добави Забележка',
      body: `<div class="form-grid">
        <label class="field span-2"><span>Ученик</span><select name="student_id">
          ${full.students.map((s) => `<option value="${s.id}">${esc(s.first_name)} ${esc(s.last_name)}</option>`).join('')}</select></label>
        <label class="field"><span>Дата</span><input type="date" name="date" value="${today()}"></label>
        <label class="field"><span>Предмет</span><select name="subject_id">${full.subjects.map((s) => `<option value="${s.id}" ${s.id === subjectId ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select></label>
        <label class="field span-2"><span>Текст</span><textarea name="text"></textarea></label>
      </div>`,
      submitText: 'Запази',
      onSubmit: async (v) => {
        await api('/remarks', { method: 'POST', body: { ...v, student_id: Number(v.student_id), subject_id: Number(v.subject_id), kind: v.kind || kind } });
        toast('Отзивът е запазен.', 'ok');
        renderJournal(view, state);
      },
    });
  }

  function assessmentModal() {
    modal({
      title: 'Ново контролно',
      body: `<div class="form-grid">
        <label class="field span-2"><span>Заглавие</span><input name="title"></label>
        <label class="field"><span>Дата</span><input type="date" name="date" value="${today()}"></label>
        <label class="field"><span>Вид</span><select name="kind"><option>контролна</option><option>класна</option><option>самостоятелна</option><option>изпитване</option></select></label>
        <label class="field span-2"><span>Бележка</span><input name="note"></label>
      </div>`,
      submitText: 'Запази',
      onSubmit: async (v) => {
        await api('/assessments', { method: 'POST', body: { ...v, class_id: classId, subject_id: subjectId } });
        toast('Контролното е запазено.', 'ok');
        renderJournal(view, state);
      },
    });
  }
}
