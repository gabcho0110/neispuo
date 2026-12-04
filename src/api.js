'use strict';

const express = require('express');
const { db, audit, currentYear } = require('./db');
const { PROFILE_SECTIONS, ROLES } = require('./meta');
const auth = require('./auth');

const router = express.Router();

const today = () => new Date().toISOString().slice(0, 10);
const num = (v) => (v === null || v === undefined ? 0 : Number(v));

// =============================================================== auth
router.post('/auth/login', auth.login);
router.post('/auth/logout', auth.logout);
router.get('/me', (req, res) => {
  if (!req.user) return res.status(401).json({ error: 'not authenticated' });
  const u = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
  const inst = db.prepare('SELECT * FROM institutions WHERE id = 1').get();
  const year = currentYear();
  res.json({ user: auth.publicUser(u), institution: inst, year, roles: ROLES });
});

// =============================================================== институция
router.get('/institution', auth.requirePermission('institution'), (req, res) => {
  const inst = db.prepare('SELECT * FROM institutions WHERE id = 1').get();
  const values = {};
  db.prepare('SELECT section, field, value FROM institution_profile').all().forEach((r) => {
    values[`${r.section}.${r.field}`] = r.value;
  });
  res.json({ institution: inst, sections: PROFILE_SECTIONS, values });
});

router.put('/institution', auth.requirePermission('institution', 'write'), (req, res) => {
  const allowed = ['name', 'short_name', 'kind', 'code_neispuo', 'city', 'region', 'address', 'phone', 'email', 'website', 'director', 'founded_year'];
  const data = {};
  allowed.forEach((k) => {
    if (k in (req.body || {})) data[k] = req.body[k] === '' ? null : req.body[k];
  });
  if (!Object.keys(data).length) return res.status(400).json({ error: 'Няма данни.' });
  data.updated_at = new Date().toISOString().replace('T', ' ').slice(0, 19);
  db.prepare(`UPDATE institutions SET ${Object.keys(data).map((k) => `${k} = ?`).join(', ')} WHERE id = 1`).run(
    ...Object.values(data)
  );
  audit(req, 'update', 'institution', 1, data);
  res.json(db.prepare('SELECT * FROM institutions WHERE id = 1').get());
});

router.put('/institution/profile', auth.requirePermission('institution_profile', 'write'), (req, res) => {
  const { section, values } = req.body || {};
  if (!section || !values) return res.status(400).json({ error: 'Липсва секция или стойности.' });
  const stmt = db.prepare(
    `INSERT INTO institution_profile (section, field, value, updated_at)
     VALUES (?,?,?,datetime('now','localtime'))
     ON CONFLICT(section, field) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`
  );
  const tx = db.transaction(() => {
    Object.entries(values).forEach(([field, value]) => stmt.run(section, field, value === '' ? null : value));
  });
  tx();
  audit(req, 'update', 'institution_profile', section, values);
  res.json({ ok: true });
});

// =============================================================== dashboard
router.get('/dashboard', auth.requirePermission('dashboard'), (req, res) => {
  const year = currentYear();
  const yearId = year ? year.id : null;

  const stats = {
    students: db.prepare("SELECT COUNT(*) c FROM students WHERE status = 'записан'").get().c,
    classes: yearId ? db.prepare('SELECT COUNT(*) c FROM classes WHERE year_id = ?').get(yearId).c : 0,
    teachers: db.prepare("SELECT COUNT(*) c FROM staff WHERE category = 'педагогически' AND status = 'активен'").get().c,
    nonTeaching: db.prepare("SELECT COUNT(*) c FROM staff WHERE category = 'непедагогически' AND status = 'активен'").get().c,
    avgGrade: num(db.prepare('SELECT ROUND(AVG(value),2) a FROM grades WHERE value IS NOT NULL').get().a),
    absencesMonth: db.prepare("SELECT COUNT(*) c FROM absences WHERE substr(date,1,7) = ?").get(today().slice(0, 7)).c,
    unexcused: db.prepare("SELECT COUNT(*) c FROM absences WHERE kind = 'неизвинено'").get().c,
    sop: db.prepare('SELECT COUNT(*) c FROM students WHERE has_sop = 1').get().c,
    documents: db.prepare("SELECT COUNT(*) c FROM documents WHERE substr(date,1,4) = ?").get(today().slice(0, 4)).c,
    excursions: db.prepare("SELECT COUNT(*) c FROM excursions WHERE status = 'очаква одобрение'").get().c,
  };

  const byClass = db
    .prepare(
      `SELECT c.id, c.name, c.grade,
              (SELECT COUNT(*) FROM students s WHERE s.class_id = c.id AND s.status='записан') AS students,
              (SELECT ROUND(AVG(g.value),2) FROM grades g WHERE g.class_id = c.id AND g.value IS NOT NULL) AS avg_grade,
              (SELECT COUNT(*) FROM absences a WHERE a.class_id = c.id AND a.kind='неизвинено') AS unexcused
       FROM classes c WHERE c.year_id = ? ORDER BY c.grade, c.letter`
    )
    .all(yearId);

  const obrazec = yearId ? db.prepare('SELECT * FROM obrazec1 WHERE year_id = ?').get(yearId) : null;

  const termProgress = (() => {
    if (!year) return null;
    const terms = db.prepare('SELECT * FROM terms WHERE year_id = ? ORDER BY start_date').all(year.id);
    const now = today();
    const active = terms.find((t) => t.start_date <= now && t.end_date >= now) || null;
    return { terms, active };
  })();

  const notices = db.prepare('SELECT * FROM system_notices WHERE active = 1 ORDER BY id DESC LIMIT 5').all();
  const recent = db
    .prepare('SELECT at, username, action, entity, entity_id FROM audit_log ORDER BY id DESC LIMIT 8')
    .all();

  res.json({ stats, byClass, year, obrazec, termProgress, notices, recent });
});

// =============================================================== седмично разписание
// Запазване на цяло седмично разписание на паралелка (5 дни × часове,
// възможни два предмета в един час – „+“ в ръководството на НЕИСПУО).
router.post('/schedule/week', auth.requirePermission('schedule', 'write'), (req, res) => {
  const { class_id, year_id, term_id, cells } = req.body || {};
  if (!class_id || !Array.isArray(cells)) return res.status(400).json({ error: 'Липсва паралелка или разписание.' });
  const y = Number(year_id) || (currentYear() && currentYear().id);
  if (!y) return res.status(400).json({ error: 'Няма активна учебна година.' });
  let saved = 0;
  db.transaction(() => {
    db.prepare('DELETE FROM schedule_slots WHERE class_id = ? AND year_id = ?').run(class_id, y);
    const ins = db.prepare(
      `INSERT INTO schedule_slots (year_id, term_id, class_id, subject_id, teacher_id, day_of_week, period_no, room, kind)
       VALUES (?,?,?,?,?,?,?,?,?)`
    );
    cells.forEach((c) => {
      const day = Number(c.day_of_week);
      const period = Number(c.period_no);
      const subject = Number(c.subject_id);
      if (!day || !period || !subject) return;
      ins.run(y, term_id || null, class_id, subject, c.teacher_id ? Number(c.teacher_id) : null,
        day, period, c.room || null, c.kind || 'редовен');
      saved += 1;
    });
  })();
  audit(req, 'update', 'schedule', class_id, { slots: saved });
  res.json({ ok: true, slots: saved });
});

// Хорариуми – разпределение на учителите по предмети и часове
router.get('/schedule/hours', auth.requirePermission('schedule'), (req, res) => {
  const weeks = 34;
  const classId = Number(req.query.class_id);
  const where = classId ? 'WHERE ss.class_id = ?' : '';
  const rows = db
    .prepare(
      `SELECT st.id AS teacher_id, (st.first_name || ' ' || st.last_name) AS teacher_name,
              s.id AS subject_id, s.name AS subject_name,
              COUNT(*) AS weekly_hours, COUNT(*) * ${weeks} AS annual_hours,
              COUNT(DISTINCT ss.class_id) AS classes
       FROM schedule_slots ss
       JOIN staff st ON st.id = ss.teacher_id
       JOIN subjects s ON s.id = ss.subject_id
       ${where}
       GROUP BY st.id, s.id
       ORDER BY teacher_name, subject_name`
    )
    .all(...(classId ? [classId] : []));
  res.json({ weeks, class_id: classId || null, rows });
});

// =============================================================== електронен дневник
router.get('/journal', auth.requirePermission('lessons'), (req, res) => {
  const classId = Number(req.query.class_id);
  const subjectId = Number(req.query.subject_id);
  if (!classId) return res.status(400).json({ error: 'Изберете паралелка.' });

  const cls = db.prepare('SELECT * FROM classes WHERE id = ?').get(classId);
  if (!cls) return res.status(404).json({ error: 'Паралелката не е намерена.' });

  const students = db
    .prepare(
      `SELECT id, first_name, middle_name, last_name, lon, status FROM students
       WHERE class_id = ? AND (status = 'записан' OR status IS NULL OR TRIM(status) = '') ORDER BY first_name`
    )
    .all(classId);

  const subjects = db
    .prepare(
      `SELECT DISTINCT s.id, s.name FROM schedule_slots ss JOIN subjects s ON s.id = ss.subject_id
       WHERE ss.class_id = ? ORDER BY s.name`
    )
    .all(classId);
  if (!subjects.length) {
    db.prepare('SELECT id, name FROM subjects ORDER BY name').all().forEach((s) => subjects.push(s));
  }

  let grades = [];
  let absences = [];
  let lessons = [];
  if (subjectId) {
    grades = db
      .prepare(
        `SELECT g.*, (st.first_name || ' ' || st.last_name) AS teacher_name FROM grades g
         LEFT JOIN staff st ON st.id = g.teacher_id
         WHERE g.class_id = ? AND g.subject_id = ? ORDER BY g.date, g.id`
      )
      .all(classId, subjectId);
    absences = db
      .prepare('SELECT * FROM absences WHERE class_id = ? AND subject_id = ? ORDER BY date')
      .all(classId, subjectId);
    lessons = db
      .prepare(
        `SELECT l.*, (st.first_name || ' ' || st.last_name) AS teacher_name FROM lessons l
         LEFT JOIN staff st ON st.id = l.teacher_id
         WHERE l.class_id = ? AND l.subject_id = ? ORDER BY l.date DESC, l.period_no DESC LIMIT 30`
      )
      .all(classId, subjectId);
  }

  const avg = db
    .prepare(
      `SELECT student_id, ROUND(AVG(value),2) AS avg FROM grades
       WHERE class_id = ? AND value IS NOT NULL GROUP BY student_id`
    )
    .all(classId);

  // Данни за останалите секции на дневника – по терминологията на ръководството
  const terms = db.prepare('SELECT id, name, start_date, end_date FROM terms WHERE year_id = ? ORDER BY id').all(cls.year_id);
  const studentIds = students.map((s) => s.id);
  const inClass = studentIds.length ? studentIds.join(',') : '0';
  const curriculum = cls.plan_id
    ? db
        .prepare(
          `SELECT ci.*, s.name AS subject_name FROM curriculum_items ci JOIN subjects s ON s.id = ci.subject_id
           WHERE ci.curriculum_id = ? ${subjectId ? 'AND ci.subject_id = ?' : ''} ORDER BY s.name`
        )
        .all(...(subjectId ? [cls.plan_id, subjectId] : [cls.plan_id]))
    : [];
  const remarks = db
    .prepare(
      `SELECT r.*, (st.first_name || ' ' || st.last_name) AS author_name,
              (pu.first_name || ' ' || pu.last_name) AS student_name
       FROM remarks r LEFT JOIN staff st ON st.id = r.author_id
       LEFT JOIN students pu ON pu.id = r.student_id
       WHERE r.student_id IN (${inClass}) ${subjectId ? 'AND r.subject_id = ?' : ''}
       ORDER BY r.date DESC LIMIT 100`
    )
    .all(...(subjectId ? [subjectId] : []));
  const homework = db
    .prepare(
      `SELECT h.*, s.name AS subject_name FROM homework h LEFT JOIN subjects s ON s.id = h.subject_id
       WHERE h.class_id = ? ${subjectId ? 'AND h.subject_id = ?' : ''} ORDER BY h.due_date DESC LIMIT 100`
    )
    .all(...(subjectId ? [classId, subjectId] : [classId]));
  const assessments = db
    .prepare(
      `SELECT a.*, s.name AS subject_name FROM assessments a LEFT JOIN subjects s ON s.id = a.subject_id
       WHERE a.class_id = ? ${subjectId ? 'AND a.subject_id = ?' : ''} ORDER BY a.date DESC LIMIT 100`
    )
    .all(...(subjectId ? [classId, subjectId] : [classId]));
  const schedule = db
    .prepare(
      `SELECT ss.*, s.name AS subject_name, (st.first_name || ' ' || st.last_name) AS teacher_name
       FROM schedule_slots ss LEFT JOIN subjects s ON s.id = ss.subject_id
       LEFT JOIN staff st ON st.id = ss.teacher_id
       WHERE ss.class_id = ? ${subjectId ? 'AND ss.subject_id = ?' : ''}
       ORDER BY ss.day_of_week, ss.period_no`
    )
    .all(...(subjectId ? [classId, subjectId] : [classId]));
  const support = db
    .prepare(
      `SELECT sp.*, (pu.first_name || ' ' || pu.last_name) AS student_name FROM support_plans sp
       JOIN students pu ON pu.id = sp.student_id WHERE sp.student_id IN (${inClass}) ORDER BY sp.start_date DESC`
    )
    .all();
  const consultations = db
    .prepare(
      `SELECT c.*, (pu.first_name || ' ' || pu.last_name) AS student_name FROM consultations c
       JOIN students pu ON pu.id = c.student_id WHERE c.student_id IN (${inClass}) ORDER BY c.date DESC`
    )
    .all();
  const results = db
    .prepare(
      `SELECT er.*, (pu.first_name || ' ' || pu.last_name) AS student_name, s.name AS subject_name
       FROM exam_results er JOIN students pu ON pu.id = er.student_id
       LEFT JOIN subjects s ON s.id = er.subject_id WHERE er.student_id IN (${inClass}) ORDER BY er.date DESC`
    )
    .all();
  const corrections = db
    .prepare(
      `SELECT at, username, action, entity, entity_id, details FROM audit_log
       WHERE entity IN ('grades','absences','lessons','homework','assessments')
       ORDER BY id DESC LIMIT 60`
    )
    .all();

  res.json({
    class: cls, students, subjects, grades, absences, lessons, avg,
    terms, curriculum, remarks, homework, assessments, schedule,
    support, consultations, results, corrections,
  });
});

// бързо въвеждане на оценка
router.post('/journal/grade', auth.requirePermission('grades', 'write'), (req, res) => {
  const { student_id, subject_id, class_id, value, text_value, kind, date, note, term_id } = req.body || {};
  if (!student_id || !subject_id) return res.status(400).json({ error: 'Липсва ученик или предмет.' });
  if (kind !== 'качествена' && (value === undefined || value === null || value === '')) {
    return res.status(400).json({ error: 'Въведете оценка.' });
  }
  if (kind !== 'качествена' && (Number(value) < 2 || Number(value) > 6)) {
    return res.status(400).json({ error: 'Оценката трябва да е между 2 и 6.' });
  }
  // Оценки не се въвеждат в почивен или неучебен ден
  const entered = date || today();
  const day = new Date(entered + 'T12:00:00').getDay();
  if (day === 0 || day === 6) return res.status(400).json({ error: 'Не може да се въведе оценка в почивен ден.' });
  if (db.prepare('SELECT 1 FROM non_school_days WHERE date = ?').get(entered)) {
    return res.status(400).json({ error: 'Не може да се въведе оценка в неучебен ден.' });
  }
  const y = currentYear();
  // срокът се определя от датата, както е в НЕИСПУО – не се избира ръчно
  const term = db
    .prepare('SELECT id FROM terms WHERE year_id = ? AND date(?) BETWEEN date(start_date) AND date(end_date) ORDER BY id LIMIT 1')
    .get(y ? y.id : 0, date || today());
  const info = db
    .prepare(
      `INSERT INTO grades (student_id, subject_id, class_id, year_id, term_id, value, text_value, kind, date, teacher_id, note, created_by)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`
    )
    .run(
      student_id,
      subject_id,
      class_id || null,
      y ? y.id : null,
      term_id || (term ? term.id : null),
      kind === 'качествена' ? null : Number(value),
      text_value || null,
      kind || 'текуща',
      date || today(),
      req.user.staff_id || null,
      note || null,
      req.user.id
    );
  audit(req, 'create', 'grades', info.lastInsertRowid, { student_id, subject_id, value });
  res.status(201).json({ id: info.lastInsertRowid });
});

router.post('/journal/absence', auth.requirePermission('absences', 'write'), (req, res) => {
  const { student_id, subject_id, class_id, date, kind, reason } = req.body || {};
  if (!student_id) return res.status(400).json({ error: 'Липсва ученик.' });
  const y = currentYear();
  const info = db
    .prepare(
      `INSERT INTO absences (student_id, subject_id, class_id, date, kind, reason, year_id)
       VALUES (?,?,?,?,?,?,?)`
    )
    .run(student_id, subject_id || null, class_id || null, date || today(), kind || 'неизвинено', reason || null, y ? y.id : null);
  audit(req, 'create', 'absences', info.lastInsertRowid, { student_id, kind });
  res.status(201).json({ id: info.lastInsertRowid });
});

// Възстановяване на база от резервно копие (.db, предадено като base64).
// Ползва се при хостинг без постоянен диск – след рестарт данните се връщат.
router.post('/admin/restore', auth.requireRole('sysadmin'), (req, res) => {
  const fs = require('fs');
  const os = require('os');
  const path = require('path');
  const Database = require('better-sqlite3');
  const raw = String((req.body && req.body.base64) || '');
  if (!raw || raw.length > 8 * 1024 * 1024) {
    return res.status(400).json({ error: 'Липсва или е твърде голям файлът за възстановяване.' });
  }
  const file = path.join(os.tmpdir(), `neispuo-restore-${Date.now()}.db`);
  let source;
  try {
    fs.writeFileSync(file, Buffer.from(raw, 'base64'));
    source = new Database(file, { readonly: true });
    const tables = source
      .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'")
      .all()
      .map((r) => r.name);
    if (!tables.includes('users') || !tables.includes('classes')) {
      throw new Error('Файлът не е резервно копие на тази система.');
    }
    db.pragma('foreign_keys = OFF');
    db.transaction(() => {
      tables.forEach((t) => db.prepare(`DELETE FROM ${t}`).run());
      tables.forEach((t) => {
        const cols = source.prepare(`PRAGMA table_info("${t}")`).all().map((c) => c.name);
        const names = cols.map((c) => `"${c}"`).join(',');
        const rows = source.prepare(`SELECT ${names} FROM "${t}"`).all();
        if (!rows.length) return;
        const ins = db.prepare(`INSERT INTO "${t}" (${names}) VALUES (${cols.map(() => '?').join(',')})`);
        rows.forEach((r) => ins.run(...cols.map((c) => r[c])));
      });
    })();
    db.pragma('foreign_keys = ON');
    // Стари копия могат да съдържат ученици с празен статус – нормализирай ги,
    // за да се появяват веднага в дневника на паралелката.
    db.prepare("UPDATE students SET status = 'записан' WHERE class_id IS NOT NULL AND (status IS NULL OR TRIM(status) = '')")
      .run();
    audit(req, 'import', 'database', null, { tables: tables.length });
    res.json({ ok: true, restored_tables: tables.length });
  } catch (e) {
    try { db.pragma('foreign_keys = ON'); } catch (_) { /* ignore */ }
    console.error('restore failed', e);
    res.status(500).json({ error: 'Възстановяването не успя: ' + e.message });
  } finally {
    if (source) source.close();
    try { fs.unlinkSync(file); } catch (_) { /* ignore */ }
  }
});

// Проверка на дневниците – покритие по месеци (теми, отсъствия, оценки)
router.get('/journal/check', auth.requirePermission('control'), (req, res) => {
  const y = currentYear();
  const classes = db
    .prepare('SELECT id, name, grade, status FROM classes WHERE year_id = ? ORDER BY grade, name')
    .all(y ? y.id : 0);
  const rows = classes.map((c) => {
    const lessons = db.prepare('SELECT id, topic FROM lessons WHERE class_id = ?').all(c.id);
    const taken = lessons.filter((l) => l.topic && l.topic.trim()).length;
    const absences = db.prepare('SELECT COUNT(*) c FROM absences WHERE class_id = ?').get(c.id).c;
    const grades = db.prepare('SELECT COUNT(*) c FROM grades WHERE class_id = ?').get(c.id).c;
    const students = db.prepare("SELECT COUNT(*) c FROM students WHERE class_id = ? AND status='записан'").get(c.id).c;
    return {
      ...c,
      lessons: lessons.length,
      taken,
      absences,
      grades,
      students,
      coverage: lessons.length ? Math.round((taken / lessons.length) * 100) : 0,
    };
  });
  const missing = db
    .prepare(
      `SELECT l.id, l.class_id, l.date, l.period_no, c.name AS class_name,
              (st.first_name || ' ' || st.last_name) AS teacher_name
       FROM lessons l LEFT JOIN classes c ON c.id = l.class_id
       LEFT JOIN staff st ON st.id = l.teacher_id
       WHERE l.topic IS NULL OR TRIM(l.topic) = '' ORDER BY l.date DESC LIMIT 200`
    )
    .all();
  res.json({ year: y, rows, missing });
});

// Приключване / отмяна на приключването на дневник (директор и администратор)
router.post('/journal/close', auth.requirePermission('classes', 'write'), (req, res) => {
  const { class_id, status } = req.body || {};
  const cls = db.prepare('SELECT * FROM classes WHERE id = ?').get(class_id);
  if (!cls) return res.status(404).json({ error: 'Паралелката не е намерена.' });
  const next = status === 'приключен' ? 'приключен' : 'активна';
  db.prepare('UPDATE classes SET status = ? WHERE id = ?').run(next, class_id);
  audit(req, 'update', 'classes', class_id, { status: next, action: 'приключване на дневник' });
  res.json({ ok: true, status: next });
});

// =============================================================== ЛОД на ученик
router.get('/students/:id/dossier', auth.requirePermission('students'), (req, res) => {
  const id = req.params.id;
  const student = db
    .prepare(
      `SELECT s.*, c.name AS class_name, c.grade FROM students s LEFT JOIN classes c ON c.id = s.class_id WHERE s.id = ?`
    )
    .get(id);
  if (!student) return res.status(404).json({ error: 'Ученикът не е намерен.' });

  const parents = db
    .prepare(
      `SELECT p.*, sp.relation, sp.is_guardian, sp.primary_contact FROM student_parents sp
       JOIN parents p ON p.id = sp.parent_id WHERE sp.student_id = ?`
    )
    .all(id);

  const history = db
    .prepare(
      `SELECT h.*, c.name AS class_name, y.name AS year_name FROM student_history h
       LEFT JOIN classes c ON c.id = h.class_id LEFT JOIN academic_years y ON y.id = h.year_id
       WHERE h.student_id = ? ORDER BY h.id DESC`
    )
    .all(id);

  const grades = db
    .prepare(
      `SELECT g.*, sub.name AS subject_name FROM grades g LEFT JOIN subjects sub ON sub.id = g.subject_id
       WHERE g.student_id = ? ORDER BY g.date DESC`
    )
    .all(id);

  const bySubject = db
    .prepare(
      `SELECT sub.name AS subject, COUNT(*) AS count, ROUND(AVG(g.value),2) AS avg,
              MAX(CASE WHEN g.kind='срочна' THEN g.value END) AS term_grade
       FROM grades g JOIN subjects sub ON sub.id = g.subject_id
       WHERE g.student_id = ? AND g.value IS NOT NULL GROUP BY sub.id ORDER BY sub.name`
    )
    .all(id);

  const absences = db
    .prepare(
      `SELECT a.*, sub.name AS subject_name FROM absences a LEFT JOIN subjects sub ON sub.id = a.subject_id
       WHERE a.student_id = ? ORDER BY a.date DESC`
    )
    .all(id);

  const absenceSummary = {
    excused: db.prepare("SELECT COUNT(*) c FROM absences WHERE student_id=? AND kind='извинено'").get(id).c,
    unexcused: db.prepare("SELECT COUNT(*) c FROM absences WHERE student_id=? AND kind='неизвинено'").get(id).c,
    late: db.prepare("SELECT COUNT(*) c FROM absences WHERE student_id=? AND kind='закъснение'").get(id).c,
  };

  const remarks = db
    .prepare('SELECT r.*, (s.first_name || \' \' || s.last_name) AS author FROM remarks r LEFT JOIN staff s ON s.id = r.author_id WHERE r.student_id = ? ORDER BY r.date DESC')
    .all(id);

  const documents = db.prepare('SELECT * FROM documents WHERE student_id = ? ORDER BY date DESC').all(id);
  const plans = db.prepare('SELECT * FROM individual_plans WHERE student_id = ? ORDER BY id DESC').all(id);
  const exams = db
    .prepare('SELECT e.*, sub.name AS subject_name FROM exam_results e LEFT JOIN subjects sub ON sub.id = e.subject_id WHERE e.student_id = ? ORDER BY e.date DESC')
    .all(id);
  const scholarships = db.prepare('SELECT * FROM scholarships WHERE student_id = ? ORDER BY id DESC').all(id);
  const support = db.prepare('SELECT * FROM support_plans WHERE student_id = ? ORDER BY id DESC').all(id);

  res.json({
    student, parents, history, grades, bySubject, absences, absenceSummary, remarks, documents, plans, exams, scholarships, support,
  });
});

// =============================================================== справки
const REPORTS = [
  {
    key: 'students_by_class',
    title: 'Ученици по класове',
    description: 'Брой ученици по паралелки и форма на обучение за избраната учебна година.',
    sql: (y) => ({
      sql: `SELECT c.name AS "Паралелка", c.grade AS "Клас", c.form AS "Форма",
                   COUNT(s.id) AS "Ученици",
                   SUM(CASE WHEN s.gender='мъж' THEN 1 ELSE 0 END) AS "Момчета",
                   SUM(CASE WHEN s.gender='жена' THEN 1 ELSE 0 END) AS "Момичета"
            FROM classes c LEFT JOIN students s ON s.class_id = c.id AND s.status='записан'
            WHERE c.year_id = ? GROUP BY c.id ORDER BY c.grade, c.letter`,
      params: [y],
    }),
  },
  {
    key: 'staff_pedagogical',
    title: 'Педагогически персонал',
    description: 'Списък на педагогическите специалисти с длъжност, квалификация и натовареност.',
    sql: () => ({
      sql: `SELECT (first_name || ' ' || last_name) AS "Име", position AS "Длъжност", degree AS "Образователна степен",
                   pks AS "ПКС", experience_years AS "Стаж", weekly_hours AS "Часове/седм.", status AS "Статус"
            FROM staff WHERE category='педагогически' ORDER BY last_name`,
      params: [],
    }),
  },
  {
    key: 'avg_by_student',
    title: 'Среден успех по ученици',
    description: 'Средноаритметичен успех от всички текущи оценки по ученици.',
    sql: (y) => ({
      sql: `SELECT (s.first_name || ' ' || s.last_name) AS "Ученик", c.name AS "Паралелка",
                   COUNT(g.id) AS "Оценки", ROUND(AVG(g.value),2) AS "Среден успех"
            FROM students s JOIN grades g ON g.student_id = s.id AND g.value IS NOT NULL
            LEFT JOIN classes c ON c.id = s.class_id
            WHERE s.status='записан' GROUP BY s.id ORDER BY AVG(g.value) DESC`,
      params: [],
    }),
  },
  {
    key: 'avg_by_class',
    title: 'Среден успех по класове',
    description: 'Среден успех и брой оценки по паралелки.',
    sql: (y) => ({
      sql: `SELECT c.name AS "Паралелка", COUNT(g.id) AS "Оценки", ROUND(AVG(g.value),2) AS "Среден успех",
                   SUM(CASE WHEN g.value < 3 THEN 1 ELSE 0 END) AS "Слаби оценки"
            FROM classes c LEFT JOIN grades g ON g.class_id = c.id AND g.value IS NOT NULL
            WHERE c.year_id = ? GROUP BY c.id ORDER BY c.grade, c.letter`,
      params: [y],
    }),
  },
  {
    key: 'absences_by_student',
    title: 'Отсъствия по ученици',
    description: 'Извинени, неизвинени и закъснения по ученик.',
    sql: () => ({
      sql: `SELECT (s.first_name || ' ' || s.last_name) AS "Ученик", c.name AS "Паралелка",
                   SUM(CASE WHEN a.kind='извинено' THEN 1 ELSE 0 END) AS "Извинени",
                   SUM(CASE WHEN a.kind='неизвинено' THEN 1 ELSE 0 END) AS "Неизвинени",
                   SUM(CASE WHEN a.kind='закъснение' THEN 1 ELSE 0 END) AS "Закъснения"
            FROM students s LEFT JOIN absences a ON a.student_id = s.id
            LEFT JOIN classes c ON c.id = s.class_id
            WHERE s.status='записан' GROUP BY s.id ORDER BY "Неизвинени" DESC`,
      params: [],
    }),
  },
  {
    key: 'absences_by_class',
    title: 'Отсъствия по класове',
    description: 'Обобщени отсъствия по паралелки.',
    sql: (y) => ({
      sql: `SELECT c.name AS "Паралелка",
                   SUM(CASE WHEN a.kind='извинено' THEN 1 ELSE 0 END) AS "Извинени",
                   SUM(CASE WHEN a.kind='неизвинено' THEN 1 ELSE 0 END) AS "Неизвинени"
            FROM classes c LEFT JOIN absences a ON a.class_id = c.id
            WHERE c.year_id = ? GROUP BY c.id ORDER BY c.grade, c.letter`,
      params: [y],
    }),
  },
  {
    key: 'absent_today',
    title: 'Отсъстващи за деня',
    description: 'Ученици с въведено отсъствие за избраната дата.',
    sql: () => ({
      sql: `SELECT (s.first_name || ' ' || s.last_name) AS "Ученик", c.name AS "Паралелка",
                   sub.name AS "Предмет", a.kind AS "Вид", a.reason AS "Причина", a.date AS "Дата"
            FROM absences a JOIN students s ON s.id = a.student_id
            LEFT JOIN classes c ON c.id = a.class_id LEFT JOIN subjects sub ON sub.id = a.subject_id
            WHERE a.date = ? ORDER BY c.name, s.first_name`,
      params: [today()],
      dateParam: true,
    }),
  },
  {
    key: 'no_grades',
    title: 'Ученици без оценки',
    description: 'Ученици, които нямат нито една оценка по предметите от разписанието си.',
    sql: (y) => ({
      sql: `SELECT DISTINCT (s.first_name || ' ' || s.last_name) AS "Ученик", c.name AS "Паралелка",
                   sub.name AS "Предмет без оценки"
            FROM students s
            JOIN classes c ON c.id = s.class_id
            JOIN schedule_slots ss ON ss.class_id = c.id
            JOIN subjects sub ON sub.id = ss.subject_id
            LEFT JOIN grades g ON g.student_id = s.id AND g.subject_id = sub.id AND g.value IS NOT NULL
            WHERE s.status='записан' AND c.year_id = ? AND g.id IS NULL
            ORDER BY c.name, s.first_name`,
      params: [y],
    }),
  },
  {
    key: 'missing_topics',
    title: 'Невписани теми',
    description: 'Проведени часове по разписание без вписана тема на урока.',
    sql: (y) => ({
      sql: `SELECT c.name AS "Паралелка", sub.name AS "Предмет", l.date AS "Дата", l.period_no AS "Час",
                   (st.first_name || ' ' || st.last_name) AS "Учител"
            FROM lessons l LEFT JOIN classes c ON c.id = l.class_id
            LEFT JOIN subjects sub ON sub.id = l.subject_id LEFT JOIN staff st ON st.id = l.teacher_id
            WHERE (l.topic IS NULL OR TRIM(l.topic) = '') ORDER BY l.date DESC LIMIT 200`,
      params: [],
    }),
  },
  {
    key: 'risk_students',
    title: 'Ученици с риск от отпадане',
    description: 'Индикатори: 5 или повече неизвинени отсъствия или среден успех под 3.00.',
    sql: () => ({
      sql: `SELECT (s.first_name || ' ' || s.last_name) AS "Ученик", c.name AS "Паралелка",
                   (SELECT COUNT(*) FROM absences a WHERE a.student_id=s.id AND a.kind='неизвинено') AS "Неизвинени",
                   (SELECT ROUND(AVG(g.value),2) FROM grades g WHERE g.student_id=s.id AND g.value IS NOT NULL) AS "Среден успех"
            FROM students s LEFT JOIN classes c ON c.id=s.class_id
            WHERE s.status='записан'
              AND ((SELECT COUNT(*) FROM absences a WHERE a.student_id=s.id AND a.kind='неизвинено') >= 5
                OR (SELECT AVG(g.value) FROM grades g WHERE g.student_id=s.id AND g.value IS NOT NULL) < 3)
            ORDER BY "Неизвинени" DESC`,
      params: [],
    }),
  },
  {
    key: 'assessments',
    title: 'Контролни и класни работи',
    description: 'Планирани и проведени контролни и класни работи.',
    sql: (y) => ({
      sql: `SELECT a.date AS "Дата", c.name AS "Паралелка", sub.name AS "Предмет", a.kind AS "Вид", a.title AS "Тема"
            FROM assessments a LEFT JOIN classes c ON c.id=a.class_id LEFT JOIN subjects sub ON sub.id=a.subject_id
            WHERE c.year_id = ? ORDER BY a.date DESC`,
      params: [y],
    }),
  },
  {
    key: 'workload',
    title: 'Учебна натовареност',
    description: 'Седмична натовареност по учители според разписанието.',
    sql: () => ({
      sql: `SELECT (st.first_name || ' ' || st.last_name) AS "Учител", st.position AS "Длъжност",
                   COUNT(ss.id) AS "Часове по разписание", st.weekly_hours AS "Норматив"
            FROM staff st LEFT JOIN schedule_slots ss ON ss.teacher_id = st.id
            WHERE st.category='педагогически' GROUP BY st.id ORDER BY "Часове по разписание" DESC`,
      params: [],
    }),
  },
  {
    key: 'monthly_absences_topics',
    title: 'Отсъствия и теми за месец',
    description: 'Обобщение по паралелки за избран месец (ГГГГ-ММ).',
    sql: () => ({
      sql: `SELECT c.name AS "Паралелка",
                   (SELECT COUNT(*) FROM lessons l WHERE l.class_id=c.id AND substr(l.date,1,7)=?) AS "Проведени часове",
                   (SELECT COUNT(*) FROM lessons l WHERE l.class_id=c.id AND substr(l.date,1,7)=? AND TRIM(COALESCE(l.topic,''))<>'') AS "С тема",
                   (SELECT COUNT(*) FROM absences a WHERE a.class_id=c.id AND substr(a.date,1,7)=?) AS "Отсъствия"
            FROM classes c WHERE c.year_id = ? ORDER BY c.grade, c.letter`,
      params: [today().slice(0, 7), today().slice(0, 7), today().slice(0, 7), null],
      monthParam: true,
    }),
  },
  {
    key: 'repeat_exams',
    title: 'Ученици за поправителни изпити',
    description: 'Ученици със срочна или годишна оценка 2.',
    sql: () => ({
      sql: `SELECT (s.first_name || ' ' || s.last_name) AS "Ученик", c.name AS "Паралелка",
                   sub.name AS "Предмет", g.kind AS "Вид оценка", g.value AS "Оценка"
            FROM grades g JOIN students s ON s.id=g.student_id
            LEFT JOIN classes c ON c.id=g.class_id LEFT JOIN subjects sub ON sub.id=g.subject_id
            WHERE g.value = 2 AND g.kind IN ('срочна','годишна') ORDER BY c.name, s.first_name`,
      params: [],
    }),
  },
  {
    key: 'incomplete_docs',
    title: 'Непопълнена документация',
    description: 'Паралелки без класен ръководител, без учебен план или без разписание.',
    sql: (y) => ({
      sql: `SELECT c.name AS "Паралелка",
                   CASE WHEN c.class_teacher_id IS NULL THEN 'да' ELSE 'не' END AS "Без класен ръководител",
                   CASE WHEN c.plan_id IS NULL THEN 'да' ELSE 'не' END AS "Без учебен план",
                   CASE WHEN (SELECT COUNT(*) FROM schedule_slots ss WHERE ss.class_id=c.id)=0 THEN 'да' ELSE 'не' END AS "Без разписание"
            FROM classes c WHERE c.year_id = ? ORDER BY c.grade, c.letter`,
      params: [y],
    }),
  },
  {
    key: 'year_compare',
    title: 'Сравнение между учебни години',
    description: 'Брой паралелки, ученици, оценки и отсъствия по учебни години.',
    sql: () => ({
      sql: `SELECT y.name AS "Учебна година",
                   (SELECT COUNT(*) FROM classes c WHERE c.year_id=y.id) AS "Паралелки",
                   (SELECT COUNT(*) FROM students s JOIN classes c ON c.id=s.class_id WHERE c.year_id=y.id AND s.status='записан') AS "Ученици",
                   (SELECT COUNT(*) FROM grades g WHERE g.year_id=y.id) AS "Оценки",
                   (SELECT COUNT(*) FROM absences a WHERE a.year_id=y.id) AS "Отсъствия"
            FROM academic_years y ORDER BY y.name DESC`,
      params: [],
    }),
  },
];

router.get('/reports', auth.requirePermission('reports'), (req, res) => {
  res.json(REPORTS.map((r) => ({ key: r.key, title: r.title, description: r.description })));
});

router.get('/reports/:key', auth.requirePermission('reports'), (req, res) => {
  const report = REPORTS.find((r) => r.key === req.params.key);
  if (!report) return res.status(404).json({ error: 'Непозната справка.' });
  const y = currentYear();
  let { sql, params } = report.sql(y ? y.id : null);
  if (report.sql(y ? y.id : null).monthParam) {
    const month = req.query.month || today().slice(0, 7);
    params = [month, month, month, y ? y.id : null];
  }
  if (report.sql(y ? y.id : null).dateParam) {
    params = [req.query.date || today()];
  }
  let rows;
  try {
    rows = db.prepare(sql).all(...params);
  } catch (e) {
    return res.status(500).json({ error: e.message });
  }
  if (req.query.export === 'csv') {
    const cols = rows.length ? Object.keys(rows[0]) : [];
    const head = cols.map((c) => `"${c}"`).join(';');
    const body = rows
      .map((r) => cols.map((c) => `"${String(r[c] === null ? '' : r[c]).replace(/"/g, '""')}"`).join(';'))
      .join('\r\n');
    audit(req, 'export', 'reports', report.key, { rows: rows.length });
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${report.key}.csv"`);
    return res.send('\uFEFF' + head + '\r\n' + body);
  }
  res.json({ key: report.key, title: report.title, description: report.description, rows });
});

// =============================================================== Списък-образец № 1
function computeObrazec(yearId) {
  const inst = db.prepare('SELECT * FROM institutions WHERE id = 1').get();
  const year = db.prepare('SELECT * FROM academic_years WHERE id = ?').get(yearId);
  const classes = db
    .prepare(
      `SELECT c.*, (SELECT COUNT(*) FROM students s WHERE s.class_id=c.id AND s.status='записан') AS students
       FROM classes c WHERE c.year_id=? ORDER BY c.grade, c.letter`
    )
    .all(yearId);
  const staff = db.prepare('SELECT * FROM staff').all();
  const students = db
    .prepare(
      `SELECT s.* FROM students s JOIN classes c ON c.id=s.class_id WHERE c.year_id=? AND s.status='записан'`
    )
    .all(yearId);
  const plans = db.prepare('SELECT * FROM curricula WHERE year_id=?').all(yearId);

  const sectionA = {
    name: inst.name, kind: inst.kind, city: inst.city, address: inst.address,
    director: inst.director, code: inst.code_neispuo, phone: inst.phone, email: inst.email,
  };
  const sectionB = {
    classes: classes.length,
    groups: db.prepare('SELECT COUNT(*) c FROM groups WHERE year_id=?').get(yearId).c,
    students: students.length,
    withPlan: classes.filter((c) => c.plan_id).length,
    withClassTeacher: classes.filter((c) => c.class_teacher_id).length,
    byForm: classes.reduce((acc, c) => ({ ...acc, [c.form]: (acc[c.form] || 0) + 1 }), {}),
    items: classes.map((c) => ({
      name: c.name, kind: c.kind, form: c.form, profile: c.profile, students: c.students,
      class_teacher: c.class_teacher_id ? db.prepare('SELECT first_name || \' \' || last_name n FROM staff WHERE id=?').get(c.class_teacher_id).n : null,
      plan: c.plan_id ? db.prepare('SELECT name FROM curricula WHERE id=?').get(c.plan_id).name : null,
    })),
  };
  const sectionC = {
    total: staff.length,
    pedagogical: staff.filter((s) => s.category === 'педагогически').length,
    nonPedagogical: staff.filter((s) => s.category === 'непедагогически').length,
    withPKS: staff.filter((s) => s.pks).length,
    weeklyHours: staff.reduce((a, s) => a + num(s.weekly_hours), 0),
    items: staff.map((s) => ({
      name: `${s.first_name} ${s.last_name}`, position: s.position, category: s.category,
      degree: s.degree, pks: s.pks, experience: s.experience_years, hours: s.weekly_hours,
    })),
  };
  const sectionD = {
    plans: plans.length,
    weeklyTotal: db
      .prepare('SELECT COALESCE(SUM(ci.weekly_hours),0) v FROM curriculum_items ci JOIN curricula c ON c.id=ci.curriculum_id WHERE c.year_id=?')
      .get(yearId).v,
    items: plans.map((p) => ({
      name: p.name, kind: p.kind, grade: p.grade,
      subjects: db.prepare('SELECT COUNT(*) c FROM curriculum_items ci WHERE ci.curriculum_id=?').get(p.id).c,
    })),
  };
  const sectionE = {
    subjects: db.prepare('SELECT COUNT(*) c FROM subjects').get().c,
    positions: db.prepare('SELECT COUNT(*) c FROM positions').get().c,
    registers: db.prepare('SELECT COUNT(*) c FROM document_registers').get().c,
    forms: db.prepare('SELECT COUNT(DISTINCT form) c FROM classes WHERE year_id=?').get(yearId).c,
  };
  return { inst, year, sectionA, sectionB, sectionC, sectionD, sectionE };
}

function validateObrazec(yearId, data) {
  const checks = [];
  const add = (code, section, severity, message, passed) => checks.push({ code, section, severity, message, passed });

  add('A1', 'А. Институция', 'грешка', 'Въведено наименование на институцията', !!data.sectionA.name);
  add('A2', 'А. Институция', 'грешка', 'Въведено населено място', !!data.sectionA.city);
  add('A3', 'А. Институция', 'грешка', 'Въведен директор', !!data.sectionA.director);
  add('A4', 'А. Институция', 'предупреждение', 'Въведен институционален код от НЕИСПУО (не се генерира от системата)', !!data.sectionA.code);
  add('B1', 'Б. Паралелки и групи', 'грешка', 'Създадена поне една паралелка', data.sectionB.classes > 0);
  add('B2', 'Б. Паралелки и групи', 'грешка', 'Всяка паралелка има учебен план', data.sectionB.classes > 0 && data.sectionB.withPlan === data.sectionB.classes);
  add('B3', 'Б. Паралелки и групи', 'грешка', 'Всяка паралелка има класен ръководител', data.sectionB.classes > 0 && data.sectionB.withClassTeacher === data.sectionB.classes);
  add('B4', 'Б. Паралелки и групи', 'предупреждение', 'Въведени ученици', data.sectionB.students > 0);
  add('C1', 'В. Персонал', 'грешка', 'Въведен поне един педагогически специалист', data.sectionC.pedagogical > 0);
  add('C2', 'В. Персонал', 'предупреждение', 'Всички педагогически специалисти имат ПКС', data.sectionC.pedagogical > 0 && data.sectionC.withPKS >= data.sectionC.pedagogical);
  add('C3', 'В. Персонал', 'предупреждение', 'Въведена преподавателска заетост', data.sectionC.weeklyHours > 0);
  add('D1', 'Г. Учебен план', 'грешка', 'Създаден поне един училищен учебен план', data.sectionD.plans > 0);
  add('D2', 'Г. Учебен план', 'грешка', 'Учебните планове съдържат предмети', data.sectionD.items.some((i) => i.subjects > 0));
  add('E1', 'Д. Номенклатури', 'предупреждение', 'Попълнени номенклатури (предмети, длъжности, регистри)', data.sectionE.subjects > 0 && data.sectionE.positions > 0);

  const errors = checks.filter((c) => !c.passed && c.severity === 'грешка').length;
  const warnings = checks.filter((c) => !c.passed && c.severity === 'предупреждение').length;
  return { checks, errors, warnings };
}

router.get('/obrazec1', auth.requirePermission('obrazec1'), (req, res) => {
  const yearId = Number(req.query.year_id) || (currentYear() || {}).id;
  if (!yearId) return res.status(400).json({ error: 'Няма учебна година.' });
  const data = computeObrazec(yearId);
  const validation = validateObrazec(yearId, data);
  let record = db.prepare('SELECT * FROM obrazec1 WHERE year_id=?').get(yearId);
  if (!record) {
    const info = db.prepare("INSERT INTO obrazec1 (year_id, status) VALUES (?, 'чернова')").run(yearId);
    record = db.prepare('SELECT * FROM obrazec1 WHERE id=?').get(info.lastInsertRowid);
  }
  const history = db
    .prepare(
      `SELECT a.at, a.username, a.action, a.details FROM audit_log a
       WHERE a.entity='obrazec1' AND a.entity_id=? ORDER BY a.id DESC LIMIT 20`
    )
    .all(String(record.id));
  res.json({ record, data, validation, history, years: db.prepare('SELECT * FROM academic_years ORDER BY name DESC').all() });
});

router.post('/obrazec1/:id/action', auth.requirePermission('obrazec1', 'write'), (req, res) => {
  const { action } = req.body || {};
  const record = db.prepare('SELECT * FROM obrazec1 WHERE id=?').get(req.params.id);
  if (!record) return res.status(404).json({ error: 'Не е намерен.' });

  if (action === 'validate') {
    const data = computeObrazec(record.year_id);
    const validation = validateObrazec(record.year_id, data);
    db.prepare('DELETE FROM obrazec1_checks WHERE obrazec1_id=?').run(record.id);
    const ins = db.prepare(
      'INSERT INTO obrazec1_checks (obrazec1_id, code, section, severity, message, passed) VALUES (?,?,?,?,?,?)'
    );
    validation.checks.forEach((c) => ins.run(record.id, c.code, c.section, c.severity, c.message, c.passed ? 1 : 0));
    audit(req, 'validate', 'obrazec1', record.id, { errors: validation.errors, warnings: validation.warnings });
    return res.json({ ok: true, validation });
  }

  if (action === 'submit') {
    const data = computeObrazec(record.year_id);
    const validation = validateObrazec(record.year_id, data);
    if (validation.errors > 0) {
      return res.status(400).json({
        error: `Списък-образец № 1 не може да бъде подаден: ${validation.errors} критични грешки. Коригирайте данните.`,
        validation,
      });
    }
    db.prepare(
      "UPDATE obrazec1 SET status='подаден', submitted_at=datetime('now','localtime'), submitted_by=?, updated_at=datetime('now','localtime') WHERE id=?"
    ).run(req.user.id, record.id);
    audit(req, 'approve', 'obrazec1', record.id, { action: 'submit' });
    return res.json({ ok: true });
  }

  if (action === 'approve') {
    if (req.user.role !== 'director') return res.status(403).json({ error: 'Утвърждаването е в правомощията на директора.' });
    db.prepare(
      "UPDATE obrazec1 SET status='утвърден', approved_at=datetime('now','localtime'), approved_by=?, updated_at=datetime('now','localtime') WHERE id=?"
    ).run(req.user.full_name, record.id);
    audit(req, 'approve', 'obrazec1', record.id, { action: 'approve' });
    return res.json({ ok: true });
  }

  if (action === 'reopen') {
    db.prepare(
      "UPDATE obrazec1 SET status='чернова', submitted_at=NULL, approved_at=NULL, updated_at=datetime('now','localtime') WHERE id=?"
    ).run(record.id);
    audit(req, 'update', 'obrazec1', record.id, { action: 'reopen' });
    return res.json({ ok: true });
  }

  res.status(400).json({ error: 'Непознато действие.' });
});

// =============================================================== контрол на директора
router.get('/control', auth.requirePermission('control'), (req, res) => {
  const year = currentYear();
  if (!year) return res.json({ empty: true });
  const yearId = year.id;

  const obrazec = db.prepare('SELECT * FROM obrazec1 WHERE year_id=?').get(yearId);
  const data = computeObrazec(yearId);
  const validation = validateObrazec(yearId, data);

  const noTopics = db
    .prepare("SELECT COUNT(*) c FROM lessons WHERE (topic IS NULL OR TRIM(topic)='')")
    .get().c;

  const classesNoSchedule = db
    .prepare('SELECT c.id, c.name FROM classes c WHERE c.year_id=? AND (SELECT COUNT(*) FROM schedule_slots s WHERE s.class_id=c.id)=0')
    .all(yearId);

  const studentsNoGrades = db
    .prepare(
      `SELECT s.id, (s.first_name || ' ' || s.last_name) AS name, c.name AS class_name
       FROM students s JOIN classes c ON c.id=s.class_id
       WHERE c.year_id=? AND s.status='записан'
         AND (SELECT COUNT(*) FROM grades g WHERE g.student_id=s.id)=0 LIMIT 20`
    )
    .all(yearId);

  const unprocessedAbsences = db
    .prepare("SELECT COUNT(*) c FROM absences WHERE kind='неизвинено' AND (document_no IS NULL OR document_no='')")
    .get().c;

  const teacherActivity = db
    .prepare(
      `SELECT (st.first_name || ' ' || st.last_name) AS name,
              (SELECT COUNT(*) FROM schedule_slots ss WHERE ss.teacher_id=st.id) AS scheduled,
              (SELECT COUNT(*) FROM lessons l WHERE l.teacher_id=st.id AND l.date >= date('now','-30 day')) AS lessons_30d,
              (SELECT COUNT(*) FROM grades g WHERE g.teacher_id=st.id AND g.date >= date('now','-30 day')) AS grades_30d
       FROM staff st WHERE st.category='педагогически' AND st.status='активен' ORDER BY lessons_30d ASC`
    )
    .all();

  const docsThisYear = db.prepare("SELECT COUNT(*) c FROM documents WHERE substr(date,1,4)=?").get(today().slice(0, 4)).c;

  const deadlines = db
    .prepare('SELECT name, start_date, end_date FROM terms WHERE year_id=? ORDER BY start_date')
    .all(yearId)
    .flatMap((t) => [
      { title: `Начало на ${t.name}`, date: t.start_date, kind: 'срок' },
      { title: `Край на ${t.name}`, date: t.end_date, kind: 'срок' },
    ])
    .filter((d) => d.date)
    .sort((a, b) => (a.date > b.date ? 1 : -1));

  const scheduleConflicts = db
    .prepare(
      `SELECT teacher_id, day_of_week, period_no, COUNT(*) c FROM schedule_slots
       WHERE teacher_id IS NOT NULL GROUP BY teacher_id, day_of_week, period_no HAVING c > 1`
    )
    .all();

  res.json({
    year,
    obrazec: obrazec || null,
    obrazecValidation: validation,
    noTopics,
    classesNoSchedule,
    studentsNoGrades,
    unprocessedAbsences,
    teacherActivity,
    docsThisYear,
    deadlines,
    scheduleConflicts,
    byClass: data.sectionB.items,
  });
});

// =============================================================== портал (родител/ученик)
router.get('/portal', auth.requirePermission('portal'), (req, res) => {
  const user = req.user;
  let children = [];

  if (user.role === 'parent' && user.parent_id) {
    children = db
      .prepare(
        `SELECT s.*, c.name AS class_name FROM student_parents sp
         JOIN students s ON s.id = sp.student_id LEFT JOIN classes c ON c.id = s.class_id
         WHERE sp.parent_id = ?`
      )
      .all(user.parent_id);
  } else if (user.role === 'student' && user.student_id) {
    children = db
      .prepare('SELECT s.*, c.name AS class_name FROM students s LEFT JOIN classes c ON c.id=s.class_id WHERE s.id = ?')
      .all(user.student_id);
  } else if (['director', 'class_teacher', 'sysadmin'].includes(user.role)) {
    // за демонстрация на портала от служител – първите трима ученици
    children = db
      .prepare('SELECT s.*, c.name AS class_name FROM students s LEFT JOIN classes c ON c.id=s.class_id WHERE s.status=\'записан\' LIMIT 3')
      .all();
  }

  const payload = children.map((child) => {
    const grades = db
      .prepare(
        `SELECT g.*, sub.name AS subject_name FROM grades g LEFT JOIN subjects sub ON sub.id=g.subject_id
         WHERE g.student_id=? ORDER BY g.date DESC LIMIT 40`
      )
      .all(child.id);
    const absences = db
      .prepare('SELECT a.*, sub.name AS subject_name FROM absences a LEFT JOIN subjects sub ON sub.id=a.subject_id WHERE a.student_id=? ORDER BY a.date DESC LIMIT 40')
      .all(child.id);
    const remarks = db
      .prepare('SELECT * FROM remarks WHERE student_id=? ORDER BY date DESC LIMIT 10')
      .all(child.id);
    const homework = child.class_id
      ? db
          .prepare(
            `SELECT h.*, sub.name AS subject_name FROM homework h LEFT JOIN subjects sub ON sub.id=h.subject_id
             WHERE h.class_id=? ORDER BY COALESCE(h.due_date, h.assigned_date) DESC LIMIT 15`
          )
          .all(child.class_id)
      : [];
    const schedule = child.class_id
      ? db
          .prepare(
            `SELECT ss.day_of_week, ss.period_no, sub.name AS subject, ss.room,
                    (st.first_name || ' ' || st.last_name) AS teacher
             FROM schedule_slots ss LEFT JOIN subjects sub ON sub.id=ss.subject_id
             LEFT JOIN staff st ON st.id=ss.teacher_id
             WHERE ss.class_id=? ORDER BY ss.day_of_week, ss.period_no`
          )
          .all(child.class_id)
      : [];
    const messages = db
      .prepare(
        `SELECT m.*, u.full_name AS from_name FROM messages m LEFT JOIN users u ON u.id=m.from_user_id
         WHERE m.student_id=? OR m.to_user_id=? ORDER BY m.id DESC LIMIT 10`
      )
      .all(child.id, user.id);
    const summary = {
      avg: num(db.prepare('SELECT ROUND(AVG(value),2) a FROM grades WHERE student_id=? AND value IS NOT NULL').get(child.id).a),
      excused: db.prepare("SELECT COUNT(*) c FROM absences WHERE student_id=? AND kind='извинено'").get(child.id).c,
      unexcused: db.prepare("SELECT COUNT(*) c FROM absences WHERE student_id=? AND kind='неизвинено'").get(child.id).c,
    };
    return { student: child, grades, absences, remarks, homework, schedule, messages, summary };
  });

  res.json({ children: payload, notices: db.prepare('SELECT * FROM system_notices WHERE active=1 ORDER BY id DESC LIMIT 5').all() });
});

// =============================================================== нова учебна година
router.post('/year/rollover', auth.requirePermission('year_rollover', 'write'), (req, res) => {
  const { name, start_date, end_date, copy_classes } = req.body || {};
  if (!name || !start_date || !end_date) {
    return res.status(400).json({ error: 'Въведете наименование и граници на учебната година.' });
  }
  if (db.prepare('SELECT id FROM academic_years WHERE name=?').get(name)) {
    return res.status(400).json({ error: 'Учебна година с това наименование вече съществува.' });
  }
  const old = currentYear();
  const result = db.transaction(() => {
    if (old) db.prepare("UPDATE academic_years SET is_current=0, status='приключена' WHERE id=?").run(old.id);
    const info = db
      .prepare('INSERT INTO academic_years (name, start_date, end_date, status, is_current) VALUES (?,?,?,?,1)')
      .run(name, start_date, end_date, 'активна');
    const newId = info.lastInsertRowid;
    // срокове
    db.prepare('INSERT INTO terms (year_id, name, start_date, end_date) VALUES (?,?,?,?)').run(
      newId, 'I срок', start_date, `${Number(String(start_date).slice(0, 4)) + 1}-01-31`
    );
    db.prepare('INSERT INTO terms (year_id, name, start_date, end_date) VALUES (?,?,?,?)').run(
      newId, 'II срок', `${Number(String(start_date).slice(0, 4)) + 1}-02-01`, end_date
    );
    if (copy_classes && old) {
      const classes = db.prepare('SELECT * FROM classes WHERE year_id=?').all(old.id);
      const ins = db.prepare(
        `INSERT INTO classes (year_id, grade, letter, name, kind, form, profile, class_teacher_id, room, status)
         VALUES (?,?,?,?,?,?,?,NULL,?, 'активна')`
      );
      classes.forEach((c) => {
        const g = Math.min(c.grade + 1, 12);
        ins.run(newId, g, c.letter, `${g}${c.letter}`, c.kind, c.form, c.profile, c.room);
      });
    }
    if (old) db.prepare("UPDATE academic_years SET status='архив' WHERE id=? AND status='приключена'").run(old.id);
    return newId;
  })();

  audit(req, 'create', 'academic_years', result, { name, rollover: true });
  res.json({ ok: true, year_id: result });
});

// =============================================================== демо данни
router.post('/admin/purge-demo', auth.requireRole('director', 'sysadmin'), (req, res) => {
  const students = db.prepare('SELECT id FROM students WHERE is_demo=1').all().map((r) => r.id);
  const staff = db.prepare('SELECT id FROM staff WHERE is_demo=1').all().map((r) => r.id);
  const tx = db.transaction(() => {
    students.forEach((id) => db.prepare('DELETE FROM students WHERE id=?').run(id));
    staff.forEach((id) => db.prepare('DELETE FROM staff WHERE id=?').run(id));
  });
  tx();
  audit(req, 'delete', 'demo_data', null, { students: students.length, staff: staff.length });
  res.json({ ok: true, removed_students: students.length, removed_staff: staff.length });
});

// Пълно резервно копие на базата – само системен администратор.
// Важно при хостинг без постоянен диск: копието се изтегля и се пази локално.
router.get('/admin/backup', auth.requireRole('sysadmin'), async (req, res) => {
  const os = require('os');
  const path = require('path');
  const target = path.join(os.tmpdir(), `neispuo-backup-${Date.now()}.db`);
  const name = `neispuo-${today()}.db`;
  try {
    await db.backup(target);
    audit(req, 'export', 'database', null, { file: name });
    res.download(target, name);
  } catch (e) {
    console.error('backup failed', e);
    res.status(500).json({ error: 'Резервното копие не може да бъде създадено.' });
  }
});

// Масово създаване на дневници („Създай дневници“) – по логиката от обучаващите
// видеа на МОН: избират се класове от таблица и се създават паралелки наведнъж.
router.post('/classes/bulk', auth.requirePermission('classes', 'write'), (req, res) => {
  const y = currentYear();
  if (!y) return res.status(400).json({ error: 'Няма активна учебна година.' });
  const rows = Array.isArray(req.body && req.body.rows) ? req.body.rows : [];
  // frontend-ът изпраща само избраните редове; поддържаме и изричен флаг selected
  const selected = rows.filter((r) => r && Number(r.grade)
    && (!('selected' in r) || r.selected === true || r.selected === 'true' || r.selected === 1));
  if (!selected.length) return res.status(400).json({ error: 'Не е избран нито един клас.' });

  const ins = db.prepare(`INSERT OR IGNORE INTO classes
    (year_id, grade, letter, name, kind, form, profile, shift_id, plan_id,
     profession_id, specialty_id, qualification_level, status)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,'активна')`);
  const created = [];
  const skipped = [];
  const tx = db.transaction(() => {
    selected.forEach((r) => {
      const grade = Number(r.grade);
      const letter = String(r.letter || '').trim() || 'А';
      const name = String(r.name || '').trim() || `${grade}${letter}`;
      const info = ins.run(
        y.id, grade, letter, name,
        String(r.kind || 'общообразователна'),
        String(r.form || 'дневна'),
        r.profile ? String(r.profile) : null,
        r.shift_id ? Number(r.shift_id) : null,
        r.plan_id ? Number(r.plan_id) : null,
        r.profession_id ? Number(r.profession_id) : null,
        r.specialty_id ? Number(r.specialty_id) : null,
        r.qualification_level ? Number(r.qualification_level) : null,
      );
      if (info.changes) created.push({ grade, letter, name });
      else skipped.push({ grade, letter, name, reason: 'вече съществува' });
    });
  });
  tx();
  audit(req, 'create', 'classes_bulk', null, { created: created.length, skipped: skipped.length });
  res.json({ ok: true, created, skipped });
});

router.get('/audit', auth.requirePermission('audit_log'), (req, res) => {
  const rows = db.prepare('SELECT * FROM audit_log ORDER BY id DESC LIMIT 300').all();
  res.json(rows);
});

module.exports = router;
