import { api, esc, icon, toast, fmtDate, fmtValue, $ } from '../core.js';

// =============================================================== СПРАВКИ
export async function renderReports(view, state) {
  const params = new URLSearchParams((location.hash.split('?')[1] || ''));
  const list = await api('/reports');
  const key = params.get('report') || list[0].key;
  const meta = list.find((r) => r.key === key) || list[0];

  const extraParam = key === 'absent_today' ? `&date=${params.get('date') || new Date().toISOString().slice(0, 10)}`
    : key === 'monthly_absences_topics' ? `&month=${params.get('month') || new Date().toISOString().slice(0, 7)}`
    : '';

  const data = await api(`/reports/${key}?_=1${extraParam}`);
  const cols = data.rows.length ? Object.keys(data.rows[0]) : [];

  view.innerHTML = `
    <div class="page-head">
      <div>
        <h1>Справки и статистика</h1>
        <div class="sub">${list.length} справки · филтриране, експорт и печат</div>
      </div>
      <div class="actions">
        ${key === 'absent_today' ? `<input type="date" id="rp-date" value="${params.get('date') || new Date().toISOString().slice(0, 10)}" style="width:auto">` : ''}
        ${key === 'monthly_absences_topics' ? `<input type="month" id="rp-month" value="${params.get('month') || new Date().toISOString().slice(0, 7)}" style="width:auto">` : ''}
        <button class="btn" id="rp-export">${icon('download')} CSV</button>
        <button class="btn" onclick="window.print()">${icon('print')} Печат</button>
      </div>
    </div>

    <div class="split">
      <div class="card">
        <div class="card-head">
          <div><h3>${esc(data.title)}</h3><div class="small muted">${esc(data.description)}</div></div>
        </div>
        <div class="table-wrap">
          <table class="data">
            <thead><tr>${cols.map((c) => `<th>${esc(c)}</th>`).join('')}</tr></thead>
            <tbody>
              ${data.rows.length
                ? data.rows.map((r) => `<tr>${cols.map((c) => `<td>${r[c] === null || r[c] === '' ? '<span class="muted">—</span>' : esc(r[c])}</td>`).join('')}</tr>`).join('')
                : `<tr><td colspan="${cols.length || 1}" class="empty">Няма данни за тази справка.</td></tr>`}
            </tbody>
          </table>
        </div>
        <div class="pager" style="justify-content:flex-start"><span class="muted small">${data.rows.length} реда</span></div>
      </div>

      <div class="card">
        <div class="card-head"><h3>Всички справки</h3></div>
        <div class="card-body" style="padding:8px">
          ${list.map((r) => `<a href="#/reports?report=${r.key}" style="display:block;padding:9px 10px;border-radius:7px;color:${r.key === key ? '#1f5f9e' : '#1b2a3b'};background:${r.key === key ? '#e8f0f9' : 'transparent'};text-decoration:none">
            <div style="font-weight:${r.key === key ? 650 : 500};font-size:13px">${esc(r.title)}</div>
            <div class="small muted">${esc(r.description)}</div>
          </a>`).join('')}
        </div>
      </div>
    </div>`;

  $('#rp-export', view)?.addEventListener('click', () => {
    const p = new URLSearchParams();
    if (key === 'absent_today') p.set('date', $('#rp-date').value);
    if (key === 'monthly_absences_topics') p.set('month', $('#rp-month').value);
    p.set('export', 'csv');
    window.location.href = `/api/reports/${key}?${p.toString()}`;
  });
  $('#rp-date', view)?.addEventListener('change', (e) => { location.hash = `#/reports?report=${key}&date=${e.target.value}`; });
  $('#rp-month', view)?.addEventListener('change', (e) => { location.hash = `#/reports?report=${key}&month=${e.target.value}`; });
}

// =============================================================== СПИСЪК-ОБРАЗЕЦ № 1
export async function renderObrazec1(view, state) {
  const params = new URLSearchParams((location.hash.split('?')[1] || ''));
  const yearId = params.get('year');
  const d = await api(`/obrazec1${yearId ? `?year_id=${yearId}` : ''}`);
  const rec = d.record;
  const canWrite = state.user.can_write.includes('obrazec1');
  const isDirector = state.user.role === 'director';
  const v = d.validation;

  let prev = null;
  const prevYear = d.years.find((y) => y.id !== rec.year_id && y.name < d.data.year.name);
  if (prevYear) {
    try { prev = await api(`/obrazec1?year_id=${prevYear.id}`); } catch { prev = null; }
  }

  const sectionCard = (title, rows) => `
    <div class="card" style="margin-bottom:14px">
      <div class="card-head"><h3>${esc(title)}</h3></div>
      <div class="card-body"><div class="kv">${rows.map(([k, val]) => `<div>${esc(k)}</div><div>${val}</div>`).join('')}</div></div>
    </div>`;

  const delta = (cur, old) => {
    if (old === undefined || old === null) return '';
    const diff = Number(cur) - Number(old);
    if (!diff) return ' <span class="muted small">(=)</span>';
    return ` <span class="small" style="color:${diff > 0 ? '#1f7a4d' : '#b3261e'}">(${diff > 0 ? '+' : ''}${diff})</span>`;
  };

  view.innerHTML = `
    <div class="page-head">
      <div>
        <h1>Списък-образец № 1</h1>
        <div class="sub">${esc(d.data.year.name)} · версия ${rec.version} · ${rec.updated_at ? 'обновен ' + esc(rec.updated_at) : 'не е обновяван'}</div>
      </div>
      <div class="actions">
        <select id="year-sel" style="width:auto">
          ${d.years.map((y) => `<option value="${y.id}" ${y.id === rec.year_id ? 'selected' : ''}>${esc(y.name)}</option>`).join('')}
        </select>
        <button class="btn" onclick="window.print()">${icon('print')} Печат</button>
      </div>
    </div>

    <div class="card" style="margin-bottom:16px">
      <div class="card-body" style="display:flex;gap:18px;align-items:center;flex-wrap:wrap">
        <div>
          <div class="small muted">Статус</div>
          <div style="margin-top:4px">${fmtValue(rec.status, { key: 'status' })}</div>
        </div>
        <div>
          <div class="small muted">Подаден</div>
          <div>${rec.submitted_at ? esc(rec.submitted_at) : '—'}</div>
        </div>
        <div>
          <div class="small muted">Утвърден</div>
          <div>${rec.approved_at ? esc(rec.approved_at) + (rec.approved_by ? ' · ' + esc(rec.approved_by) : '') : '—'}</div>
        </div>
        <div>
          <div class="small muted">Проверки</div>
          <div>${v.errors ? `<span class="badge bad">${v.errors} грешки</span>` : '<span class="badge ok">без грешки</span>'}
               ${v.warnings ? `<span class="badge warn">${v.warnings} предупреждения</span>` : ''}</div>
        </div>
        <div style="margin-left:auto;display:flex;gap:8px;flex-wrap:wrap">
          ${canWrite ? `<button class="btn" id="act-validate">${icon('check')} Провери</button>` : ''}
          ${canWrite ? `<button class="btn btn-primary" id="act-submit">Подай</button>` : ''}
          ${isDirector && rec.status === 'подаден' ? `<button class="btn btn-primary" id="act-approve">Утвърди</button>` : ''}
          ${canWrite && rec.status !== 'чернова' ? `<button class="btn" id="act-reopen">Върни в чернова</button>` : ''}
        </div>
      </div>
    </div>

    <div class="split">
      <div>
        ${sectionCard('А. Институция', [
          ['Наименование', esc(d.data.sectionA.name || '—')],
          ['Вид', esc(d.data.sectionA.kind || '—')],
          ['Населено място', esc(d.data.sectionA.city || '—')],
          ['Адрес', esc(d.data.sectionA.address || '—')],
          ['Директор', esc(d.data.sectionA.director || '—')],
          ['Институционален код', d.data.sectionA.code ? esc(d.data.sectionA.code) : '<span class="badge warn">не е въведен</span>'],
        ])}

        ${sectionCard('Б. Паралелки и групи', [
          ['Паралелки', `${d.data.sectionB.classes}${prev ? delta(d.data.sectionB.classes, prev.data.sectionB.classes) : ''}`],
          ['Групи', d.data.sectionB.groups],
          ['Ученици', `${d.data.sectionB.students}${prev ? delta(d.data.sectionB.students, prev.data.sectionB.students) : ''}`],
          ['С учебен план', `${d.data.sectionB.withPlan} / ${d.data.sectionB.classes}`],
          ['С класен ръководител', `${d.data.sectionB.withClassTeacher} / ${d.data.sectionB.classes}`],
        ])}

        <div class="card" style="margin-bottom:14px">
          <div class="card-head"><h3>Б. Разпределение по паралелки</h3></div>
          <div class="table-wrap"><table class="data">
            <thead><tr><th>Паралелка</th><th>Вид</th><th>Форма</th><th>Профил</th><th class="num">Ученици</th><th>Класен ръководител</th><th>Учебен план</th></tr></thead>
            <tbody>${d.data.sectionB.items.map((c) => `<tr>
              <td><b>${esc(c.name)}</b></td><td>${esc(c.kind || '')}</td><td>${esc(c.form || '')}</td><td>${esc(c.profile || '—')}</td>
              <td class="num">${c.students}</td>
              <td class="small">${esc(c.class_teacher || '—')}</td>
              <td class="small">${esc(c.plan || '—')}</td>
            </tr>`).join('')}</tbody>
          </table></div>
        </div>

        ${sectionCard('В. Персонал', [
          ['Общ брой', `${d.data.sectionC.total}${prev ? delta(d.data.sectionC.total, prev.data.sectionC.total) : ''}`],
          ['Педагогически специалисти', d.data.sectionC.pedagogical],
          ['Непедагогически персонал', d.data.sectionC.nonPedagogical],
          ['С ПКС', d.data.sectionC.withPKS],
          ['Обща преподавателска заетост (часове/седм.)', d.data.sectionC.weeklyHours],
        ])}

        ${sectionCard('Г. Учебен план', [
          ['Учебни планове', d.data.sectionD.plans],
          ['Обща седмична натовареност по планове', d.data.sectionD.weeklyTotal],
          ['Предмети в учебните планове', d.data.sectionE.subjects],
        ])}

        ${sectionCard('Д. Номенклатури', [
          ['Учебни предмети', d.data.sectionE.subjects],
          ['Длъжности', d.data.sectionE.positions],
          ['Регистри', d.data.sectionE.registers],
          ['Форми на обучение в паралелките', d.data.sectionE.forms],
        ])}
      </div>

      <div>
        <div class="card" style="margin-bottom:16px">
          <div class="card-head"><h3>Валидация на данните</h3></div>
          <div class="card-body">
            <ul class="check-list">
              ${v.checks.map((c) => `<li>
                <span class="mark ${c.passed ? 'ok' : c.severity === 'грешка' ? 'bad' : 'warn'}">${c.passed ? '✓' : '!'}</span>
                <div><div>${esc(c.message)}</div><div class="sec">${esc(c.section)} · ${esc(c.severity)}</div></div>
              </li>`).join('')}
            </ul>
          </div>
        </div>

        <div class="card">
          <div class="card-head"><h3>История на промените</h3></div>
          <div class="card-body">
            <ul class="timeline">
              ${d.history.map((h) => `<li><div><b>${esc(h.action)}</b> · ${esc(h.username || '')}</div>
                <div class="t">${esc(h.at)}</div>
                ${h.details ? `<div class="small muted">${esc(h.details).slice(0, 120)}</div>` : ''}</li>`).join('') || '<li class="muted">Няма записи</li>'}
            </ul>
          </div>
        </div>
      </div>
    </div>`;

  $('#year-sel', view).addEventListener('change', (e) => { location.hash = `#/obrazec1?year=${e.target.value}`; });

  const act = async (action) => {
    try {
      await api(`/obrazec1/${rec.id}/action`, { method: 'POST', body: { action } });
      toast('Действието е изпълнено.', 'ok');
      renderObrazec1(view, state);
    } catch (e) {
      toast(e.message, 'error');
    }
  };
  $('#act-validate', view)?.addEventListener('click', () => act('validate'));
  $('#act-submit', view)?.addEventListener('click', () => act('submit'));
  $('#act-approve', view)?.addEventListener('click', () => act('approve'));
  $('#act-reopen', view)?.addEventListener('click', () => act('reopen'));
}

// =============================================================== ПОРТАЛ
export async function renderPortal(view, state) {
  const d = await api('/portal');
  if (!d.children.length) {
    view.innerHTML = `<div class="alert alert-info">Към профила няма свързани деца/ученици. Обърнете се към администрацията.</div>`;
    return;
  }

  const dayNames = ['', 'Понеделник', 'Вторник', 'Сряда', 'Четвъртък', 'Петък'];

  view.innerHTML = `
    <div class="page-head">
      <div>
        <h1>Портал за родители и ученици</h1>
        <div class="sub">Оценки, отсъствия, домашни работи, разписание и съобщения</div>
      </div>
      <div class="actions"><button class="btn" onclick="window.print()">${icon('print')} Печат</button></div>
    </div>

    ${d.children.map((c, idx) => {
      const st = c.student;
      const days = [1, 2, 3, 4, 5];
      const maxPeriod = Math.max(0, ...c.schedule.map((s) => s.period_no));
      return `
      <div class="portal-child">
        <div class="head">
          <div class="avatar" style="width:42px;height:42px;font-size:14px">${esc((st.first_name[0] || '') + (st.last_name[0] || ''))}</div>
          <div>
            <div class="nm">${esc(st.first_name)} ${esc(st.last_name)}</div>
            <div class="small muted">${esc(st.class_name || '')} · ${esc(st.form || '')} · статус: ${esc(st.status)}</div>
          </div>
          <div style="margin-left:auto" class="pill-row">
            <span class="pill">Среден успех: <b>${c.summary.avg || '—'}</b></span>
            <span class="pill">Извинени: <b>${c.summary.excused}</b></span>
            <span class="pill" style="${c.summary.unexcused ? 'color:#b3261e' : ''}">Неизвинени: <b>${c.summary.unexcused}</b></span>
          </div>
        </div>

        <div class="section-title" style="margin-top:0">Седмично разписание</div>
        <div class="table-wrap">
          <table class="schedule-table">
            <thead><tr><th style="width:52px">Час</th>${days.map((x) => `<th>${dayNames[x]}</th>`).join('')}</tr></thead>
            <tbody>
              ${Array.from({ length: Math.max(maxPeriod, 1) }, (_, i) => i + 1).map((p) => `<tr>
                <td class="muted">${p}</td>
                ${days.map((day) => {
                  const s = c.schedule.find((x) => x.day_of_week === day && x.period_no === p);
                  return `<td>${s ? `<div class="s">${esc(s.subject || '')}</div><div class="t">${esc(s.teacher || '')}${s.room ? ' · ' + esc(s.room) : ''}</div>` : ''}</td>`;
                }).join('')}
              </tr>`).join('')}
            </tbody>
          </table>
        </div>

        <div class="grid grid-2" style="gap:18px;margin-top:4px">
          <div>
            <div class="section-title">Оценки</div>
            <div class="table-wrap"><table class="data">
              <thead><tr><th>Дата</th><th>Предмет</th><th>Оценка</th><th>Вид</th></tr></thead>
              <tbody>${c.grades.slice(0, 12).map((g) => `<tr><td>${fmtDate(g.date)}</td><td>${esc(g.subject_name || '')}</td>
                <td><b>${g.value ?? esc(g.text_value || '—')}</b></td><td class="small muted">${esc(g.kind)}</td></tr>`).join('')
                || '<tr><td colspan="4" class="empty">Няма оценки</td></tr>'}</tbody>
            </table></div>

            <div class="section-title">Отсъствия</div>
            <div class="table-wrap"><table class="data">
              <thead><tr><th>Дата</th><th>Предмет</th><th>Вид</th></tr></thead>
              <tbody>${c.absences.slice(0, 8).map((a) => `<tr><td>${fmtDate(a.date)}</td><td>${esc(a.subject_name || '')}</td>
                <td>${fmtValue(a.kind, { key: 'kind' })}</td></tr>`).join('') || '<tr><td colspan="3" class="empty">Няма отсъствия</td></tr>'}</tbody>
            </table></div>
          </div>

          <div>
            <div class="section-title">Домашни работи</div>
            ${c.homework.slice(0, 6).map((h) => `<div style="padding:7px 0;border-bottom:1px solid var(--line-2)">
              <div class="small"><b>${esc(h.subject_name || '')}</b> · ${esc(h.text)}</div>
              <div class="small muted">${fmtDate(h.assigned_date)}${h.due_date ? ' · срок ' + fmtDate(h.due_date) : ''}</div></div>`).join('')
              || '<p class="small muted">Няма зададени домашни.</p>'}

            <div class="section-title">Отзиви и забележки</div>
            ${c.remarks.map((r) => `<div style="padding:7px 0;border-bottom:1px solid var(--line-2)">
              <div class="small">${fmtValue(r.kind, { key: 'kind' })} ${esc(r.text)}</div>
              <div class="small muted">${fmtDate(r.date)}</div></div>`).join('') || '<p class="small muted">Няма отзиви.</p>'}

            <div class="section-title">Съобщения</div>
            ${c.messages.map((m) => `<div style="padding:7px 0;border-bottom:1px solid var(--line-2)">
              <div class="small"><b>${esc(m.subject || 'Съобщение')}</b></div>
              <div class="small">${esc(m.body)}</div>
              <div class="small muted">${esc(m.sent_at)} · ${esc(m.from_name || '')}</div></div>`).join('')
              || '<p class="small muted">Няма съобщения.</p>'}
          </div>
        </div>
      </div>`;
    }).join('')}

    <div class="alert alert-info small">
      Порталът е с достъп <b>само за четене</b>. За корекция на данни се обърнете към класния ръководител или администрацията.
    </div>`;
}
