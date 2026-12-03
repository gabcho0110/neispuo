import { api, esc, icon, modal, toast, fmtDate, fmtValue, confirmDialog, $ } from '../core.js';

function hashParams() {
  return new URLSearchParams((location.hash.split('?')[1] || ''));
}

export async function renderJournal(view, state) {
  const params = hashParams();
  const classesRes = await api('/classes?limit=200');
  const classes = classesRes.rows;
  if (!classes.length) {
    view.innerHTML = `<div class="alert alert-info">Няма създадени паралелки. Създайте паралелка от регистъра.</div>`;
    return;
  }
  const classId = Number(params.get('class')) || classes[0].id;
  let subjectId = Number(params.get('subject')) || 0;

  const data = await api(`/journal?class_id=${classId}${subjectId ? `&subject_id=${subjectId}` : ''}`);
  if (!subjectId && data.subjects.length) subjectId = data.subjects[0].id;

  const full = subjectId ? await api(`/journal?class_id=${classId}&subject_id=${subjectId}`) : data;
  const cls = full.class;
  const canWrite = state.user.can_write.includes('grades');

  const gradesOf = (studentId) => full.grades.filter((g) => g.student_id === studentId);
  const absOf = (studentId) => full.absences.filter((a) => a.student_id === studentId);
  const avgOf = (studentId) => full.avg.find((a) => a.student_id === studentId)?.avg;

  const subjectOptions = full.subjects
    .map((s) => `<option value="${s.id}" ${s.id === subjectId ? 'selected' : ''}>${esc(s.name)}</option>`)
    .join('');

  const classOptions = classes
    .map((c) => `<option value="${c.id}" ${c.id === classId ? 'selected' : ''}>${esc(c.name)} · ${esc(c.form || '')}</option>`)
    .join('');

  const gradeChip = (g) => {
    const v = g.value ?? g.text_value ?? '';
    const cls2 = g.kind === 'качествена' ? '' : `g${Math.round(g.value)}`;
    return `<span class="grade-chip ${cls2} ${g.kind !== 'текуща' ? 'term' : ''}" data-grade="${g.id}"
      title="${esc(g.kind)} · ${fmtDate(g.date)}${g.note ? ' · ' + esc(g.note) : ''}">${esc(v)}</span>`;
  };

  view.innerHTML = `
    <div class="page-head">
      <div>
        <h1>Електронен дневник</h1>
        <div class="sub">${esc(cls.name)} · ${esc(cls.profile || cls.kind || '')} · класен ръководител: ${esc(full.class.class_teacher_id ? 'въведен' : 'не е въведен')}</div>
      </div>
      <div class="actions">
        <select id="class-sel" style="width:auto">${classOptions}</select>
        <select id="subject-sel" style="width:auto">${subjectOptions || '<option>Няма предмети</option>'}</select>
        <button class="btn" onclick="window.print()">${icon('print')} Печат</button>
      </div>
    </div>

    <div class="grid grid-4" style="margin-bottom:16px">
      <div class="card stat"><div class="k">Ученици</div><div class="v">${full.students.length}</div><div class="d">активен статус</div></div>
      <div class="card stat accent"><div class="k">Оценки по предмета</div><div class="v">${full.grades.filter((g) => g.value !== null).length}</div><div class="d">${esc(full.subjects.find((s) => s.id === subjectId)?.name || '')}</div></div>
      <div class="card stat"><div class="k">Среден успех</div><div class="v">${
        full.grades.filter((g) => g.value !== null).length
          ? (full.grades.filter((g) => g.value !== null).reduce((a, b) => a + b.value, 0) / full.grades.filter((g) => g.value !== null).length).toFixed(2)
          : '—'
      }</div><div class="d">по предмета</div></div>
      <div class="card stat ${full.absences.filter((a) => a.kind === 'неизвинено').length ? 'warn' : ''}"><div class="k">Отсъствия</div><div class="v">${full.absences.length}</div><div class="d">${full.absences.filter((a) => a.kind === 'неизвинено').length} неизвинени</div></div>
    </div>

    <div class="tabs" id="jtabs">
      <button class="active" data-tab="grid">Дневник</button>
      <button data-tab="lessons">Учебни занятия</button>
      <button data-tab="absences">Отсъствия</button>
    </div>
    <div id="jbody"></div>`;

  $('#class-sel', view).addEventListener('change', (e) => {
    location.hash = `#/journal?class=${e.target.value}`;
  });
  $('#subject-sel', view).addEventListener('change', (e) => {
    location.hash = `#/journal?class=${classId}&subject=${e.target.value}`;
  });

  const body = $('#jbody', view);

  const tabs = {
    grid: () => `
      <div class="card">
        <div class="card-head">
          <h3>Оценки – ${esc(full.subjects.find((s) => s.id === subjectId)?.name || 'изберете предмет')}</h3>
          <div class="actions">
            ${canWrite ? `<button class="btn btn-sm btn-primary" id="bulk-grade">${icon('plus')} Нова оценка</button>` : ''}
          </div>
        </div>
        <div class="table-wrap">
          <table class="journal-grid">
            <thead><tr><th style="width:40px">№</th><th>Ученик</th><th>ЛОН</th><th>Оценки</th><th class="num" style="width:90px">Среден</th><th style="width:110px">Отсъствия</th></tr></thead>
            <tbody>
              ${full.students.map((s, i) => {
                const gs = gradesOf(s.id);
                const as = absOf(s.id);
                return `<tr>
                  <td class="muted">${i + 1}</td>
                  <td><a href="#/student/${s.id}">${esc(s.first_name)} ${esc(s.last_name)}</a></td>
                  <td class="muted small">${s.lon ? esc(s.lon) : '—'}</td>
                  <td class="grades">
                    ${gs.map(gradeChip).join('')}
                    ${canWrite ? `<span class="add-grade" data-add-grade="${s.id}" title="Добави оценка">+</span>` : ''}
                  </td>
                  <td class="num"><b>${avgOf(s.id) ?? '—'}</b></td>
                  <td class="small">${as.filter((a) => a.kind === 'неизвинено').length
                    ? `<span class="badge bad">${as.filter((a) => a.kind === 'неизвинено').length} неизв.</span>`
                    : '<span class="muted">—</span>'}</td>
                </tr>`;
              }).join('') || '<tr><td colspan="6" class="empty">Няма ученици в паралелката</td></tr>'}
            </tbody>
          </table>
        </div>
        <div class="pager" style="justify-content:flex-start">
          <span class="muted small">Оценките се въвеждат от учителя. Корекция е възможна до 1 час; след това – от класния ръководител или администратор.</span>
        </div>
      </div>`,

    lessons: () => `
      <div class="card">
        <div class="card-head"><h3>Последни учебни занятия</h3>
          <div class="actions">${canWrite ? `<button class="btn btn-sm btn-primary" id="add-lesson">${icon('plus')} Ново занятие</button>` : ''}</div></div>
        <div class="table-wrap"><table class="data">
          <thead><tr><th>Дата</th><th>Час</th><th>Тема</th><th>Домашна работа</th><th>Учител</th><th>Вид</th><th></th></tr></thead>
          <tbody>${full.lessons.map((l) => `<tr>
            <td>${fmtDate(l.date)}</td><td>${l.period_no || '—'}</td>
            <td>${l.topic ? esc(l.topic) : '<span class="badge warn">без тема</span>'}</td>
            <td class="small muted">${esc(l.homework || '—')}</td>
            <td class="small">${esc(l.teacher_name || '—')}</td>
            <td>${esc(l.kind)}</td>
            <td class="right">${canWrite ? `<button class="btn btn-ghost btn-sm" data-edit-lesson="${l.id}" title="Редакция">${icon('edit')}</button>` : ''}</td>
          </tr>`).join('') || '<tr><td colspan="7" class="empty">Няма въведени занятия</td></tr>'}</tbody>
        </table></div>
      </div>`,

    absences: () => `
      <div class="card">
        <div class="card-head"><h3>Отсъствия по предмета</h3>
          <div class="actions">${canWrite ? `<button class="btn btn-sm btn-primary" id="add-absence">${icon('plus')} Ново отсъствие</button>` : ''}</div></div>
        <div class="table-wrap"><table class="data">
          <thead><tr><th>Дата</th><th>Ученик</th><th>Вид</th><th>Причина</th><th>Документ</th><th></th></tr></thead>
          <tbody>${full.absences.map((a) => {
            const st = full.students.find((s) => s.id === a.student_id);
            return `<tr><td>${fmtDate(a.date)}</td><td>${esc(st ? st.first_name + ' ' + st.last_name : '—')}</td>
              <td>${fmtValue(a.kind, { key: 'kind' })}</td><td>${esc(a.reason || '—')}</td><td>${esc(a.document_no || '—')}</td>
              <td class="right">${canWrite ? `<button class="btn btn-ghost btn-sm" data-del-abs="${a.id}" style="color:#b3261e">✕</button>` : ''}</td></tr>`;
          }).join('') || '<tr><td colspan="6" class="empty">Няма отсъствия</td></tr>'}</tbody>
        </table></div>
      </div>`,
  };

  const show = (name) => {
    body.innerHTML = tabs[name]();
    view.querySelectorAll('#jtabs button').forEach((b) => b.classList.toggle('active', b.dataset.tab === name));
    wire(name);
  };

  function wire(name) {
    if (name === 'grid') {
      body.querySelectorAll('[data-add-grade]').forEach((btn) => {
        btn.addEventListener('click', () => gradeModal(Number(btn.dataset.addGrade)));
      });
      $('#bulk-grade', body)?.addEventListener('click', () => gradeModal(null));
      body.querySelectorAll('[data-grade]').forEach((chip) => {
        chip.addEventListener('click', async () => {
          const g = full.grades.find((x) => String(x.id) === chip.dataset.grade);
          if (!g) return;
          const ok = await confirmDialog(
            'Изтриване на оценка',
            `Оценка ${g.value ?? g.text_value} по ${full.subjects.find((s) => s.id === subjectId)?.name || ''} от ${fmtDate(g.date)}. Действието се записва в регистъра.`,
            'Изтрий'
          );
          if (!ok) return;
          try {
            await api(`/grades/${g.id}`, { method: 'DELETE' });
            toast('Оценката е изтрита.', 'ok');
            renderJournal(view, state);
          } catch (e) { toast(e.message, 'error'); }
        });
      });
    }
    if (name === 'lessons') {
      $('#add-lesson', body)?.addEventListener('click', () => lessonModal());
      body.querySelectorAll('[data-edit-lesson]').forEach((b) =>
        b.addEventListener('click', () => lessonModal(full.lessons.find((l) => String(l.id) === b.dataset.editLesson)))
      );
    }
    if (name === 'absences') {
      $('#add-absence', body)?.addEventListener('click', () => absenceModal());
      body.querySelectorAll('[data-del-abs]').forEach((b) =>
        b.addEventListener('click', async () => {
          const ok = await confirmDialog('Изтриване на отсъствие', 'Сигурни ли сте?', 'Изтрий');
          if (!ok) return;
          try {
            await api(`/absences/${b.dataset.delAbs}`, { method: 'DELETE' });
            toast('Отсъствието е изтрито.', 'ok');
            renderJournal(view, state);
          } catch (e) { toast(e.message, 'error'); }
        })
      );
    }
  }

  function gradeModal(studentId) {
    const students = studentId ? full.students.filter((s) => s.id === studentId) : full.students;
    modal({
      title: 'Въвеждане на оценка',
      body: `<div class="form-grid">
        <label class="field span-2"><span>Ученик</span>
          <select name="student_id">${students.map((s) => `<option value="${s.id}">${esc(s.first_name)} ${esc(s.last_name)}</option>`).join('')}</select></label>
        <label class="field"><span>Оценка</span>
          <select name="value"><option>6</option><option>5</option><option>4</option><option>3</option><option>2</option></select></label>
        <label class="field"><span>Вид</span>
          <select name="kind"><option>текуща</option><option>срочна</option><option>годишна</option><option>качествена</option></select></label>
        <label class="field"><span>Дата</span><input type="date" name="date" value="${new Date().toISOString().slice(0, 10)}"></label>
        <label class="field"><span>Бележка</span><input name="note" placeholder="по избор"></label>
        <label class="field span-2"><span>Качествена оценка (при вид „качествена“)</span>
          <input name="text_value" placeholder="напр. Наблюдава се напредък"></label>
      </div>`,
      submitText: 'Въведи',
      onSubmit: async (v) => {
        await api('/journal/grade', {
          method: 'POST',
          body: {
            student_id: Number(v.student_id),
            subject_id: subjectId,
            class_id: classId,
            value: v.kind === 'качествена' ? null : Number(v.value),
            text_value: v.text_value || null,
            kind: v.kind,
            date: v.date,
            note: v.note || null,
          },
        });
        toast('Оценката е въведена.', 'ok');
        renderJournal(view, state);
      },
    });
  }

  function lessonModal(lesson) {
    const subjects = full.subjects;
    modal({
      title: lesson ? 'Редакция на занятие' : 'Ново учебно занятие',
      body: `<div class="form-grid">
        <label class="field"><span>Дата</span><input type="date" name="date" value="${lesson ? lesson.date : new Date().toISOString().slice(0, 10)}"></label>
        <label class="field"><span>Час №</span><input type="number" name="period_no" value="${lesson ? lesson.period_no || '' : ''}"></label>
        <label class="field span-2"><span>Предмет</span>
          <select name="subject_id">${subjects.map((s) => `<option value="${s.id}" ${lesson && lesson.subject_id === s.id ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select></label>
        <label class="field span-2"><span>Тема на урока *</span><textarea name="topic">${esc(lesson ? lesson.topic || '' : '')}</textarea></label>
        <label class="field span-2"><span>Домашна работа</span><textarea name="homework">${esc(lesson ? lesson.homework || '' : '')}</textarea></label>
        <label class="field"><span>Вид</span>
          <select name="kind">${['редовен', 'лекторски', 'заместване', 'консултация'].map((k) => `<option ${lesson && lesson.kind === k ? 'selected' : ''}>${k}</option>`).join('')}</select></label>
      </div>`,
      onSubmit: async (v) => {
        const payload = { ...v, class_id: classId, period_no: v.period_no ? Number(v.period_no) : null };
        if (lesson) await api(`/lessons/${lesson.id}`, { method: 'PUT', body: payload });
        else await api('/lessons', { method: 'POST', body: payload });
        toast('Занятието е запазено.', 'ok');
        renderJournal(view, state);
      },
    });
  }

  function absenceModal() {
    modal({
      title: 'Ново отсъствие',
      body: `<div class="form-grid">
        <label class="field span-2"><span>Ученик</span>
          <select name="student_id">${full.students.map((s) => `<option value="${s.id}">${esc(s.first_name)} ${esc(s.last_name)}</option>`).join('')}</select></label>
        <label class="field"><span>Дата</span><input type="date" name="date" value="${new Date().toISOString().slice(0, 10)}"></label>
        <label class="field"><span>Вид</span>
          <select name="kind"><option>неизвинено</option><option>извинено</option><option>закъснение</option></select></label>
        <label class="field span-2"><span>Причина</span><input name="reason"></label>
        <label class="field span-2"><span>Документ №</span><input name="document_no"></label>
      </div>`,
      onSubmit: async (v) => {
        await api('/absences', {
          method: 'POST',
          body: { ...v, student_id: Number(v.student_id), class_id: classId, subject_id: subjectId || null },
        });
        toast('Отсъствието е въведено.', 'ok');
        renderJournal(view, state);
      },
    });
  }

  show('grid');
}
