import { api, apiUrl, esc, icon, toast, fmtDate, fmtValue, $ } from '../core.js';

const canWrite = (state, key) => state.user.can_write.includes(key);

// =============================================================== DASHBOARD
export async function renderDashboard(view, state) {
  const d = await api('/dashboard');
  const s = d.stats;
  const inst = state.institution || {};

  const stat = (label, value, desc, cls = '') =>
    `<div class="card stat ${cls}"><div class="k">${esc(label)}</div><div class="v">${value}</div><div class="d">${esc(desc)}</div></div>`;

  const term = d.termProgress && d.termProgress.active;
  const termLine = term
    ? `${esc(term.name)} · ${fmtDate(term.start_date)} – ${fmtDate(term.end_date)}`
    : d.termProgress && d.termProgress.terms.length
      ? 'Междусрочие'
      : 'Няма зададени срокове';

  view.innerHTML = `
    <div class="page-head">
      <div>
        <h1>${esc(inst.name || 'Институция')}</h1>
        <div class="sub">${esc(inst.city || '')} · ${esc(inst.kind || 'образователна институция')} · Директор: ${esc(inst.director || '—')}</div>
      </div>
      <div class="actions">
        <span class="badge info" style="padding:6px 12px">${esc(d.year ? d.year.name : '—')}</span>
        <a class="btn" href="#/r/students">${icon('users')} Ученици</a>
        ${state.user.permissions.includes('obrazec1') ? `<a class="btn" href="#/obrazec1">${icon('clipboard')} Образец № 1</a>` : ''}
        ${state.user.role === 'sysadmin' ? `<a class="btn" href="${apiUrl('/admin/backup')}" title="Изтегля пълно копие на базата">${icon('download')} Резервно копие</a>
        <label class="btn" title="Възстановява база от .db копие">Възстанови<input type="file" id="restore-file" accept=".db" hidden></label>` : ''}
      </div>
    </div>

    <div class="grid grid-4" style="margin-bottom:16px">
      ${stat('Ученици', s.students, 'активен статус', 'accent')}
      ${stat('Паралелки', s.classes, 'текуща учебна година')}
      ${stat('Педагогически специалисти', s.teachers, `${s.nonTeaching} непедагогически`)}
      ${stat('Среден успех', s.avgGrade || '—', 'от всички текущи оценки')}
    </div>

    <div class="grid grid-4" style="margin-bottom:20px">
      ${stat('Отсъствия този месец', s.absencesMonth, 'всички видове')}
      ${stat('Неизвинени отсъствия', s.unexcused, 'за учебната година', s.unexcused > 20 ? 'warn' : '')}
      ${stat('Ученици със СОП', s.sop, 'с ресурсна подкрепа')}
      ${stat('Документи за годината', s.documents, 'регистрирани в системата')}
    </div>

    <div class="split">
      <div>
        <div class="card" style="margin-bottom:16px">
          <div class="card-head">
            <h3>Паралелки и успеваемост</h3>
            <div class="actions"><a class="btn btn-sm" href="#/r/classes">Всички паралелки</a></div>
          </div>
          <div class="table-wrap">
            <table class="data">
              <thead><tr><th>Паралелка</th><th class="num">Ученици</th><th class="num">Среден успех</th><th class="num">Неизвинени</th><th></th></tr></thead>
              <tbody>
                ${d.byClass.map((c) => `<tr>
                  <td><b>${esc(c.name)}</b></td>
                  <td class="num">${c.students}</td>
                  <td class="num">${c.avg_grade ?? '—'}</td>
                  <td class="num">${c.unexcused ? `<span class="badge ${c.unexcused > 5 ? 'bad' : 'warn'}">${c.unexcused}</span>` : '0'}</td>
                  <td class="right"><a class="btn btn-sm" href="#/journal?class=${c.id}">Дневник</a></td>
                </tr>`).join('') || '<tr><td colspan="5" class="empty">Няма паралелки</td></tr>'}
              </tbody>
            </table>
          </div>
        </div>

        <div class="card">
          <div class="card-head"><h3>Последни действия в системата</h3><div class="actions"><a class="btn btn-sm" href="#/r/audit_log">Регистър</a></div></div>
          <div class="card-body">
            <ul class="timeline">
              ${d.recent.map((r) => `<li><div>${esc(r.username || 'система')} · <b>${esc(actionLabel(r.action))}</b> · ${esc(r.entity)}${r.entity_id ? ' #' + esc(r.entity_id) : ''}</div><div class="t">${esc(r.at)}</div></li>`).join('') || '<li class="muted">Няма записи</li>'}
            </ul>
          </div>
        </div>
      </div>

      <div>
        <div class="card" style="margin-bottom:16px">
          <div class="card-head"><h3>Учебен период</h3></div>
          <div class="card-body">
            <div class="small muted">Текущ срок</div>
            <div style="font-weight:600;margin:4px 0 12px">${termLine}</div>
            ${d.termProgress ? d.termProgress.terms.map((t) => `<div class="small" style="display:flex;justify-content:space-between;padding:5px 0;border-bottom:1px solid var(--line-2)">
              <span>${esc(t.name)}</span><span class="muted">${fmtDate(t.start_date)} – ${fmtDate(t.end_date)}</span></div>`).join('') : ''}
          </div>
        </div>

        <div class="card" style="margin-bottom:16px">
          <div class="card-head"><h3>Списък-образец № 1</h3></div>
          <div class="card-body">
            <div style="display:flex;align-items:center;gap:10px;margin-bottom:10px">
              ${fmtValue(d.obrazec ? d.obrazec.status : 'чернова', { key: 'status' })}
              <span class="muted small">${d.obrazec && d.obrazec.submitted_at ? 'подаден ' + fmtDate(d.obrazec.submitted_at) : 'не е подаден'}</span>
            </div>
            <a class="btn btn-block" href="#/obrazec1">Отвори модула</a>
          </div>
        </div>

        <div class="card">
          <div class="card-head"><h3>Известия</h3></div>
          <div class="card-body">
            ${d.notices.map((n) => `<div style="margin-bottom:12px"><div style="font-weight:600;font-size:13px">${esc(n.title)}</div>
              <div class="small muted">${esc(n.body || '')}</div></div>`).join('') || '<p class="muted small">Няма известия.</p>'}
          </div>
        </div>
      </div>
    </div>`;

  $('#restore-file', view)?.addEventListener('change', async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    if (!confirm(`Възстановяване от „${file.name}“? Текущите данни ще бъдат заменени.`)) return;
    try {
      const base64 = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result).split(',')[1] || '');
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });
      await api('/admin/restore', { method: 'POST', body: { base64 } });
      toast('Базата е възстановена. Презаредете страницата.', 'ok');
      setTimeout(() => location.reload(), 900);
    } catch (err) {
      toast(err.message, 'error');
    }
  });
}

function actionLabel(a) {
  return { create: 'създаване', update: 'редакция', delete: 'изтриване', login: 'вход', export: 'експорт', approve: 'утвърждаване', validate: 'проверка' }[a] || a;
}

// =============================================================== КОНТРОЛ НА ДИРЕКТОРА
export async function renderControl(view, state) {
  const d = await api('/control');
  if (d.empty) {
    view.innerHTML = `<div class="alert alert-info">Няма активна учебна година. Създайте нова от „Институция → Нова учебна година“.</div>`;
    return;
  }
  const v = d.obrazecValidation;
  const failed = v.checks.filter((c) => !c.passed);
  const noGrades = d.studentsNoGrades.length;

  const card = (label, value, desc, cls = '') =>
    `<div class="card stat ${cls}"><div class="k">${esc(label)}</div><div class="v">${value}</div><div class="d">${esc(desc)}</div></div>`;

  view.innerHTML = `
    <div class="page-head">
      <div>
        <h1>Контрол на директора</h1>
        <div class="sub">Административно състояние на институцията · ${esc(d.year.name)}</div>
      </div>
      <div class="actions">
        <a class="btn" href="#/obrazec1">${icon('clipboard')} Списък-образец № 1</a>
        <button class="btn" onclick="window.print()">${icon('print')} Печат</button>
      </div>
    </div>

    <div class="grid grid-4" style="margin-bottom:16px">
      ${card('Готовност на Образец № 1', v.errors ? `${v.errors} грешки` : 'готова', `${v.warnings} предупреждения`, v.errors ? 'bad' : 'accent')}
      ${card('Невписани теми', d.noTopics, 'учебни занятия без тема', d.noTopics ? 'warn' : '')}
      ${card('Необработени отсъствия', d.unprocessedAbsences, 'неизвинени без документ', d.unprocessedAbsences ? 'warn' : '')}
      ${card('Ученици без оценки', noGrades, 'в текущата година', noGrades ? 'bad' : '')}
    </div>

    <div class="split">
      <div>
        <div class="card" style="margin-bottom:16px">
          <div class="card-head"><h3>Проверка на данните за Списък-образец № 1</h3>
            <div class="actions"><a class="btn btn-sm" href="#/obrazec1">Към модула</a></div></div>
          <div class="card-body">
            <ul class="check-list">
              ${failed.length
                ? failed.map((c) => `<li><span class="mark ${c.severity === 'грешка' ? 'bad' : 'warn'}">!</span>
                    <div><div>${esc(c.message)}</div><div class="sec">${esc(c.section)} · ${esc(c.severity)}</div></div></li>`).join('')
                : '<li><span class="mark ok">✓</span><div>Всички проверки са успешни.</div></li>'}
            </ul>
          </div>
        </div>

        <div class="card" style="margin-bottom:16px">
          <div class="card-head"><h3>Активност на учителите (последни 30 дни)</h3></div>
          <div class="table-wrap">
            <table class="data">
              <thead><tr><th>Учител</th><th class="num">Проведени занятия</th><th class="num">Въведени оценки</th><th>Състояние</th></tr></thead>
              <tbody>${d.teacherActivity.map((t) => `<tr>
                <td>${esc(t.name)}</td>
                <td class="num">${t.lessons_30d}</td>
                <td class="num">${t.grades_30d}</td>
                <td>${t.scheduled === 0 ? '<span class="badge">без разписание</span>' : t.lessons_30d === 0 ? '<span class="badge bad">без активност</span>' : t.lessons_30d < 10 ? '<span class="badge warn">ниска</span>' : '<span class="badge ok">нормална</span>'}</td>
              </tr>`).join('')}</tbody>
            </table>
          </div>
        </div>

        <div class="card">
          <div class="card-head"><h3>Ученици без нито една оценка</h3></div>
          <div class="table-wrap">
            <table class="data">
              <thead><tr><th>Ученик</th><th>Паралелка</th><th></th></tr></thead>
              <tbody>${d.studentsNoGrades.map((s) => `<tr><td>${esc(s.name)}</td><td>${esc(s.class_name)}</td>
                <td class="right"><a class="btn btn-sm" href="#/student/${s.id}">Досие</a></td></tr>`).join('')
                || '<tr><td colspan="3" class="empty">Няма такива ученици.</td></tr>'}</tbody>
            </table>
          </div>
        </div>
      </div>

      <div>
        <div class="card" style="margin-bottom:16px">
          <div class="card-head"><h3>Нормативни срокове</h3></div>
          <div class="card-body">
            <ul class="timeline">${d.deadlines.map((x) => `<li><div>${esc(x.title)}</div><div class="t">${fmtDate(x.date)}</div></li>`).join('')}</ul>
          </div>
        </div>

        <div class="card" style="margin-bottom:16px">
          <div class="card-head"><h3>Непълни настройки</h3></div>
          <div class="card-body">
            ${d.classesNoSchedule.length
              ? `<div class="small" style="margin-bottom:8px">Паралелки без разписание:</div>
                 <div class="pill-row">${d.classesNoSchedule.map((c) => `<span class="pill">${esc(c.name)}</span>`).join('')}</div>`
              : '<p class="small muted">Всички паралелки имат въведено разписание.</p>'}
            <hr style="border:none;border-top:1px solid var(--line-2);margin:14px 0">
            <div class="small" style="margin-bottom:8px">Конфликти в разписанието (учител в два часа):</div>
            ${d.scheduleConflicts.length
              ? `<div class="small" style="color:#b3261e">${d.scheduleConflicts.length} конфликта</div>`
              : '<div class="small muted">Няма открити конфликти.</div>'}
            <hr style="border:none;border-top:1px solid var(--line-2);margin:14px 0">
            <div class="small">Документи, регистрирани през ${new Date().getFullYear()} г.: <b>${d.docsThisYear}</b></div>
          </div>
        </div>

        <div class="card">
          <div class="card-head"><h3>Статистика по паралелки</h3></div>
          <div class="table-wrap"><table class="data">
            <thead><tr><th>Паралелка</th><th class="num">Ученици</th></tr></thead>
            <tbody>${d.byClass.map((c) => `<tr><td>${esc(c.name)}</td><td class="num">${c.students}</td></tr>`).join('')}</tbody>
          </table></div>
        </div>
      </div>
    </div>`;
}

// =============================================================== ИНСТИТУЦИЯ
export async function renderInstitution(view, state) {
  const d = await api('/institution');
  const inst = d.institution;
  const editable = canWrite(state, 'institution');

  const basicFields = [
    ['name', 'Наименование', 'text'],
    ['short_name', 'Абревиатура', 'text'],
    ['kind', 'Вид институция', 'text'],
    ['code_neispuo', 'Институционален код (НЕИСПУО)', 'text'],
    ['city', 'Населено място', 'text'],
    ['region', 'Област', 'text'],
    ['address', 'Адрес', 'text'],
    ['phone', 'Телефон', 'text'],
    ['email', 'Електронна поща', 'text'],
    ['website', 'Уеб сайт', 'text'],
    ['director', 'Директор', 'text'],
    ['founded_year', 'Година на основаване', 'number'],
  ];

  view.innerHTML = `
    <div class="page-head">
      <div>
        <h1>Институция и институционален профил</h1>
        <div class="sub">Основни данни, допълнителни данни, физическа среда, оборудване и банкова информация</div>
      </div>
      <div class="actions">
        ${editable ? `<button class="btn btn-primary" id="save-basic">${icon('check')} Запази основните данни</button>` : ''}
        <button class="btn" onclick="window.print()">${icon('print')} Печат</button>
      </div>
    </div>

    <div class="alert alert-info">
      Институционалният код се въвежда <b>само</b> с действителен код, получен от НЕИСПУО. Системата не генерира кодове
      и не изпраща данни към МОН без официална интеграция.
    </div>

    <div class="card" style="margin-bottom:16px">
      <div class="card-head"><h3>Основни данни</h3></div>
      <div class="card-body">
        <form class="form-grid" id="basic-form">
          ${basicFields.map(([k, label, type]) => `<label class="field"><span>${esc(label)}</span>
            <input type="${type}" name="${k}" value="${esc(inst[k] ?? '')}" ${editable ? '' : 'disabled'}></label>`).join('')}
        </form>
      </div>
    </div>

    <div id="sections">
      ${d.sections.map((sec) => `
        <div class="card" style="margin-bottom:14px">
          <div class="card-head">
            <h3>${esc(sec.title)}</h3>
            <div class="actions">${editable ? `<button class="btn btn-sm" data-save="${sec.key}">Запази</button>` : ''}</div>
          </div>
          <div class="card-body">
            <form class="form-grid" data-section="${sec.key}">
              ${sec.fields.map((f) => {
                const val = d.values[`${sec.key}.${f.key}`] ?? '';
                if (f.type === 'select') {
                  return `<label class="field"><span>${esc(f.label)}</span>
                    <select name="${f.key}" ${editable ? '' : 'disabled'}>
                      <option value="">—</option>
                      ${f.options.map((o) => `<option ${o === val ? 'selected' : ''}>${esc(o)}</option>`).join('')}
                    </select></label>`;
                }
                if (f.type === 'textarea') {
                  return `<label class="field span-2"><span>${esc(f.label)}</span>
                    <textarea name="${f.key}" ${editable ? '' : 'disabled'}>${esc(val)}</textarea></label>`;
                }
                return `<label class="field"><span>${esc(f.label)}</span>
                  <input type="${f.type === 'number' ? 'number' : 'text'}" name="${f.key}" value="${esc(val)}" ${editable ? '' : 'disabled'}></label>`;
              }).join('')}
            </form>
          </div>
        </div>`).join('')}
    </div>`;

  if (editable) {
    $('#save-basic').addEventListener('click', async () => {
      const form = $('#basic-form');
      const body = {};
      form.querySelectorAll('input[name]').forEach((i) => { body[i.name] = i.value; });
      try {
        await api('/institution', { method: 'PUT', body });
        toast('Основните данни са запазени.', 'ok');
      } catch (e) { toast(e.message, 'error'); }
    });

    view.querySelectorAll('[data-save]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const section = btn.dataset.save;
        const form = view.querySelector(`[data-section="${section}"]`);
        const values = {};
        form.querySelectorAll('input[name], select[name], textarea[name]').forEach((i) => { values[i.name] = i.value; });
        try {
          await api('/institution/profile', { method: 'PUT', body: { section, values } });
          toast('Данните са запазени.', 'ok');
        } catch (e) { toast(e.message, 'error'); }
      });
    });
  }
}

// =============================================================== НОВА УЧЕБНА ГОДИНА
export async function renderYear(view, state) {
  const years = await api('/academic_years');
  const editable = canWrite(state, 'year_rollover');

  const steps = [
    ['Създаване на нова учебна година', 'Задаване на наименование и граници на учебната година.'],
    ['Пренасяне на данните', 'Копиране на паралелките и структурата от предходната година.'],
    ['Създаване на паралелки и групи', 'Актуализация на класовете и разпределение на учениците.'],
    ['Актуализация на персонала', 'Преназначаване и актуализиране на натовареността.'],
    ['Учебни планове', 'Утвърждаване на училищните учебни планове за новата година.'],
    ['Разписания', 'Изготвяне на седмично разписание по паралелки.'],
    ['Годишни настройки', 'Срокове, смени, неучебни дни.'],
    ['Създаване на дневници', 'Дневници за паралелки и групи.'],
    ['Проверка на информацията', 'Валидация преди подаване на Списък-образец № 1.'],
    ['Подготовка и подаване на Образец № 1', 'Проверка, подаване и утвърждаване по установения ред.'],
    ['Архивиране на предходната година', 'Предходната година преминава в статус „архив“.'],
  ];

  view.innerHTML = `
    <div class="page-head">
      <div>
        <h1>Управление на учебната година</h1>
        <div class="sub">Процес за преминаване към нова учебна година</div>
      </div>
    </div>

    <div class="split">
      <div>
        ${editable ? `<div class="card" style="margin-bottom:16px">
          <div class="card-head"><h3>Създаване на нова учебна година</h3></div>
          <div class="card-body">
            <div class="form-grid">
              <label class="field"><span>Наименование</span><input id="y-name" placeholder="2027/2028"></label>
              <label class="field"><span>Копирай паралелките</span>
                <select id="y-copy"><option value="1">да (следващ клас)</option><option value="0">не</option></select></label>
              <label class="field"><span>Начало</span><input id="y-start" type="date" value="2027-09-15"></label>
              <label class="field"><span>Край</span><input id="y-end" type="date" value="2028-06-30"></label>
            </div>
            <div class="alert alert-info small">Текущата учебна година ще премине в статус „приключена“, а след създаването – в „архив“.
              Учениците не се преместват автоматично – разпределението се извършва в регистъра на учениците.</div>
            <button class="btn btn-primary" id="y-create">${icon('plus')} Създай учебна година</button>
          </div>
        </div>` : ''}

        <div class="card">
          <div class="card-head"><h3>Учебни години</h3></div>
          <div class="table-wrap">
            <table class="data">
              <thead><tr><th>Година</th><th>Начало</th><th>Край</th><th>Статус</th><th class="num">Паралелки</th><th class="num">Ученици</th></tr></thead>
              <tbody>${years.rows.map((y) => `<tr>
                <td><b>${esc(y.name)}</b>${y.is_current ? ' <span class="badge ok">текуща</span>' : ''}</td>
                <td>${fmtDate(y.start_date)}</td><td>${fmtDate(y.end_date)}</td>
                <td>${fmtValue(y.status, { key: 'status' })}</td>
                <td class="num">${y.classes_count}</td><td class="num">${y.students_count}</td>
              </tr>`).join('')}</tbody>
            </table>
          </div>
        </div>
      </div>

      <div class="card">
        <div class="card-head"><h3>Стъпки на процеса</h3></div>
        <div class="card-body">
          <ul class="timeline">
            ${steps.map(([t, d2], i) => `<li><div><b>${i + 1}. ${esc(t)}</b></div><div class="t">${esc(d2)}</div></li>`).join('')}
          </ul>
        </div>
      </div>
    </div>`;

  if (editable) {
    $('#y-create').addEventListener('click', async () => {
      const body = {
        name: $('#y-name').value.trim(),
        start_date: $('#y-start').value,
        end_date: $('#y-end').value,
        copy_classes: $('#y-copy').value === '1',
      };
      if (!body.name) return toast('Въведете наименование на учебната година.', 'error');
      try {
        await api('/year/rollover', { method: 'POST', body });
        toast('Новата учебна година е създадена. Презаредете страницата, за да видите актуалните данни.', 'ok');
        setTimeout(() => location.reload(), 1200);
      } catch (e) { toast(e.message, 'error'); }
    });
  }
}
