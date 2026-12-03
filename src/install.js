'use strict';

/**
 * Начална инсталация на системата – ЧИСТА (без демонстрационни записи).
 *
 * Използва се по два начина:
 *   1. Автоматично при стартиране на сървъра (installIfEmpty) – така публикуваното
 *      копие се вдига самостоятелно, без ръчно пускане на seed команда.
 *   2. Ръчно: `npm run seed` / `npm run reset` (CLI в src/seed.js).
 *
 * Създава се само:
 *   – институционалният профил (ПИГ „Св. Кл. Охридски“, София);
 *   – текущата учебна година със срокове и една смяна;
 *   – номенклатурите: длъжности, учебни предмети, регистри на документите;
 *   – един административен профил: alex4o / Aleks2010$.
 *
 * Не се създават ученици, служители, паралелки, оценки, документи и др.
 * Демонстрационни данни: `npm run seed:demo`.
 *
 * ВАЖНО: институционалният код на НЕИСПУО и ЛОН не се генерират – попълват се
 * само с действителни стойности, получени от МОН.
 */

const { db } = require('./db');
const { hashPassword } = require('./auth');

const ADMIN = {
  username: 'alex4o',
  password: 'Aleks2010$',
  full_name: 'Алекс Тодоров',
  role: 'sysadmin',
};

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
  ['счетоводител', 'непедагогически'],
  ['административен секретар', 'непедагогически'],
  ['библиотекар', 'непедагогически'],
  ['медицинска сестра', 'непедагогически'],
  ['домакин', 'непедагогически'],
];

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
  ['ПРЕД', 'Предприемачество', 'профилиран'],
];

const REGISTERS = [
  ['ЗП', 'Регистър на заповедите'],
  ['ПР', 'Регистър на протоколите'],
  ['УД', 'Регистър на удостоверенията'],
  ['СБ', 'Регистър на служебните бележки'],
  ['ДУК', 'Регистър на дубликатите'],
];

function isInstalled() {
  return db.prepare('SELECT COUNT(*) c FROM institutions').get().c > 0;
}

function counts() {
  const c = (t) => db.prepare(`SELECT COUNT(*) c FROM ${t}`).get().c;
  return {
    institutions: c('institutions'),
    years: c('academic_years'),
    users: c('users'),
    positions: c('positions'),
    subjects: c('subjects'),
    registers: c('document_registers'),
    students: c('students'),
    staff: c('staff'),
  };
}

/** Изпълнява се в една транзакция – или всичко, или нищо. */
const install = db.transaction(() => {
  // ------------------------------------------------------------- институция
  db.prepare(
    `INSERT INTO institutions (id, name, short_name, kind, code_neispuo, city, region, director)
     VALUES (1, ?, ?, ?, NULL, ?, ?, ?)`
  ).run(
    'ПИГ „Св. Климент Охридски“',
    'ПИГ',
    'образователна институция',
    'София',
    'София-град',
    'Радослав Якимов'
  );

  // ------------------------------------------------------------- учебна година
  const yearId = db
    .prepare('INSERT INTO academic_years (name, start_date, end_date, status, is_current) VALUES (?,?,?,?,1)')
    .run('2026/2027', '2026-09-15', '2027-06-30', 'активна').lastInsertRowid;

  db.prepare('INSERT INTO terms (year_id, name, start_date, end_date) VALUES (?,?,?,?)').run(
    yearId, 'I срок', '2026-09-15', '2027-01-31'
  );
  db.prepare('INSERT INTO terms (year_id, name, start_date, end_date) VALUES (?,?,?,?)').run(
    yearId, 'II срок', '2027-02-01', '2027-06-30'
  );
  db.prepare('INSERT INTO shifts (year_id, name, start_time, end_time) VALUES (?,?,?,?)').run(
    yearId, 'I смяна', '08:00', '13:40'
  );

  // ------------------------------------------------------------- номенклатури
  const insPosition = db.prepare('INSERT INTO positions (name, category) VALUES (?,?)');
  POSITIONS.forEach(([name, category]) => insPosition.run(name, category));

  const insSubject = db.prepare('INSERT INTO subjects (code, name, kind) VALUES (?,?,?)');
  SUBJECTS.forEach(([code, name, kind]) => insSubject.run(code, name, kind));

  const insRegister = db.prepare('INSERT INTO document_registers (code, name) VALUES (?,?)');
  const insSeq = db.prepare('INSERT INTO document_sequences (register_id, last_number, year) VALUES (?,0,?)');
  REGISTERS.forEach(([code, name]) => {
    const id = insRegister.run(code, name).lastInsertRowid;
    insSeq.run(id, 2026);
  });

  // ------------------------------------------------------------- администратор
  db.prepare(
    `INSERT INTO users (username, password_hash, full_name, role, active)
     VALUES (?,?,?,?,1)`
  ).run(ADMIN.username, hashPassword(ADMIN.password), ADMIN.full_name, ADMIN.role);

  // ------------------------------------------------------------- профил
  [
    ['leadership', 'director_name', 'Радослав Якимов'],
    ['additional', 'status', 'държавна'],
    ['addresses', 'phone_main', ''],
    ['addresses', 'email_main', ''],
  ].forEach(([section, field, value]) =>
    db.prepare('INSERT INTO institution_profile (section, field, value) VALUES (?,?,?)').run(section, field, value)
  );

  return counts();
});

/** Инсталира само ако базата е празна. Връща null, ако вече има данни. */
function installIfEmpty() {
  if (isInstalled()) return null;
  return install();
}

/** Изтрива всички записи (за `npm run reset`). */
function wipe() {
  const tables = db
    .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'")
    .all()
    .map((r) => r.name);
  db.pragma('foreign_keys = OFF');
  tables.forEach((t) => db.prepare(`DELETE FROM ${t}`).run());
  db.pragma('foreign_keys = ON');
}

module.exports = { ADMIN, install, installIfEmpty, isInstalled, counts, wipe };
