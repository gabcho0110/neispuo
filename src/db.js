'use strict';

const path = require('path');
const fs = require('fs');
const Database = require('better-sqlite3');

// Папка за базата. Ако проектната папка е само за четене (някои хостинги),
// автоматично се използва временна папка, за да стартира приложението.
function writableDir(dir) {
  try {
    fs.mkdirSync(dir, { recursive: true });
    fs.accessSync(dir, fs.constants.W_OK);
    return true;
  } catch (e) {
    return false;
  }
}

let DATA_DIR = process.env.DATA_DIR || path.join(__dirname, '..', 'data');
if (!writableDir(DATA_DIR)) {
  DATA_DIR = path.join(require('os').tmpdir(), 'neispuo-data');
  writableDir(DATA_DIR);
}
const DB_FILE = process.env.DB_FILE || path.join(DATA_DIR, 'neispuo.db');

const db = new Database(DB_FILE);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

const SCHEMA = `
-- ============================================================
-- 1. ИНСТИТУЦИЯ
-- ============================================================
CREATE TABLE IF NOT EXISTS institutions (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  name TEXT NOT NULL,
  short_name TEXT,
  kind TEXT,
  code_neispuo TEXT,              -- попълва се САМО с действителен код от НЕИСПУО
  city TEXT,
  region TEXT,
  address TEXT,
  phone TEXT,
  email TEXT,
  website TEXT,
  director TEXT,
  founded_year INTEGER,
  created_at TEXT DEFAULT (datetime('now','localtime')),
  updated_at TEXT
);

CREATE TABLE IF NOT EXISTS institution_profile (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  section TEXT NOT NULL,
  field TEXT NOT NULL,
  value TEXT,
  updated_at TEXT DEFAULT (datetime('now','localtime')),
  UNIQUE(section, field)
);

CREATE TABLE IF NOT EXISTS academic_years (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE,       -- 2026/2027
  start_date TEXT NOT NULL,
  end_date TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'активна',  -- активна | приключена | архив
  is_current INTEGER NOT NULL DEFAULT 0,
  note TEXT
);

CREATE TABLE IF NOT EXISTS terms (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  year_id INTEGER NOT NULL REFERENCES academic_years(id) ON DELETE CASCADE,
  name TEXT NOT NULL,              -- I срок / II срок
  start_date TEXT,
  end_date TEXT
);

CREATE TABLE IF NOT EXISTS non_school_days (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  year_id INTEGER NOT NULL REFERENCES academic_years(id) ON DELETE CASCADE,
  date TEXT NOT NULL,
  name TEXT NOT NULL,
  kind TEXT DEFAULT 'неучебен',    -- неучебен | празничен | ваканция
  note TEXT
);

CREATE TABLE IF NOT EXISTS shifts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  year_id INTEGER NOT NULL REFERENCES academic_years(id) ON DELETE CASCADE,
  name TEXT NOT NULL,              -- I смяна
  start_time TEXT,
  end_time TEXT
);

-- ============================================================
-- 2. ПОТРЕБИТЕЛИ, СЕСИИ, ОДИТ
-- ============================================================
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  full_name TEXT NOT NULL,
  email TEXT,
  role TEXT NOT NULL,
  staff_id INTEGER REFERENCES staff(id) ON DELETE SET NULL,
  student_id INTEGER REFERENCES students(id) ON DELETE SET NULL,
  parent_id INTEGER REFERENCES parents(id) ON DELETE SET NULL,
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT DEFAULT (datetime('now','localtime')),
  last_login_at TEXT
);

-- Един потребител може да изпълнява няколко роли едновременно
-- (например учител + класен ръководител + администратор на дневник).
CREATE TABLE IF NOT EXISTS user_roles (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role TEXT NOT NULL,
  PRIMARY KEY (user_id, role)
);

CREATE TABLE IF NOT EXISTS sessions (
  token TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TEXT DEFAULT (datetime('now','localtime')),
  expires_at TEXT NOT NULL,
  ip TEXT,
  user_agent TEXT
);

CREATE TABLE IF NOT EXISTS login_history (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER,
  username TEXT,
  at TEXT DEFAULT (datetime('now','localtime')),
  ip TEXT,
  success INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS audit_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  at TEXT DEFAULT (datetime('now','localtime')),
  user_id INTEGER,
  username TEXT,
  action TEXT NOT NULL,            -- create | update | delete | login | export | approve
  entity TEXT NOT NULL,
  entity_id TEXT,
  details TEXT
);

CREATE TABLE IF NOT EXISTS role_delegations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  granted_by INTEGER REFERENCES users(id),
  scope TEXT NOT NULL,             -- ресурс или 'journal:<class_id>'
  actions TEXT NOT NULL DEFAULT 'read',
  from_date TEXT,
  to_date TEXT,
  note TEXT
);

-- ============================================================
-- 3. ПЕРСОНАЛ
-- ============================================================
CREATE TABLE IF NOT EXISTS positions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE,
  category TEXT,                   -- педагогически | непедагогически
  note TEXT
);

CREATE TABLE IF NOT EXISTS staff (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  first_name TEXT NOT NULL,
  middle_name TEXT,
  last_name TEXT NOT NULL,
  egn TEXT,
  gender TEXT,
  birth_date TEXT,
  position TEXT,
  category TEXT DEFAULT 'педагогически',
  degree TEXT,                     -- образователна степен
  qualification TEXT,              -- професионална квалификация
  pks TEXT,                        -- ПКС
  experience_years REAL DEFAULT 0,
  employment_type TEXT,            -- основен трудов договор / втори / граждански
  rate REAL DEFAULT 1,             -- щатна заетост
  weekly_hours REAL DEFAULT 0,
  hire_date TEXT,
  release_date TEXT,
  status TEXT DEFAULT 'активен',   -- активен | освободен | в отпуск
  email TEXT,
  phone TEXT,
  is_teacher INTEGER DEFAULT 1,
  is_demo INTEGER DEFAULT 0,
  note TEXT,
  created_at TEXT DEFAULT (datetime('now','localtime'))
);

CREATE TABLE IF NOT EXISTS staff_qualifications (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  staff_id INTEGER NOT NULL REFERENCES staff(id) ON DELETE CASCADE,
  kind TEXT,                       -- ПКС | квалификационен курс | специализация
  name TEXT NOT NULL,
  institution TEXT,
  credits REAL,
  date_from TEXT,
  date_to TEXT,
  note TEXT
);

CREATE TABLE IF NOT EXISTS staff_assignments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  staff_id INTEGER NOT NULL REFERENCES staff(id) ON DELETE CASCADE,
  year_id INTEGER REFERENCES academic_years(id) ON DELETE SET NULL,
  position TEXT,
  rate REAL,
  weekly_hours REAL,
  kind TEXT DEFAULT 'назначение',  -- назначение | освобождаване | заместване
  order_no TEXT,
  order_date TEXT,
  from_date TEXT,
  to_date TEXT,
  note TEXT
);

-- ============================================================
-- 4. ПАРАЛЕЛКИ, ГРУПИ, УЧЕБНИ ПЛАНОВЕ
-- ============================================================
CREATE TABLE IF NOT EXISTS classes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  year_id INTEGER NOT NULL REFERENCES academic_years(id) ON DELETE CASCADE,
  grade INTEGER NOT NULL,          -- 8..12
  letter TEXT NOT NULL,            -- А, Б, В
  name TEXT,                       -- 8А
  kind TEXT DEFAULT 'общообразователна',  -- вид паралелка
  form TEXT DEFAULT 'дневна',      -- форма на обучение
  profile TEXT,                    -- профил
  shift_id INTEGER REFERENCES shifts(id) ON DELETE SET NULL,
  plan_id INTEGER REFERENCES curricula(id) ON DELETE SET NULL,
  class_teacher_id INTEGER REFERENCES staff(id) ON DELETE SET NULL,
  room TEXT,
  profession_id INTEGER REFERENCES professions(id) ON DELETE SET NULL,
  specialty_id INTEGER REFERENCES professions(id) ON DELETE SET NULL,
  qualification_level INTEGER,
  status TEXT DEFAULT 'активна',
  UNIQUE(year_id, grade, letter)
);

CREATE TABLE IF NOT EXISTS groups (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  year_id INTEGER NOT NULL REFERENCES academic_years(id) ON DELETE CASCADE,
  class_id INTEGER REFERENCES classes(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  kind TEXT DEFAULT 'група',       -- група | ЦДО | ДПЛР | други
  form TEXT,
  teacher_id INTEGER REFERENCES staff(id) ON DELETE SET NULL,
  note TEXT
);

CREATE TABLE IF NOT EXISTS subjects (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT,
  name TEXT NOT NULL UNIQUE,
  kind TEXT DEFAULT 'общообразователен', -- общообразователен | профилиран | професионален | избираем
  note TEXT
);

CREATE TABLE IF NOT EXISTS curricula (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  year_id INTEGER REFERENCES academic_years(id) ON DELETE CASCADE,
  grade INTEGER,
  kind TEXT DEFAULT 'училищен',    -- рамков | типов | училищен
  name TEXT NOT NULL,
  approved_by TEXT,
  approved_at TEXT,
  status TEXT DEFAULT 'действащ',
  note TEXT
);

CREATE TABLE IF NOT EXISTS curriculum_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  curriculum_id INTEGER NOT NULL REFERENCES curricula(id) ON DELETE CASCADE,
  subject_id INTEGER NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
  section TEXT DEFAULT 'задължителни', -- раздел на учебния план
  weekly_hours REAL DEFAULT 0,
  annual_hours REAL DEFAULT 0,
  weeks INTEGER DEFAULT 34
);

-- ============================================================
-- 5. РАЗПИСАНИЕ, ЗАНЯТИЯ, ОТСЪСТВИЯ НА УЧИТЕЛИ
-- ============================================================
CREATE TABLE IF NOT EXISTS schedule_slots (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  year_id INTEGER NOT NULL REFERENCES academic_years(id) ON DELETE CASCADE,
  term_id INTEGER REFERENCES terms(id) ON DELETE SET NULL,
  class_id INTEGER REFERENCES classes(id) ON DELETE CASCADE,
  group_id INTEGER REFERENCES groups(id) ON DELETE CASCADE,
  subject_id INTEGER REFERENCES subjects(id) ON DELETE SET NULL,
  teacher_id INTEGER REFERENCES staff(id) ON DELETE SET NULL,
  day_of_week INTEGER NOT NULL,    -- 1..5 (понеделник..петък)
  period_no INTEGER NOT NULL,      -- 1..8
  room TEXT,
  kind TEXT DEFAULT 'редовен',     -- редовен | лекторски | ИУП
  valid_from TEXT,
  valid_to TEXT,
  UNIQUE(year_id, class_id, day_of_week, period_no, term_id, subject_id)
);

CREATE TABLE IF NOT EXISTS teacher_absences (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  staff_id INTEGER NOT NULL REFERENCES staff(id) ON DELETE CASCADE,
  date_from TEXT NOT NULL,
  date_to TEXT NOT NULL,
  reason TEXT,
  kind TEXT DEFAULT 'болничен',    -- болничен | отпуск | обучение | друго
  substitute_id INTEGER REFERENCES staff(id) ON DELETE SET NULL,
  document_no TEXT,
  note TEXT
);

CREATE TABLE IF NOT EXISTS lessons (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  date TEXT NOT NULL,
  year_id INTEGER REFERENCES academic_years(id) ON DELETE SET NULL,
  term_id INTEGER REFERENCES terms(id) ON DELETE SET NULL,
  class_id INTEGER REFERENCES classes(id) ON DELETE CASCADE,
  group_id INTEGER REFERENCES groups(id) ON DELETE SET NULL,
  subject_id INTEGER REFERENCES subjects(id) ON DELETE SET NULL,
  teacher_id INTEGER REFERENCES staff(id) ON DELETE SET NULL,
  period_no INTEGER,
  topic TEXT,
  homework TEXT,
  kind TEXT DEFAULT 'редовен',     -- редовен | лекторски | заместване | консултация
  substitute_for_id INTEGER REFERENCES staff(id) ON DELETE SET NULL,
  notes TEXT,
  created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT DEFAULT (datetime('now','localtime')),
  updated_at TEXT
);

CREATE TABLE IF NOT EXISTS homework (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  lesson_id INTEGER REFERENCES lessons(id) ON DELETE CASCADE,
  class_id INTEGER REFERENCES classes(id) ON DELETE CASCADE,
  subject_id INTEGER REFERENCES subjects(id) ON DELETE SET NULL,
  text TEXT NOT NULL,
  assigned_date TEXT,
  due_date TEXT,
  teacher_id INTEGER REFERENCES staff(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS assessments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  year_id INTEGER REFERENCES academic_years(id) ON DELETE CASCADE,
  term_id INTEGER REFERENCES terms(id) ON DELETE SET NULL,
  class_id INTEGER REFERENCES classes(id) ON DELETE CASCADE,
  subject_id INTEGER REFERENCES subjects(id) ON DELETE SET NULL,
  teacher_id INTEGER REFERENCES staff(id) ON DELETE SET NULL,
  kind TEXT DEFAULT 'контролна',   -- контролна | класна | изпитване | самостоятелна
  date TEXT,
  title TEXT,
  note TEXT
);

-- ============================================================
-- 6. УЧЕНИЦИ, РОДИТЕЛИ, ЛОД
-- ============================================================
CREATE TABLE IF NOT EXISTS students (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  lon TEXT,                        -- личен образователен номер (от НЕИСПУО)
  first_name TEXT NOT NULL,
  middle_name TEXT,
  last_name TEXT NOT NULL,
  egn TEXT,
  gender TEXT,
  birth_date TEXT,
  birth_place TEXT,
  nationality TEXT,
  citizenship TEXT,
  address TEXT,
  phone TEXT,
  email TEXT,
  class_id INTEGER REFERENCES classes(id) ON DELETE SET NULL,
  form TEXT DEFAULT 'дневна',
  status TEXT DEFAULT 'записан',   -- записан | преместен | отписан | завършил | прекратено
  enrollment_date TEXT,
  status_date TEXT,
  has_sop INTEGER DEFAULT 0,       -- СОП
  resource_support INTEGER DEFAULT 0,
  scholarship INTEGER DEFAULT 0,
  international_protection INTEGER DEFAULT 0,
  other_institution TEXT,
  is_demo INTEGER DEFAULT 0,
  note TEXT,
  created_at TEXT DEFAULT (datetime('now','localtime')),
  updated_at TEXT
);

CREATE TABLE IF NOT EXISTS student_history (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  year_id INTEGER REFERENCES academic_years(id) ON DELETE SET NULL,
  class_id INTEGER REFERENCES classes(id) ON DELETE SET NULL,
  form TEXT,
  action TEXT NOT NULL,            -- записване | преместване | отписване | завършване | повтаряне | промяна на паралелка
  from_date TEXT,
  to_date TEXT,
  document_no TEXT,
  note TEXT,
  created_at TEXT DEFAULT (datetime('now','localtime'))
);

CREATE TABLE IF NOT EXISTS parents (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  first_name TEXT NOT NULL,
  last_name TEXT NOT NULL,
  phone TEXT,
  email TEXT,
  address TEXT,
  note TEXT
);

CREATE TABLE IF NOT EXISTS student_parents (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  parent_id INTEGER NOT NULL REFERENCES parents(id) ON DELETE CASCADE,
  relation TEXT,                   -- майка | баща | настойник
  is_guardian INTEGER DEFAULT 0,
  primary_contact INTEGER DEFAULT 0,
  UNIQUE(student_id, parent_id)
);

CREATE TABLE IF NOT EXISTS individual_plans (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  year_id INTEGER REFERENCES academic_years(id) ON DELETE SET NULL,
  kind TEXT DEFAULT 'ИУП',         -- ИУП | ИУП за СОП
  subjects TEXT,
  from_date TEXT,
  to_date TEXT,
  order_no TEXT,
  note TEXT
);

CREATE TABLE IF NOT EXISTS exam_results (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  year_id INTEGER REFERENCES academic_years(id) ON DELETE SET NULL,
  subject_id INTEGER REFERENCES subjects(id) ON DELETE SET NULL,
  kind TEXT,                       -- НВО | ДЗИ | поправителен | проверка на способностите
  date TEXT,
  points REAL,
  grade REAL,
  protocol_no TEXT,
  note TEXT
);

CREATE TABLE IF NOT EXISTS scholarships (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  year_id INTEGER REFERENCES academic_years(id) ON DELETE SET NULL,
  kind TEXT,
  amount REAL,
  from_date TEXT,
  to_date TEXT,
  order_no TEXT,
  note TEXT
);

-- ============================================================
-- 7. ЕЛЕКТРОНЕН ДНЕВНИК
-- ============================================================
CREATE TABLE IF NOT EXISTS grades (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  subject_id INTEGER REFERENCES subjects(id) ON DELETE SET NULL,
  class_id INTEGER REFERENCES classes(id) ON DELETE SET NULL,
  year_id INTEGER REFERENCES academic_years(id) ON DELETE SET NULL,
  term_id INTEGER REFERENCES terms(id) ON DELETE SET NULL,
  value REAL,                      -- 2..6
  text_value TEXT,                 -- качествена оценка
  kind TEXT DEFAULT 'текуща',      -- текуща | срочна | годишна | качествена
  date TEXT,
  teacher_id INTEGER REFERENCES staff(id) ON DELETE SET NULL,
  lesson_id INTEGER REFERENCES lessons(id) ON DELETE SET NULL,
  note TEXT,
  created_at TEXT DEFAULT (datetime('now','localtime')),
  created_by INTEGER REFERENCES users(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS absences (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  lesson_id INTEGER REFERENCES lessons(id) ON DELETE SET NULL,
  date TEXT,
  subject_id INTEGER REFERENCES subjects(id) ON DELETE SET NULL,
  class_id INTEGER REFERENCES classes(id) ON DELETE SET NULL,
  year_id INTEGER REFERENCES academic_years(id) ON DELETE SET NULL,
  kind TEXT DEFAULT 'неизвинено',  -- извинено | неизвинено | закъснение
  reason TEXT,
  document_no TEXT,
  excused_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  note TEXT,
  created_at TEXT DEFAULT (datetime('now','localtime'))
);

CREATE TABLE IF NOT EXISTS remarks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  kind TEXT DEFAULT 'отзив',       -- отзив | похвала | забележка
  text TEXT NOT NULL,
  date TEXT,
  subject_id INTEGER REFERENCES subjects(id) ON DELETE SET NULL,
  author_id INTEGER REFERENCES staff(id) ON DELETE SET NULL,
  created_at TEXT DEFAULT (datetime('now','localtime'))
);

-- ============================================================
-- 8. ДОКУМЕНТАЦИЯ
-- ============================================================
CREATE TABLE IF NOT EXISTS document_registers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT NOT NULL UNIQUE,       -- ЗП, ПР, УД, СБ, ДУК
  name TEXT NOT NULL,
  retention TEXT,                  -- срок на съхранение
  note TEXT
);

CREATE TABLE IF NOT EXISTS documents (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  register_id INTEGER REFERENCES document_registers(id) ON DELETE SET NULL,
  kind TEXT NOT NULL,              -- заповед | протокол | удостоверение | служебна бележка | дубликат | друг
  number TEXT,
  date TEXT,
  title TEXT NOT NULL,
  correspondent TEXT,
  student_id INTEGER REFERENCES students(id) ON DELETE SET NULL,
  staff_id INTEGER REFERENCES staff(id) ON DELETE SET NULL,
  file_ref TEXT,
  status TEXT DEFAULT 'издаден',
  archived INTEGER DEFAULT 0,
  note TEXT,
  created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT DEFAULT (datetime('now','localtime'))
);

CREATE TABLE IF NOT EXISTS document_sequences (
  register_id INTEGER PRIMARY KEY REFERENCES document_registers(id) ON DELETE CASCADE,
  last_number INTEGER DEFAULT 0,
  year INTEGER
);

-- ============================================================
-- 9. СПИСЪК-ОБРАЗЕЦ № 1
-- ============================================================
CREATE TABLE IF NOT EXISTS obrazec1 (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  year_id INTEGER NOT NULL REFERENCES academic_years(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'чернова', -- чернова | подаден | утвърден | върнат
  version INTEGER DEFAULT 1,
  submitted_at TEXT,
  submitted_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  approved_at TEXT,
  approved_by TEXT,
  note TEXT,
  updated_at TEXT,
  UNIQUE(year_id)
);

CREATE TABLE IF NOT EXISTS obrazec1_checks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  obrazec1_id INTEGER NOT NULL REFERENCES obrazec1(id) ON DELETE CASCADE,
  code TEXT,
  section TEXT,
  severity TEXT DEFAULT 'грешка',  -- грешка | предупреждение
  message TEXT,
  passed INTEGER DEFAULT 0,
  checked_at TEXT DEFAULT (datetime('now','localtime'))
);

-- ============================================================
-- 10. ОЦЕНКА И САМООЦЕНКА
-- ============================================================
CREATE TABLE IF NOT EXISTS self_evaluations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  year_id INTEGER REFERENCES academic_years(id) ON DELETE CASCADE,
  status TEXT DEFAULT 'чернова',
  summary TEXT,
  strengths TEXT,
  weaknesses TEXT,
  created_at TEXT DEFAULT (datetime('now','localtime')),
  approved_at TEXT,
  UNIQUE(year_id)
);

CREATE TABLE IF NOT EXISTS self_eval_criteria (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  eval_id INTEGER NOT NULL REFERENCES self_evaluations(id) ON DELETE CASCADE,
  area TEXT NOT NULL,              -- управление | образователна среда | педагогически резултати | ...
  criterion TEXT NOT NULL,
  indicator TEXT,
  score INTEGER,                   -- 1..4
  evidence TEXT,
  note TEXT
);

CREATE TABLE IF NOT EXISTS improvement_actions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  eval_id INTEGER REFERENCES self_evaluations(id) ON DELETE CASCADE,
  measure TEXT NOT NULL,
  responsible_id INTEGER REFERENCES staff(id) ON DELETE SET NULL,
  deadline TEXT,
  status TEXT DEFAULT 'планирана', -- планирана | в изпълнение | изпълнена
  report TEXT
);

-- ============================================================
-- 11. ПОДКРЕПА ЗА ЛИЧНОСТНО РАЗВИТИЕ (ограничен достъп)
-- ============================================================
CREATE TABLE IF NOT EXISTS support_plans (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  year_id INTEGER REFERENCES academic_years(id) ON DELETE SET NULL,
  kind TEXT DEFAULT 'обща',        -- обща | допълнителна
  start_date TEXT,
  end_date TEXT,
  goals TEXT,
  measures TEXT,
  progress TEXT,
  status TEXT DEFAULT 'активен',
  created_at TEXT DEFAULT (datetime('now','localtime'))
);

CREATE TABLE IF NOT EXISTS support_team (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  plan_id INTEGER NOT NULL REFERENCES support_plans(id) ON DELETE CASCADE,
  staff_id INTEGER REFERENCES staff(id) ON DELETE CASCADE,
  role TEXT
);

CREATE TABLE IF NOT EXISTS consultations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  student_id INTEGER REFERENCES students(id) ON DELETE CASCADE,
  staff_id INTEGER REFERENCES staff(id) ON DELETE SET NULL,
  date TEXT,
  topic TEXT,
  notes TEXT,
  kind TEXT DEFAULT 'консултация'  -- консултация | работа с родители
);

-- ============================================================
-- 12. ЕКСКУРЗИИ
-- ============================================================
CREATE TABLE IF NOT EXISTS excursions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  number TEXT,
  title TEXT NOT NULL,
  class_id INTEGER REFERENCES classes(id) ON DELETE SET NULL,
  destination TEXT,
  route TEXT,
  date_from TEXT,
  date_to TEXT,
  transport_kind TEXT,             -- автобус | влак | друго
  carrier TEXT,
  carrier_seat TEXT,
  leader_id INTEGER REFERENCES staff(id) ON DELETE SET NULL,
  participants_count INTEGER DEFAULT 0,
  status TEXT DEFAULT 'чернова',   -- чернова | очаква одобрение | одобрена | отказана | изтекъл срок
  submitted_at TEXT,
  approved_at TEXT,
  approver TEXT,                   -- РУО
  note TEXT,
  created_at TEXT DEFAULT (datetime('now','localtime'))
);

CREATE TABLE IF NOT EXISTS excursion_participants (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  excursion_id INTEGER NOT NULL REFERENCES excursions(id) ON DELETE CASCADE,
  student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  consent INTEGER DEFAULT 0
);

-- ============================================================
-- 13. КОМУНИКАЦИЯ, ПОДДРЪЖКА
-- ============================================================
CREATE TABLE IF NOT EXISTS messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  from_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  to_user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
  student_id INTEGER REFERENCES students(id) ON DELETE SET NULL,
  subject TEXT,
  body TEXT NOT NULL,
  sent_at TEXT DEFAULT (datetime('now','localtime')),
  read_at TEXT
);

CREATE TABLE IF NOT EXISTS tickets (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  number TEXT,
  subject TEXT NOT NULL,
  description TEXT,
  category TEXT,                   -- грешка | заявка | достъп | друго
  priority TEXT DEFAULT 'нормален',
  status TEXT DEFAULT 'нова',      -- нова | в процес | решена | затворена
  created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  assigned_to INTEGER REFERENCES staff(id) ON DELETE SET NULL,
  created_at TEXT DEFAULT (datetime('now','localtime')),
  closed_at TEXT
);

CREATE TABLE IF NOT EXISTS ticket_messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ticket_id INTEGER NOT NULL REFERENCES tickets(id) ON DELETE CASCADE,
  author_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  at TEXT DEFAULT (datetime('now','localtime')),
  text TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS faq (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  question TEXT NOT NULL,
  answer TEXT,
  category TEXT
);

CREATE TABLE IF NOT EXISTS system_notices (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  body TEXT,
  published_at TEXT DEFAULT (datetime('now','localtime')),
  active INTEGER DEFAULT 1
);

-- ------------------------------------------------------------
-- 13а. СЪОБЩЕНИЯ – поща с дискусии (теми)
-- Всяко съобщение е тема (дискусия) с участници и отговори.
-- Флаговете „забранени отговори“ и „скрити участници“ се задават от
-- създателя на темата; създателят пише и когато отговорите са забранени.
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS msg_threads (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  subject TEXT,
  created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT DEFAULT (datetime('now','localtime')),
  last_at TEXT DEFAULT (datetime('now','localtime')),
  last_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  locked INTEGER DEFAULT 0,             -- забранени отговори
  hide_participants INTEGER DEFAULT 0,  -- скрити участници
  deleted INTEGER DEFAULT 0
);

CREATE TABLE IF NOT EXISTS msg_participants (
  thread_id INTEGER NOT NULL REFERENCES msg_threads(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role TEXT DEFAULT 'member',           -- creator | member
  joined_at TEXT DEFAULT (datetime('now','localtime')),
  last_read_at TEXT,
  archived INTEGER DEFAULT 0,
  important INTEGER DEFAULT 0,          -- „маркирай като червена“ (за този участник)
  folder_id INTEGER,
  PRIMARY KEY (thread_id, user_id)
);

CREATE TABLE IF NOT EXISTS msg_messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  thread_id INTEGER NOT NULL REFERENCES msg_threads(id) ON DELETE CASCADE,
  user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  body TEXT NOT NULL,
  created_at TEXT DEFAULT (datetime('now','localtime'))
);

CREATE TABLE IF NOT EXISTS msg_folders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  color TEXT,
  sort INTEGER DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_msg_part_user ON msg_participants(user_id);
CREATE INDEX IF NOT EXISTS idx_msg_part_thread ON msg_participants(thread_id);
CREATE INDEX IF NOT EXISTS idx_msg_msg_thread ON msg_messages(thread_id);
CREATE INDEX IF NOT EXISTS idx_msg_thread_last ON msg_threads(last_at);

-- ============================================================
-- МОДУЛИ ПО ОФИЦИАЛНИТЕ ВИДЕА НА МОН
-- ============================================================
CREATE TABLE IF NOT EXISTS physical_areas (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  area_type TEXT NOT NULL,             -- закрита зона за спорт | закрит плувен басейн | зала за спорт и музикални занимания | зала с плувен басейн
  building TEXT,
  name TEXT NOT NULL,
  purpose TEXT,
  area_sqm REAL,
  stage TEXT,                          -- начален | прогимназиален | гимназиален | всички
  functioning INTEGER DEFAULT 1,
  reason_not_functioning TEXT,
  note TEXT,
  created_at TEXT DEFAULT (datetime('now','localtime'))
);

CREATE TABLE IF NOT EXISTS textbooks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  grade INTEGER NOT NULL,
  subject_id INTEGER REFERENCES subjects(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  author TEXT,
  publisher TEXT,
  publish_year INTEGER,
  electronic INTEGER DEFAULT 0,
  teacher_id INTEGER REFERENCES staff(id) ON DELETE SET NULL,
  note TEXT
);

CREATE TABLE IF NOT EXISTS professions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT,
  name TEXT NOT NULL,
  direction TEXT,
  level INTEGER,                       -- 1 | 2 | 3 – степен на професионална квалификация
  list_year INTEGER DEFAULT 2024,
  active INTEGER DEFAULT 1
);

CREATE TABLE IF NOT EXISTS document_requests (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  request_no TEXT,
  document_type TEXT NOT NULL,
  register_id INTEGER REFERENCES document_registers(id) ON DELETE SET NULL,
  class_id INTEGER REFERENCES classes(id) ON DELETE SET NULL,
  status TEXT DEFAULT 'чернова',       -- чернова | подадена | одобрена | отхвърлена
  created_at TEXT DEFAULT (datetime('now','localtime')),
  submitted_at TEXT,
  note TEXT
);

CREATE TABLE IF NOT EXISTS destruction_protocols (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  protocol_no TEXT,
  date TEXT,
  register_id INTEGER REFERENCES document_registers(id) ON DELETE SET NULL,
  reason TEXT,
  document_count INTEGER DEFAULT 0,
  note TEXT
);

CREATE TABLE IF NOT EXISTS print_templates (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  document_type TEXT,
  form_code TEXT,                      -- печатна форма / издание на бланката
  font TEXT,
  margin_left REAL DEFAULT 0,
  margin_right REAL DEFAULT 0,
  margin_top REAL DEFAULT 0,
  margin_bottom REAL DEFAULT 0,
  default_text TEXT,
  page_side TEXT DEFAULT 'лице',       -- лице | гръб | ляво | дясно
  active INTEGER DEFAULT 1
);

CREATE TABLE IF NOT EXISTS list_submissions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kind TEXT NOT NULL,                  -- Списък-образец № 1 | № 2 | № 3
  year_id INTEGER REFERENCES academic_years(id) ON DELETE SET NULL,
  status TEXT DEFAULT 'чернова',       -- чернова | подаден | подписан
  submitted_at TEXT,
  signed_at TEXT,
  note TEXT
);

-- ============================================================
-- ИНДЕКСИ
-- ============================================================
CREATE INDEX IF NOT EXISTS idx_students_class ON students(class_id);
CREATE INDEX IF NOT EXISTS idx_students_name ON students(last_name, first_name);
CREATE INDEX IF NOT EXISTS idx_grades_student ON grades(student_id, subject_id);
CREATE INDEX IF NOT EXISTS idx_absences_student ON absences(student_id);
CREATE INDEX IF NOT EXISTS idx_lessons_class_date ON lessons(class_id, date);
CREATE INDEX IF NOT EXISTS idx_audit_at ON audit_log(at);
CREATE INDEX IF NOT EXISTS idx_docs_kind ON documents(kind, date);
CREATE INDEX IF NOT EXISTS idx_schedule_class ON schedule_slots(class_id, day_of_week, period_no);
`;

// Повече от един предмет в един час е възможен („+“ в седмичното разписание).
// Старите бази имаха уникалност само по ден/час – обновяваме я с предмет.
function migrateScheduleSlots() {
  const row = db.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='schedule_slots'").get();
  if (!row || /UNIQUE\s*\([^)]*subject_id/i.test(row.sql || '')) return;
  db.pragma('foreign_keys = OFF');
  db.exec(`
    CREATE TABLE schedule_slots_new (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      year_id INTEGER NOT NULL REFERENCES academic_years(id) ON DELETE CASCADE,
      term_id INTEGER REFERENCES terms(id) ON DELETE SET NULL,
      class_id INTEGER REFERENCES classes(id) ON DELETE CASCADE,
      group_id INTEGER REFERENCES groups(id) ON DELETE CASCADE,
      subject_id INTEGER REFERENCES subjects(id) ON DELETE SET NULL,
      teacher_id INTEGER REFERENCES staff(id) ON DELETE SET NULL,
      day_of_week INTEGER NOT NULL,
      period_no INTEGER NOT NULL,
      room TEXT,
      kind TEXT DEFAULT 'редовен',
      valid_from TEXT,
      valid_to TEXT,
      UNIQUE(year_id, class_id, day_of_week, period_no, term_id, subject_id)
    );
    INSERT INTO schedule_slots_new SELECT * FROM schedule_slots;
    DROP TABLE schedule_slots;
    ALTER TABLE schedule_slots_new RENAME TO schedule_slots;
    CREATE INDEX IF NOT EXISTS idx_schedule_class ON schedule_slots(class_id, day_of_week, period_no);
  `);
  db.pragma('foreign_keys = ON');
}

// Професионалните паралелки от видеото за списъка на професиите.
function migrateClassProfessionFields() {
  if (!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='classes'").get()) return;
  const cols = db.prepare('PRAGMA table_info(classes)').all().map((c) => c.name);
  const add = {
    profession_id: 'INTEGER REFERENCES professions(id) ON DELETE SET NULL',
    specialty_id: 'INTEGER REFERENCES professions(id) ON DELETE SET NULL',
    qualification_level: 'INTEGER',
  };
  Object.entries(add).forEach(([name, def]) => {
    if (!cols.includes(name)) db.exec(`ALTER TABLE classes ADD COLUMN ${name} ${def}`);
  });
}

// Празен статус при записване на ученик не бива да го „скрива“ от дневника.
function migrateStudentStatuses() {
  if (!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='students'").get()) return;
  db.prepare("UPDATE students SET status = 'записан' WHERE class_id IS NOT NULL AND (status IS NULL OR TRIM(status) = '')")
    .run();
}

// Старите плоски съобщения (таблица `messages`) се прехвърлят еднократно
// в новата поща – всяко става тема с двама участници.
function migrateMessagesToThreads() {
  const hasOld = db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='messages'").get();
  if (!hasOld) return;
  const already = db.prepare('SELECT COUNT(*) c FROM msg_threads').get().c;
  if (already > 0) return;
  const rows = db.prepare('SELECT * FROM messages ORDER BY id').all();
  if (!rows.length) return;

  const insThread = db.prepare(
    'INSERT INTO msg_threads (subject, created_by, created_at, last_at, last_user_id) VALUES (?,?,?,?,?)'
  );
  const insPart = db.prepare(
    "INSERT OR IGNORE INTO msg_participants (thread_id, user_id, role, joined_at, last_read_at) VALUES (?,?,?,?,?)"
  );
  const insMsg = db.prepare('INSERT INTO msg_messages (thread_id, user_id, body, created_at) VALUES (?,?,?,?)');

  const tx = db.transaction(() => {
    rows.forEach((m) => {
      const at = m.sent_at || new Date().toISOString().slice(0, 19).replace('T', ' ');
      const info = insThread.run(m.subject || '(без тема)', m.from_user_id, at, at, m.from_user_id);
      const id = info.lastInsertRowid;
      if (m.from_user_id) insPart.run(id, m.from_user_id, 'creator', at, m.read_at || at);
      if (m.to_user_id && m.to_user_id !== m.from_user_id) insPart.run(id, m.to_user_id, 'member', at, m.read_at || null);
      insMsg.run(id, m.from_user_id, m.body || '', at);
    });
  });
  tx();
}

function init() {
  db.exec(SCHEMA);
  migrateScheduleSlots();
  migrateClassProfessionFields();
  migrateStudentStatuses();
  migrateMessagesToThreads();
}

function audit(req, action, entity, entityId, details) {
  try {
    db.prepare(
      'INSERT INTO audit_log (user_id, username, action, entity, entity_id, details) VALUES (?,?,?,?,?,?)'
    ).run(
      req && req.user ? req.user.id : null,
      req && req.user ? req.user.username : 'system',
      action,
      entity,
      entityId === undefined || entityId === null ? null : String(entityId),
      typeof details === 'string' ? details : details ? JSON.stringify(details) : null
    );
  } catch (e) {
    console.error('audit failed', e.message);
  }
}

function currentYear() {
  return db.prepare('SELECT * FROM academic_years WHERE is_current = 1').get();
}

module.exports = { db, init, audit, currentYear, DB_FILE };
