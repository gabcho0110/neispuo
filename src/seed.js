'use strict';

/**
 * Начални данни за системата.
 * ВАЖНО: учениците и част от служителите са ДЕМОНСТРАЦИОННИ (is_demo = 1)
 * и могат да бъдат изтрити от Администрация → „Изчистване на демо данните“.
 * Институционалният код на НЕИСПУО НЕ се попълва – той се въвежда само с
 * действителен код, получен от МОН.
 */

const { init, db } = require('./db');
const { hashPassword } = require('./auth');

init();

const reset = process.argv.includes('--reset');

if (reset) {
  const tables = db
    .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'")
    .all()
    .map((r) => r.name);
  db.pragma('foreign_keys = OFF');
  tables.forEach((t) => db.prepare(`DELETE FROM ${t}`).run());
  db.pragma('foreign_keys = ON');
  console.log('Базата е изчистена.');
} else if (db.prepare('SELECT COUNT(*) c FROM institutions').get().c > 0) {
  console.log('Базата вече съдържа данни. Използвайте „npm run reset“ за пресъздаване.');
  process.exit(0);
}

// --------------------------------------------------------------- генератор
let seed = 20261203;
function rnd() {
  seed |= 0;
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const pick = (arr) => arr[Math.floor(rnd() * arr.length)];
const int = (a, b) => a + Math.floor(rnd() * (b - a + 1));
const iso = (d) => d.toISOString().slice(0, 10);
const addDays = (d, n) => new Date(d.getTime() + n * 86400000);

const TODAY = new Date();
const Y_START = '2026-09-15';
const Y_END = '2027-06-30';

// --------------------------------------------------------------- институция
db.prepare(
  `INSERT INTO institutions (id, name, short_name, kind, code_neispuo, city, region, address, phone, email, website, director, founded_year)
   VALUES (1, ?, ?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, ?)`
).run(
  'ПИГ „Св. Климент Охридски“',
  'ПИГ',
  'образователна институция',
  'София',
  'София-град',
  'гр. София',
  null,
  null,
  null,
  'Радослав Якимов',
  null
);

// --------------------------------------------------------------- учебни години
const yOld = db
  .prepare('INSERT INTO academic_years (name, start_date, end_date, status, is_current) VALUES (?,?,?,?,0)')
  .run('2025/2026', '2025-09-15', '2026-06-30', 'архив').lastInsertRowid;
const yCur = db
  .prepare('INSERT INTO academic_years (name, start_date, end_date, status, is_current) VALUES (?,?,?,?,1)')
  .run('2026/2027', Y_START, Y_END, 'активна').lastInsertRowid;

const termI = db
  .prepare('INSERT INTO terms (year_id, name, start_date, end_date) VALUES (?,?,?,?)')
  .run(yCur, 'I срок', '2026-09-15', '2027-01-31').lastInsertRowid;
const termII = db
  .prepare('INSERT INTO terms (year_id, name, start_date, end_date) VALUES (?,?,?,?)')
  .run(yCur, 'II срок', '2027-02-01', '2027-06-30').lastInsertRowid;
db.prepare('INSERT INTO terms (year_id, name, start_date, end_date) VALUES (?,?,?,?)').run(
  yOld, 'I срок', '2025-09-15', '2026-01-31'
);

const shift1 = db
  .prepare('INSERT INTO shifts (year_id, name, start_time, end_time) VALUES (?,?,?,?)')
  .run(yCur, 'I смяна', '08:00', '13:40').lastInsertRowid;
db.prepare('INSERT INTO shifts (year_id, name, start_time, end_time) VALUES (?,?,?,?)').run(
  yCur, 'II смяна', '13:50', '19:30'
);

[
  ['2026-10-22', 'Есенна ваканция (дни на учредителя)', 'ваканция'],
  ['2026-12-24', 'Коледна ваканция', 'ваканция'],
  ['2026-12-25', 'Рождество Христово', 'празничен'],
  ['2026-12-26', 'Рождество Христово', 'празничен'],
  ['2026-12-31', 'Нова година', 'празничен'],
  ['2027-01-01', 'Нова година', 'празничен'],
  ['2027-03-03', 'Ден на Освобождението на България', 'празничен'],
].forEach(([date, name, kind]) =>
  db.prepare('INSERT INTO non_school_days (year_id, date, name, kind) VALUES (?,?,?,?)').run(yCur, date, name, kind)
);

// --------------------------------------------------------------- номенклатури
const POSITIONS = [
  ['директор', 'педагогически'],
  ['заместник-директор', 'педагогически'],
  ['учител', 'педагогически'],
  ['педагогически съветник', 'педагогически'],
  ['психолог', 'педагогически'],
  ['логопед', 'педагогически'],
  ['ресурсен учител', 'педагогически'],
  ['възпитател', 'педагогически'],
  ['главен счетоводител', 'непедагогически'],
  ['административен секретар', 'непедагогически'],
  ['библиотекар', 'непедагогически'],
  ['медицинска сестра', 'непедагогически'],
];
POSITIONS.forEach(([name, cat]) =>
  db.prepare('INSERT INTO positions (name, category) VALUES (?,?)').run(name, cat)
);

const SUBJECTS = [
  ['БЕЛ', 'Български език и литература', 'общообразователен'],
  ['МАТ', 'Математика', 'общообразователен'],
  ['АЕ', 'Английски език', 'общообразователен'],
  ['ИНФ', 'Информатика', 'общообразователен'],
  ['ИТ', 'Информационни технологии', 'общообразователен'],
  ['ИЦ', 'История и цивилизации', 'общообразователен'],
  ['ГИ', 'География и икономика', 'общообразователен'],
  ['БЗО', 'Биология и здравно образование', 'общообразователен'],
  ['ХООС', 'Химия и опазване на околната среда', 'общообразователен'],
  ['ФА', 'Физика и астрономия', 'общообразователен'],
  ['ФИЛ', 'Философия', 'общообразователен'],
  ['ФВС', 'Физическо възпитание и спорт', 'общообразователен'],
  ['ПП-ИК', 'Профилираща подготовка: Икономика', 'профилиран'],
  ['ПП-ИТ', 'Профилираща подготовка: Информационни технологии', 'профилиран'],
  ['ПРЕД', 'Предприемачество', 'профилиран'],
];
const subjId = {};
SUBJECTS.forEach(([code, name, kind]) => {
  subjId[code] = db
    .prepare('INSERT INTO subjects (code, name, kind) VALUES (?,?,?)')
    .run(code, name, kind).lastInsertRowid;
});

// --------------------------------------------------------------- персонал
const STAFF = [
  ['Радослав', 'Якимов', 'директор', 0, 1, 'магистър', 'IV ПКС', 24, 1, 6],
  ['Мария', 'Петрова', 'заместник-директор', 1, 1, 'магистър', 'III ПКС', 21, 1, 8],
  ['Ивайло', 'Димитров', 'заместник-директор', 1, 0, 'магистър', 'IV ПКС', 18, 1, 4],
  ['Елена', 'Стоянова', 'учител', 1, 1, 'магистър', 'II ПКС', 16, 1, 18],
  ['Николай', 'Георгиев', 'учител', 1, 1, 'магистър', 'III ПКС', 14, 1, 20],
  ['Силвия', 'Иванова', 'учител', 1, 1, 'бакалавър', 'IV ПКС', 10, 1, 16],
  ['Петър', 'Тодоров', 'учител', 1, 1, 'магистър', 'II ПКС', 9, 1, 18],
  ['Десислава', 'Колева', 'учител', 1, 1, 'магистър', 'III ПКС', 12, 1, 16],
  ['Георги', 'Ангелов', 'учител', 1, 1, 'бакалавър', 'IV ПКС', 8, 1, 18],
  ['Виктория', 'Маринова', 'педагогически съветник', 1, 1, 'магистър', 'III ПКС', 7, 1, 8],
  ['Цветанка', 'Николова', 'главен счетоводител', 1, 0, 'магистър', '', 15, 1, 0],
  ['Любка', 'Христова', 'административен секретар', 1, 0, 'бакалавър', '', 11, 1, 0],
];
const staffId = [];
STAFF.forEach(([fn, ln, position, isDemo, isTeacher, degree, pks, exp, rate, hours]) => {
  const id = db
    .prepare(
      `INSERT INTO staff (first_name, last_name, position, category, degree, pks, experience_years, rate, weekly_hours,
        hire_date, status, is_teacher, is_demo, qualification)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`
    )
    .run(
      fn, ln, position,
      position === 'главен счетоводител' || position === 'административен секретар' ? 'непедагогически' : 'педагогически',
      degree, pks, exp, rate, hours,
      `20${10 + int(0, 9)}-09-01`, 'активен', isTeacher, isDemo,
      position === 'учител' ? 'професионална квалификация по предмета' : ''
    ).lastInsertRowid;
  staffId.push(id);
  if (isTeacher) {
    db.prepare(
      'INSERT INTO staff_qualifications (staff_id, kind, name, institution, credits, date_from, date_to) VALUES (?,?,?,?,?,?,?)'
    ).run(id, 'квалификационен курс', `Обучение по ${pick(['дигитални компетентности', ' formative assessment', 'иновативни методи'])}`, 'ДИУУ – София', int(1, 3), '2025-03-10', '2025-03-14');
  }
});

// --------------------------------------------------------------- паралелки
const CLASS_DEFS = [
  [8, 'А', 'хуманитарни науки'],
  [8, 'Б', 'природни науки'],
  [9, 'А', 'информационни технологии'],
  [10, 'А', 'икономика'],
  [11, 'А', 'природни науки'],
  [12, 'А', 'хуманитарни науки'],
];

const planFor = (grade) => {
  const id = db
    .prepare(
      'INSERT INTO curricula (year_id, grade, kind, name, approved_by, approved_at, status) VALUES (?,?,?,?,?,?,?)'
    )
    .run(yCur, grade, 'училищен', `Училищен учебен план – ${grade} клас, 2026/2027`, 'Директор', '2026-07-15', 'действащ')
    .lastInsertRowid;
  const core = ['БЕЛ', 'МАТ', 'АЕ', 'ИНФ', 'ИЦ', 'ГИ', 'БЗО', 'ХООС', 'ФА', 'ФИЛ', 'ФВС'];
  core.forEach((code, i) => {
    db.prepare(
      'INSERT INTO curriculum_items (curriculum_id, subject_id, section, weekly_hours, annual_hours, weeks) VALUES (?,?,?,?,?,?)'
    ).run(id, subjId[code], 'задължителни', [4, 4, 3, 2, 2, 2, 2, 2, 2, 2, 2][i], [4, 4, 3, 2, 2, 2, 2, 2, 2, 2, 2][i] * 34, 34);
  });
  db.prepare(
    'INSERT INTO curriculum_items (curriculum_id, subject_id, section, weekly_hours, annual_hours, weeks) VALUES (?,?,?,?,?,?)'
  ).run(id, subjId[grade >= 10 ? 'ПП-ИК' : 'ПП-ИТ'], 'профилирани', 4, 136, 34);
  return id;
};

const classes = {};
CLASS_DEFS.forEach(([grade, letter, profile], idx) => {
  const plan = planFor(grade);
  const id = db
    .prepare(
      `INSERT INTO classes (year_id, grade, letter, name, kind, form, profile, shift_id, plan_id, class_teacher_id, room, status)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`
    )
    .run(yCur, grade, letter, `${grade}${letter}`, 'профилирана', 'дневна', profile, shift1, plan, staffId[3 + (idx % 6)], `${100 + idx}`, 'активна')
    .lastInsertRowid;
  classes[`${grade}${letter}`] = id;
});

// --------------------------------------------------------------- учебни планове за предходната година (за сравнение)
const oldPlan = db
  .prepare('INSERT INTO curricula (year_id, grade, kind, name, approved_by, approved_at, status) VALUES (?,?,?,?,?,?,?)')
  .run(yOld, 11, 'училищен', 'Училищен учебен план – 11 клас, 2025/2026', 'Директор', '2025-07-10', 'архив')
  .lastInsertRowid;
db.prepare(
  'INSERT INTO curriculum_items (curriculum_id, subject_id, section, weekly_hours, annual_hours, weeks) VALUES (?,?,?,?,?,?)'
).run(oldPlan, subjId['МАТ'], 'задължителни', 4, 136, 34);
db.prepare(
  'INSERT INTO classes (year_id, grade, letter, name, kind, form, profile, shift_id, plan_id, class_teacher_id, room) VALUES (?,?,?,?,?,?,?,?,?,?,?)'
).run(yOld, 11, 'А', '11А', 'профилирана', 'дневна', 'природни науки', null, oldPlan, staffId[4], '201');

// --------------------------------------------------------------- ученици
const FIRST_M = ['Александър', 'Борис', 'Виктор', 'Георги', 'Даниел', 'Иван', 'Кристиян', 'Мартин', 'Николай', 'Симеон', 'Тодор', 'Филип'];
const FIRST_F = ['Ана', 'Виктория', 'Габриела', 'Десислава', 'Елена', 'Ивана', 'Калина', 'Мария', 'Ния', 'Преслава', 'Симона', 'Яна'];
const LAST = ['Атанасова', 'Борисов', 'Василева', 'Георгиев', 'Димитрова', 'Иванов', 'Колева', 'Мартинов', 'Николова', 'Петров', 'Стоянова', 'Тодорова', 'Христов', 'Цанева'];

const allStudents = [];
Object.entries(classes).forEach(([cls, classId], ci) => {
  const count = 5;
  for (let i = 0; i < count; i++) {
    const isMale = rnd() > 0.5;
    const first = isMale ? pick(FIRST_M) : pick(FIRST_F);
    const last = pick(LAST);
    const hasSop = rnd() < 0.08 ? 1 : 0;
    const id = db
      .prepare(
        `INSERT INTO students (lon, first_name, middle_name, last_name, gender, birth_date, birth_place, nationality, citizenship,
          address, phone, email, class_id, form, status, enrollment_date, has_sop, resource_support, scholarship, is_demo, note)
         VALUES (NULL,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,1,?)`
      )
      .run(
        first, `${isMale ? 'Иванов' : 'Иванова'}`, last,
        isMale ? 'мъж' : 'жена',
        `${2011 - Math.floor(ci / 2)}-${String(int(1, 12)).padStart(2, '0')}-${String(int(1, 28)).padStart(2, '0')}`,
        'София', 'българска', 'българско',
        `гр. София, ул. „Демо“ ${int(1, 120)}`, null, null,
        classId, 'дневна', 'записан', '2026-09-15', hasSop, hasSop, rnd() < 0.15 ? 1 : 0,
        'Демонстрационен запис'
      ).lastInsertRowid;
    allStudents.push({ id, classId, first, last, isMale });
    db.prepare(
      'INSERT INTO student_history (student_id, year_id, class_id, form, action, from_date, note) VALUES (?,?,?,?,?,?,?)'
    ).run(id, yCur, classId, 'дневна', 'записване', '2026-09-15', 'Записване в 8 клас по установения ред (демо).');
  }
});

// родители
const parentIds = [];
allStudents.forEach((s) => {
  const pid = db
    .prepare('INSERT INTO parents (first_name, last_name, phone, email) VALUES (?,?,?,?)')
    .run(
      s.isMale ? pick(FIRST_F) : pick(FIRST_M),
      s.last,
      `08${int(8, 9)}${int(1000000, 9999999)}`,
      `parent${parentIds.length + 1}@example.com`
    ).lastInsertRowid;
  parentIds.push(pid);
  db.prepare('INSERT INTO student_parents (student_id, parent_id, relation, is_guardian, primary_contact) VALUES (?,?,?,?,?)').run(
    s.id, pid, s.isMale ? 'майка' : 'баща', 0, 1
  );
});

// --------------------------------------------------------------- разписание
const TEACHER_OF = {
  'Български език и литература': staffId[3],
  'Математика': staffId[4],
  'Английски език': staffId[5],
  'Информатика': staffId[6],
  'История и цивилизации': staffId[7],
  'Физическо възпитание и спорт': staffId[8],
};
const teacherFor = (subjectName) => TEACHER_OF[subjectName] || staffId[3];

const busy = new Set();
const insertSlot = db.prepare(
  'INSERT INTO schedule_slots (year_id, term_id, class_id, subject_id, teacher_id, day_of_week, period_no, room, kind) VALUES (?,?,?,?,?,?,?,?,?)'
);

Object.entries(classes).forEach(([cls, classId], ci) => {
  const rotation = ['БЕЛ', 'МАТ', 'АЕ', 'ИНФ', 'ИЦ', 'ФИЛ', 'ФВС', 'ГИ', 'БЗО'];
  let k = ci;
  for (let day = 1; day <= 5; day++) {
    for (let period = 1; period <= 5; period++) {
      let attempts = 0;
      let placed = false;
      while (attempts < rotation.length && !placed) {
        const code = rotation[(k + attempts) % rotation.length];
        const subject = SUBJECTS.find((s) => s[0] === code);
        const teacher = teacherFor(subject[1]);
        const key = `${teacher}-${day}-${period}`;
        if (!busy.has(key)) {
          busy.add(key);
          insertSlot.run(yCur, termI, classId, subjId[code], teacher, day, period, `${100 + ci}`, 'редовен');
          k++;
          placed = true;
        }
        attempts++;
      }
    }
  }
});

// --------------------------------------------------------------- уроци, оценки, отсъствия
const TOPICS = {
  БЕЛ: ['Христо Ботев – „На прощаване“', 'Синтаксис: сложно съчинено изречение', 'Алеко Константинов – „Бай Ганьо“'],
  МАТ: ['Квадратни уравнения', 'Теорема на Талес', 'Линейни неравенства', 'Функции и графики'],
  АЕ: ['Present Perfect Tense', 'Reading comprehension: technology', 'Writing an opinion essay'],
  ИНФ: ['Алгоритми за сортиране', 'Работа с масиви', 'Основи на обектно-ориентираното програмиране'],
  ИЦ: ['Българското възраждане', 'Първата световна война', 'Съединението на България'],
  ФИЛ: ['Съзнание и познание', 'Етика и морал', 'Философия на XX век'],
  ФВС: ['Баскетбол – техника на водене', 'Лека атлетика – бягане на 60 м'],
  ГИ: ['Природни ресурси на България', 'Икономически райони'],
  БЗО: ['Клетката – строеж и функции', 'Храносмилателна система'],
};

const lessonIns = db.prepare(
  `INSERT INTO lessons (date, year_id, term_id, class_id, subject_id, teacher_id, period_no, topic, homework, kind, created_by)
   VALUES (?,?,?,?,?,?,?,?,?,?,NULL)`
);
const gradeIns = db.prepare(
  `INSERT INTO grades (student_id, subject_id, class_id, year_id, term_id, value, kind, date, teacher_id, created_by)
   VALUES (?,?,?,?,?,?,?,?,?,NULL)`
);
const absenceIns = db.prepare(
  'INSERT INTO absences (student_id, date, subject_id, class_id, year_id, kind, reason, document_no) VALUES (?,?,?,?,?,?,?,?)'
);

const studentsByClass = {};
allStudents.forEach((s) => {
  (studentsByClass[s.classId] = studentsByClass[s.classId] || []).push(s);
});

// последните 25 учебни дни
const schoolDays = [];
let d = new Date(TODAY);
while (schoolDays.length < 25) {
  const dow = d.getDay();
  if (dow !== 0 && dow !== 6) schoolDays.push(iso(d));
  d = addDays(d, -1);
}

Object.entries(classes).forEach(([cls, classId]) => {
  schoolDays.forEach((date, di) => {
    const codes = ['БЕЛ', 'МАТ', 'АЕ', 'ИНФ', 'ИЦ'];
    for (let p = 0; p < 2; p++) {
      const code = codes[(di + p) % codes.length];
      const subject = SUBJECTS.find((s) => s[0] === code);
      const noTopic = rnd() < 0.12;
      const lessonId = lessonIns.run(
        date, yCur, termI, classId, subjId[code], teacherFor(subject[1]), p + 1,
        noTopic ? null : pick(TOPICS[code] || ['Тема на урока']),
        rnd() < 0.3 ? 'Упражнение от учебника' : null,
        'редовен'
      ).lastInsertRowid;

      (studentsByClass[classId] || []).forEach((st) => {
        // оценки
        if (rnd() < 0.16) {
          const value = pick([2, 3, 3, 4, 4, 5, 5, 5, 6, 6]);
          gradeIns.run(st.id, subjId[code], classId, yCur, termI, value, 'текуща', date, teacherFor(subject[1]));
        }
        // отсъствия
        if (rnd() < 0.05) {
          const kind = rnd() < 0.55 ? 'извинено' : rnd() < 0.85 ? 'неизвинено' : 'закъснение';
          absenceIns.run(
            st.id, date, subjId[code], classId, yCur, kind,
            kind === 'извинено' ? pick(['медицинска бележка', 'семейни причини']) : null,
            kind === 'извинено' ? `МБ-${int(100, 999)}` : null
          );
        }
      });
    }
  });
});

// срочни оценки по БЕЛ и МАТ
Object.entries(classes).forEach(([cls, classId]) => {
  (studentsByClass[classId] || []).forEach((st) => {
    ['БЕЛ', 'МАТ'].forEach((code) => {
      gradeIns.run(st.id, subjId[code], classId, yCur, termI, pick([3, 4, 4, 5, 5, 5, 6]), 'срочна', '2027-01-28', teacherFor(SUBJECTS.find((s) => s[0] === code)[1]));
    });
  });
});

// домашни, контролни, отзиви
Object.entries(classes).forEach(([cls, classId]) => {
  db.prepare('INSERT INTO homework (class_id, subject_id, text, assigned_date, due_date, teacher_id) VALUES (?,?,?,?,?,?)').run(
    classId, subjId['МАТ'], 'Задачи 1–8 от сборника, стр. 42', iso(addDays(TODAY, -2)), iso(addDays(TODAY, 2)), staffId[4]
  );
  db.prepare('INSERT INTO assessments (year_id, term_id, class_id, subject_id, teacher_id, kind, date, title) VALUES (?,?,?,?,?,?,?,?)').run(
    yCur, termI, classId, subjId['БЕЛ'], staffId[3], 'контролна', iso(addDays(TODAY, 5)), 'Контролна работа – литература на Възраждането'
  );
});

allStudents.slice(0, 8).forEach((st, i) => {
  db.prepare('INSERT INTO remarks (student_id, kind, text, date, author_id) VALUES (?,?,?,?,?)').run(
    st.id, i % 3 === 0 ? 'похвала' : i % 3 === 1 ? 'отзив' : 'забележка',
    i % 3 === 0 ? 'Отлично представяне в час и активна работа.' : i % 3 === 1 ? 'Показва напредък в устните отговори.' : 'Нередовно изпълнение на домашните работи.',
    iso(addDays(TODAY, -int(1, 20))), staffId[3]
  );
});

// --------------------------------------------------------------- документи
const REGISTERS = [
  ['ЗП', 'Регистър на заповедите', '10 години'],
  ['ПР', 'Регистър на протоколите', '10 години'],
  ['УД', 'Регистър на удостоверенията', '50 години'],
  ['СБ', 'Регистър на служебните бележки', '5 години'],
  ['ДУК', 'Регистър на дубликатите', '50 години'],
];
const regId = {};
REGISTERS.forEach(([code, name, retention]) => {
  regId[code] = db
    .prepare('INSERT INTO document_registers (code, name, retention) VALUES (?,?,?)')
    .run(code, name, retention).lastInsertRowid;
  db.prepare('INSERT INTO document_sequences (register_id, last_number, year) VALUES (?,?,?)').run(regId[code], 0, 2026);
});

function addDoc(code, kind, title, date, extra = {}) {
  const seq = db.prepare('SELECT last_number FROM document_sequences WHERE register_id=?').get(regId[code]);
  const n = (seq ? seq.last_number : 0) + 1;
  db.prepare('UPDATE document_sequences SET last_number=?, year=2026 WHERE register_id=?').run(n, regId[code]);
  db.prepare(
    `INSERT INTO documents (register_id, kind, number, date, title, student_id, staff_id, status, archived, note)
     VALUES (?,?,?,?,?,?,?,?,?,?)`
  ).run(regId[code], kind, `${code}-${String(n).padStart(4, '0')}/2026`, date, title, extra.student_id || null, extra.staff_id || null, 'издаден', extra.archived || 0, extra.note || null);
}

addDoc('ЗП', 'заповед', 'Заповед за утвърждаване на училищния учебен план за 2026/2027', '2026-07-15');
addDoc('ЗП', 'заповед', 'Заповед за определяне на класните ръководители', '2026-09-14');
addDoc('ЗП', 'заповед', 'Заповед за разпределение на учебната натовареност', '2026-09-14');
addDoc('ПР', 'протокол', 'Протокол от заседание на педагогическия съвет', '2026-09-10');
addDoc('ПР', 'протокол', 'Протокол от заседание на педагогическия съвет – I срок', '2027-01-25');
allStudents.slice(0, 3).forEach((s, i) =>
  addDoc('УД', 'удостоверение', 'Удостоверение за обучение на ученик', iso(addDays(TODAY, -int(5, 40))), { student_id: s.id })
);
addDoc('СБ', 'служебна бележка', 'Служебна бележка за ученик', iso(addDays(TODAY, -12)), { student_id: allStudents[4].id });

// --------------------------------------------------------------- потребители
const USERS = [
  ['direktor', 'Радослав Якимов', 'director', staffId[0], null, null],
  ['zam-uchebna', 'Мария Петрова', 'deputy_academic', staffId[1], null, null],
  ['zam-asd', 'Ивайло Димитров', 'deputy_admin', staffId[2], null, null],
  ['elena.stoyanova', 'Елена Стоянова', 'class_teacher', staffId[3], null, null],
  ['nikolay.georgiev', 'Николай Георгиев', 'teacher', staffId[4], null, null],
  ['silvia.ivanova', 'Силвия Иванова', 'teacher', staffId[5], null, null],
  ['petar.todorov', 'Петър Тодоров', 'teacher', staffId[6], null, null],
  ['desislava.koleva', 'Десислава Колева', 'teacher', staffId[7], null, null],
  ['viktor.marinova', 'Виктория Маринова', 'counselor', staffId[9], null, null],
  ['cvetanka.nikolova', 'Цветанка Николова', 'accountant', staffId[10], null, null],
  ['admin', 'Любка Христова', 'admin_staff', staffId[11], null, null],
  ['sysadmin', 'Системен администратор', 'sysadmin', null, null, null],
  ['uchenik', 'Александър Демо', 'student', null, allStudents[0].id, null],
  ['roditel', 'Мария Демо', 'parent', null, null, parentIds[0]],
];
const PASSWORDS = {
  direktor: 'Direktor2026!',
  'zam-uchebna': 'ZamUchebna2026!',
  'zam-asd': 'ZamAsd2026!',
  'elena.stoyanova': 'Uchitel2026!',
  'nikolay.georgiev': 'Uchitel2026!',
  'silvia.ivanova': 'Uchitel2026!',
  'petar.todorov': 'Uchitel2026!',
  'desislava.koleva': 'Uchitel2026!',
  'viktor.marinova': 'Psiholog2026!',
  'cvetanka.nikolova': 'Schetovoditel2026!',
  admin: 'Admin2026!',
  sysadmin: 'Sysadmin2026!',
  uchenik: 'Uchenik2026!',
  roditel: 'Roditel2026!',
};
USERS.forEach(([username, full_name, role, staff_id, student_id, parent_id]) => {
  db.prepare(
    `INSERT INTO users (username, password_hash, full_name, role, staff_id, student_id, parent_id, active)
     VALUES (?,?,?,?,?,?,?,1)`
  ).run(username, hashPassword(PASSWORDS[username]), full_name, role, staff_id, student_id, parent_id);
});

db.prepare("UPDATE tickets SET created_by = (SELECT id FROM users WHERE username='direktor') WHERE created_by IS NULL").run();

// --------------------------------------------------------------- образец 1, самооценка, подкрепа, екскурзии, заявки
db.prepare("INSERT INTO obrazec1 (year_id, status) VALUES (?, 'чернова')").run(yCur);

const evalId = db
  .prepare('INSERT INTO self_evaluations (year_id, status, summary, strengths, weaknesses) VALUES (?,?,?,?,?)')
  .run(
    yCur, 'в процес',
    'Институционална самооценка за учебната 2026/2027 година по утвърдените области на оценяване.',
    'Стабилен педагогически екип, добра материална база, активна проектна дейност.',
    'Необходимо е систематизиране на вътрешния контрол и по-активна комуникация с родителите.'
  ).lastInsertRowid;

[
  ['Управление', 'Стратегическо планиране и вътрешен контрол', 'Наличие на актуален стратегически план и график за контрол', 3],
  ['Образователна среда', 'Безопасна и достъпна среда', 'Достъпна архитектурна среда и политика за безопасност', 3],
  ['Педагогически резултати', 'Успеваемост и напредък на учениците', 'Среден успех и динамика спрямо предходната година', 4],
  ['Учебен процес', 'Прилагане на иновативни методи', 'Дял на уроците с интерактивни методи', 3],
  ['Взаимодействие с родители', 'Партньорство с родителите', 'Редовни родителски срещи и обратна връзка', 2],
  ['Квалификация на персонала', 'Непрекъснато професионално развитие', 'Брой квалификационни дейности на учител', 3],
].forEach(([area, criterion, indicator, score]) => {
  db.prepare('INSERT INTO self_eval_criteria (eval_id, area, criterion, indicator, score) VALUES (?,?,?,?,?)').run(
    evalId, area, criterion, indicator, score
  );
});
db.prepare('INSERT INTO improvement_actions (eval_id, measure, responsible_id, deadline, status) VALUES (?,?,?,?,?)').run(
  evalId, 'Въвеждане на график за вътрешен контрол и наблюдение на уроци', staffId[1], '2027-01-31', 'в изпълнение'
);

// подкрепа
allStudents.filter((s) => s.id).slice(0, 2).forEach((st, i) => {
  const plan = db
    .prepare('INSERT INTO support_plans (student_id, year_id, kind, start_date, goals, measures, status) VALUES (?,?,?,?,?,?,?)')
    .run(
      st.id, yCur, i === 0 ? 'допълнителна' : 'обща', '2026-10-01',
      'Преодоляване на обучителни затруднения по математика',
      'Допълнителни консултации два пъти седмично; диференцирани задачи',
      'активен'
    ).lastInsertRowid;
  db.prepare('INSERT INTO support_team (plan_id, staff_id, role) VALUES (?,?,?)').run(plan, staffId[9], 'педагогически съветник');
  db.prepare('INSERT INTO support_team (plan_id, staff_id, role) VALUES (?,?,?)').run(plan, staffId[4], 'учител по математика');
});
db.prepare('INSERT INTO consultations (student_id, staff_id, date, topic, kind) VALUES (?,?,?,?,?)').run(
  allStudents[2].id, staffId[9], iso(addDays(TODAY, -7)), 'Кариерно ориентиране', 'консултация'
);

// екскурзии
db.prepare(
  `INSERT INTO excursions (number, title, class_id, destination, route, date_from, date_to, transport_kind, carrier, carrier_seat,
    leader_id, participants_count, status, submitted_at)
   VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`
).run(
  'ЕК-0001', 'Екскурзия до Велико Търново', classes['10А'], 'Велико Търново',
  'София – Велико Търново – Арбанаси – София', '2027-04-15', '2027-04-17', 'автобус', 'Демо Транс ЕООД', 'София',
  staffId[7], 5, 'очаква одобрение', iso(addDays(TODAY, -3))
);
db.prepare(
  `INSERT INTO excursions (number, title, class_id, destination, date_from, date_to, transport_kind, status)
   VALUES (?,?,?,?,?,?,?,?)`
).run('ЕК-0002', 'Екскурзия до Рилски манастир', classes['11А'], 'Рилски манастир', '2027-05-20', '2027-05-21', 'автобус', 'чернова');

// заявки за поддръжка
db.prepare('INSERT INTO tickets (number, subject, description, category, priority, status, created_by, assigned_to) VALUES (?,?,?,?,?,?,?,?)').run(
  'ЗАЯВКА-0001', 'Грешка при експорт на справка', 'Експортът на справка „Отсъствия по ученици“ не се отваря в Excel.', 'грешка', 'висок', 'в процес', null, staffId[11]
);
db.prepare('INSERT INTO tickets (number, subject, description, category, priority, status, created_by) VALUES (?,?,?,?,?,?,?)').run(
  'ЗАЯВКА-0002', 'Заявка за достъп до дневник', 'Нов учител има нужда от достъп до паралелка 9А.', 'достъп', 'нормален', 'нова', null
);

// FAQ и известия
[
  ['Как се подава Списък-образец № 1?', 'Попълва се в меню „Институция → Списък-образец № 1“, проверява се и се подава от директора или заместник-директора по учебната дейност.', 'Документи'],
  ['Кой може да коригира оценка?', 'Учителят – в рамките на един час след въвеждането. След това – класният ръководител или администратор.', 'Дневник'],
  ['Как се въвежда ЛОН?', 'ЛОН се получава от НЕИСПУО и се въвежда в ученическия профил. Системата не генерира ЛОН.', 'Ученици'],
  ['Как се пренася учебната година?', 'Администрация → Нова учебна година. Данните за паралелките се копират, учениците се разпределят за новия клас.', 'Администрация'],
].forEach(([q, a, c]) => db.prepare('INSERT INTO faq (question, answer, category) VALUES (?,?,?)').run(q, a, c));

db.prepare('INSERT INTO system_notices (title, body) VALUES (?,?)').run(
  'Срок за подаване на Списък-образец № 1',
  'Списъкът-образец № 1 за учебната 2026/2027 година се подава в срок, определен от МОН. Проверете готовността в модул „Контрол на директора“.'
);
db.prepare('INSERT INTO system_notices (title, body) VALUES (?,?)').run(
  'Планирана техническа поддръжка',
  'На 10.12.2026 г. от 20:00 ч. до 22:00 ч. системата няма да бъде достъпна.'
);

// институционален профил (само реално известните данни)
const profileSeed = [
  ['additional', 'status', 'държавна'],
  ['additional', 'financing', 'делегиран бюджет'],
  ['addresses', 'phone_main', ''],
  ['addresses', 'email_main', ''],
  ['leadership', 'director_name', 'Радослав Якимов'],
  ['leadership', 'deputy_academic', 'Мария Петрова'],
  ['leadership', 'deputy_admin', 'Ивайло Димитров'],
  ['leadership', 'chief_accountant', 'Цветанка Николова'],
  ['public_council', 'council_exists', 'да'],
  ['shifts', 'shift_count', '1'],
  ['shifts', 'shift_1_classes', '6'],
  ['staff_numbers', 'teachers_count', '10'],
  ['staff_numbers', 'non_teaching_count', '2'],
  ['staff_numbers', 'total_count', '12'],
];
profileSeed.forEach(([section, field, value]) =>
  db.prepare('INSERT INTO institution_profile (section, field, value) VALUES (?,?,?)').run(section, field, value)
);

const counts = {
  students: db.prepare('SELECT COUNT(*) c FROM students').get().c,
  staff: db.prepare('SELECT COUNT(*) c FROM staff').get().c,
  classes: db.prepare('SELECT COUNT(*) c FROM classes').get().c,
  grades: db.prepare('SELECT COUNT(*) c FROM grades').get().c,
  lessons: db.prepare('SELECT COUNT(*) c FROM lessons').get().c,
  absences: db.prepare('SELECT COUNT(*) c FROM absences').get().c,
  documents: db.prepare('SELECT COUNT(*) c FROM documents').get().c,
  users: db.prepare('SELECT COUNT(*) c FROM users').get().c,
};
console.log('Начални данни:', counts);
console.log('\nДемо достъп:');
Object.entries(PASSWORDS).forEach(([u, p]) => console.log(`  ${u.padEnd(18)} ${p}`));
console.log('');
