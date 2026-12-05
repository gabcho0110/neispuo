'use strict';

/**
 * Метаданни на системата: роли, права, регистри и справочници.
 * Единен източник на истина за API-то и за потребителския интерфейс.
 */

const ROLES = {
  director: 'Директор',
  deputy_academic: 'Заместник-директор по учебната дейност',
  deputy_admin: 'Заместник-директор по административната и стопанската дейност',
  teacher: 'Учител',
  class_teacher: 'Класен ръководител',
  admin_staff: 'Административен персонал',
  accountant: 'Счетоводител',
  counselor: 'Педагогически съветник / психолог',
  resource_teacher: 'Ресурсен учител',
  medical: 'Медицинско лице',
  student: 'Ученик',
  parent: 'Родител',
  sysadmin: 'Системен администратор',
};

const ALL_STAFF = [
  'director', 'deputy_academic', 'deputy_admin', 'teacher', 'class_teacher',
  'admin_staff', 'accountant', 'counselor', 'resource_teacher', 'medical', 'sysadmin',
];
const PED = ['director', 'deputy_academic', 'teacher', 'class_teacher'];
const PED_ALL = [...PED, 'counselor', 'resource_teacher'];
const LEAD = ['director', 'deputy_academic', 'deputy_admin'];
const DIR = ['director'];
const DIR_SYS = ['director', 'sysadmin'];

// ---------------------------------------------------------------- права
const PERMISSIONS = {
  dashboard: { read: ALL_STAFF, write: [] },
  portal: { read: ['parent', 'student', 'director', 'class_teacher', 'sysadmin'], write: ['parent', 'student'] },
  control: { read: [...LEAD, 'sysadmin'], write: [] },
  reports: { read: ALL_STAFF, write: [] },

  institution: { read: ALL_STAFF, write: ['director', 'deputy_admin'] },
  institution_profile: { read: ALL_STAFF, write: ['director', 'deputy_admin'] },
  academic_years: { read: ALL_STAFF, write: ['director', 'deputy_academic'] },
  terms: { read: ALL_STAFF, write: ['director', 'deputy_academic'] },
  non_school_days: { read: ALL_STAFF, write: ['director', 'deputy_academic', 'admin_staff'] },
  shifts: { read: ALL_STAFF, write: ['director', 'deputy_academic'] },
  classes: { read: ALL_STAFF, write: ['director', 'deputy_academic', 'admin_staff'] },
  groups: { read: ALL_STAFF, write: ['director', 'deputy_academic'] },
  subjects: { read: ALL_STAFF, write: ['director', 'deputy_academic'] },
  curricula: { read: ALL_STAFF, write: ['director', 'deputy_academic'] },
  curriculum_items: { read: ALL_STAFF, write: ['director', 'deputy_academic'] },
  schedule: { read: ALL_STAFF, write: ['director', 'deputy_academic'] },
  obrazec1: { read: LEAD, write: ['director', 'deputy_academic'] },
  year_rollover: { read: ['director', 'deputy_academic', 'sysadmin'], write: ['director'] },

  students: { read: ALL_STAFF, write: ['director', 'deputy_academic', 'admin_staff'] },
  student_history: { read: ALL_STAFF, write: ['director', 'deputy_academic', 'admin_staff'] },
  parents: { read: ALL_STAFF, write: ['director', 'admin_staff'] },
  student_parents: { read: ALL_STAFF, write: ['director', 'admin_staff', 'class_teacher'] },
  individual_plans: { read: PED_ALL, write: ['director', 'deputy_academic', 'class_teacher'] },
  exam_results: { read: PED_ALL, write: ['director', 'deputy_academic', 'admin_staff'] },
  scholarships: { read: LEAD, write: ['director', 'deputy_academic'] },

  staff: { read: ALL_STAFF, write: ['director', 'deputy_admin'] },
  staff_qualifications: { read: ALL_STAFF, write: ['director', 'deputy_admin'] },
  staff_assignments: { read: ALL_STAFF, write: ['director', 'deputy_admin'] },
  positions: { read: ALL_STAFF, write: ['director', 'deputy_admin'] },

  lessons: { read: PED_ALL, write: PED },
  grades: { read: PED_ALL, write: PED },
  absences: { read: PED_ALL, write: PED },
  remarks: { read: PED_ALL, write: PED },
  homework: { read: PED_ALL, write: PED },
  assessments: { read: PED_ALL, write: PED },
  teacher_absences: { read: ALL_STAFF, write: ['director', 'deputy_academic', 'deputy_admin'] },

  documents: { read: ALL_STAFF, write: ['director', 'deputy_admin', 'admin_staff', 'deputy_academic'] },
  document_registers: { read: ALL_STAFF, write: ['director', 'admin_staff'] },

  self_evaluations: { read: LEAD, write: LEAD },
  self_eval_criteria: { read: LEAD, write: LEAD },
  improvement_actions: { read: LEAD, write: LEAD },

  support_plans: {
    read: ['director', 'deputy_academic', 'counselor', 'resource_teacher', 'class_teacher'],
    write: ['director', 'deputy_academic', 'counselor', 'resource_teacher'],
  },
  support_team: {
    read: ['director', 'deputy_academic', 'counselor', 'resource_teacher'],
    write: ['director', 'deputy_academic', 'counselor', 'resource_teacher'],
  },
  consultations: {
    read: ['director', 'deputy_academic', 'counselor', 'resource_teacher', 'class_teacher'],
    write: ['director', 'deputy_academic', 'counselor', 'resource_teacher'],
  },

  excursions: { read: ALL_STAFF, write: ['director', 'deputy_academic', 'deputy_admin', 'class_teacher'] },
  excursion_participants: { read: ALL_STAFF, write: ['director', 'deputy_academic', 'class_teacher'] },

  users: { read: DIR_SYS, write: DIR_SYS },
  role_delegations: { read: DIR_SYS, write: DIR_SYS },
  audit_log: { read: DIR_SYS, write: [] },
  login_history: { read: DIR_SYS, write: [] },
  tickets: { read: ALL_STAFF, write: ALL_STAFF },
  ticket_messages: { read: ALL_STAFF, write: ALL_STAFF },
  faq: { read: ALL_STAFF, write: DIR_SYS },
  system_notices: { read: ALL_STAFF, write: DIR_SYS },
  messages: { read: [...ALL_STAFF, 'student', 'parent'], write: [...ALL_STAFF, 'student', 'parent'] },
  physical_areas: { read: ALL_STAFF, write: ['director', 'deputy_admin'] },
  textbooks: { read: ALL_STAFF, write: ['director', 'deputy_academic'] },
  professions: { read: ALL_STAFF, write: ['director', 'deputy_academic'] },
  document_requests: { read: ALL_STAFF, write: ['director', 'deputy_admin', 'admin_staff'] },
  destruction_protocols: { read: ALL_STAFF, write: ['director', 'admin_staff'] },
  print_templates: { read: ALL_STAFF, write: ['director', 'deputy_admin'] },
  list_submissions: { read: ALL_STAFF, write: ['director', 'deputy_academic', 'admin_staff'] },
};

// ---------------------------------------------------------------- помощни
const f = (key, label, type = 'text', extra = {}) => ({ key, label, type, ...extra });
const ref = (key, label, resource, extra = {}) => ({ key, label, type: 'ref', ref: resource, ...extra });
const sel = (key, label, options, extra = {}) => ({ key, label, type: 'select', options, ...extra });
const col = (key, label, extra = {}) => ({ key, label, ...extra });

const FORM_OPTIONS = ['дневна', 'самостоятелна', 'индивидуална', 'дистанционна', 'вечерна', 'задочна'];
const STUDENT_STATUS = ['записан', 'преместен', 'отписан', 'завършил', 'прекъснало обучение'];

// ---------------------------------------------------------------- регистри
const RESOURCES = {
  // ============ ИНСТИТУЦИЯ ============
  academic_years: {
    label: 'Учебни години', group: 'Институция', icon: 'calendar',
    sql: 'SELECT t.*, (SELECT COUNT(*) FROM classes c WHERE c.year_id = t.id) AS classes_count, (SELECT COUNT(*) FROM students s JOIN classes c2 ON c2.id = s.class_id WHERE c2.year_id = t.id) AS students_count FROM academic_years t',
    columns: [col('name', 'Учебна година'), col('start_date', 'Начало'), col('end_date', 'Край'), col('status', 'Статус'), col('is_current', 'Текуща', { type: 'bool' }), col('classes_count', 'Паралелки'), col('students_count', 'Ученици')],
    fields: [f('name', 'Учебна година (2026/2027)', 'text', { required: true }), f('start_date', 'Начало', 'date'), f('end_date', 'Край', 'date'), sel('status', 'Статус', ['активна', 'приключена', 'архив']), f('is_current', 'Текуща учебна година', 'checkbox'), f('note', 'Бележка', 'textarea')],
    search: ['name'], order: 'name DESC', filters: [{ key: 'status', label: 'Статус', options: ['активна', 'приключена', 'архив'] }],
  },
  terms: {
    label: 'Учебни периоди (срокове)', group: 'Институция', icon: 'calendar',
    sql: 'SELECT t.*, y.name AS year_name FROM terms t LEFT JOIN academic_years y ON y.id = t.year_id',
    columns: [col('year_name', 'Учебна година'), col('name', 'Период'), col('start_date', 'Начало'), col('end_date', 'Край')],
    fields: [ref('year_id', 'Учебна година', 'academic_years', { required: true }), f('name', 'Период', 'text', { required: true }), f('start_date', 'Начало', 'date'), f('end_date', 'Край', 'date')],
    search: ['name'], order: 't.year_id DESC, t.id', filters: [{ key: 'year_id', label: 'Учебна година', ref: 'academic_years' }],
  },
  non_school_days: {
    label: 'Неучебни дни', group: 'Институция', icon: 'calendar',
    sql: 'SELECT t.*, y.name AS year_name FROM non_school_days t LEFT JOIN academic_years y ON y.id = t.year_id',
    columns: [col('date', 'Дата'), col('name', 'Основание'), col('kind', 'Вид'), col('year_name', 'Учебна година')],
    fields: [ref('year_id', 'Учебна година', 'academic_years', { required: true }), f('date', 'Дата', 'date', { required: true }), f('name', 'Наименование', 'text', { required: true }), sel('kind', 'Вид', ['неучебен', 'празничен', 'ваканция']), f('note', 'Бележка')],
    search: ['name'], order: 't.date', filters: [{ key: 'year_id', label: 'Учебна година', ref: 'academic_years' }, { key: 'kind', label: 'Вид', options: ['неучебен', 'празничен', 'ваканция'] }],
  },
  shifts: {
    label: 'Смени', group: 'Институция', icon: 'clock',
    sql: 'SELECT t.*, y.name AS year_name FROM shifts t LEFT JOIN academic_years y ON y.id = t.year_id',
    columns: [col('name', 'Смяна'), col('start_time', 'Начало'), col('end_time', 'Край'), col('year_name', 'Учебна година')],
    fields: [ref('year_id', 'Учебна година', 'academic_years', { required: true }), f('name', 'Наименование', 'text', { required: true }), f('start_time', 'Начало', 'time'), f('end_time', 'Край', 'time')],
    search: ['name'], order: 't.id', filters: [{ key: 'year_id', label: 'Учебна година', ref: 'academic_years' }],
  },
  classes: {
    label: 'Паралелки', group: 'Институция', icon: 'users',
    sql: `SELECT t.*, y.name AS year_name, s.name AS shift_name, cu.name AS plan_name,
            (st.first_name || ' ' || st.last_name) AS teacher_name,
            (SELECT COUNT(*) FROM students x WHERE x.class_id = t.id) AS students_count
          FROM classes t
          LEFT JOIN academic_years y ON y.id = t.year_id
          LEFT JOIN shifts s ON s.id = t.shift_id
          LEFT JOIN curricula cu ON cu.id = t.plan_id
          LEFT JOIN staff st ON st.id = t.class_teacher_id`,
    columns: [col('name', 'Паралелка'), col('grade', 'Клас'), col('kind', 'Вид'), col('form', 'Форма'), col('profile', 'Профил'), col('teacher_name', 'Класен ръководител'), col('students_count', 'Ученици'), col('year_name', 'Учебна година')],
    fields: [ref('year_id', 'Учебна година', 'academic_years', { required: true }), f('grade', 'Клас (8–12)', 'number', { required: true }), f('letter', 'Буква', 'text', { required: true }), f('name', 'Наименование (8А)', 'text'), sel('kind', 'Вид паралелка', ['общообразователна', 'профилирана', 'професионална', 'смесена']), sel('form', 'Форма на обучение', FORM_OPTIONS), f('profile', 'Профил'), ref('profession_id', 'Професия', 'professions'), ref('specialty_id', 'Специалност', 'professions'), sel('qualification_level', 'Степен на професионална квалификация', [1, 2, 3]), ref('shift_id', 'Смяна', 'shifts'), ref('plan_id', 'Учебен план', 'curricula'), ref('class_teacher_id', 'Класен ръководител', 'staff'), f('room', 'Кабинет')],
    search: ['name', 'profile'], order: 't.year_id DESC, t.grade, t.letter', filters: [{ key: 'year_id', label: 'Учебна година', ref: 'academic_years' }, { key: 'form', label: 'Форма', options: FORM_OPTIONS }],
  },
  groups: {
    label: 'Групи', group: 'Институция', icon: 'users',
    sql: 'SELECT t.*, c.name AS class_name, (st.first_name || \' \' || st.last_name) AS teacher_name FROM groups t LEFT JOIN classes c ON c.id = t.class_id LEFT JOIN staff st ON st.id = t.teacher_id',
    columns: [col('name', 'Група'), col('kind', 'Вид'), col('class_name', 'Паралелка'), col('form', 'Форма'), col('teacher_name', 'Ръководител')],
    fields: [ref('year_id', 'Учебна година', 'academic_years', { required: true }), ref('class_id', 'Паралелка', 'classes'), f('name', 'Наименование', 'text', { required: true }), sel('kind', 'Вид', ['група', 'ЦДО', 'ДПЛР', 'други']), sel('form', 'Форма', FORM_OPTIONS), ref('teacher_id', 'Ръководител', 'staff'), f('note', 'Бележка', 'textarea')],
    search: ['name'], order: 't.id', filters: [{ key: 'year_id', label: 'Учебна година', ref: 'academic_years' }, { key: 'kind', label: 'Вид', options: ['група', 'ЦДО', 'ДПЛР', 'други'] }],
  },
  subjects: {
    label: 'Учебни предмети', group: 'Институция', icon: 'book',
    sql: 'SELECT t.*, (SELECT COUNT(*) FROM curriculum_items ci WHERE ci.subject_id = t.id) AS plans_count FROM subjects t',
    columns: [col('code', 'Код'), col('name', 'Учебен предмет'), col('kind', 'Вид'), col('plans_count', 'В учебни планове')],
    fields: [f('code', 'Код по номенклатура'), f('name', 'Наименование', 'text', { required: true }), sel('kind', 'Вид', ['общообразователен', 'профилиран', 'професионален', 'избираем', 'факултативен']), f('note', 'Бележка', 'textarea')],
    search: ['name', 'code'], order: 't.name', filters: [{ key: 'kind', label: 'Вид', options: ['общообразователен', 'профилиран', 'професионален', 'избираем', 'факултативен'] }],
  },
  curricula: {
    label: 'Учебни планове', group: 'Институция', icon: 'layers',
    sql: 'SELECT t.*, y.name AS year_name, (SELECT COUNT(*) FROM curriculum_items ci WHERE ci.curriculum_id = t.id) AS items_count, (SELECT COALESCE(SUM(ci.weekly_hours),0) FROM curriculum_items ci WHERE ci.curriculum_id = t.id) AS weekly_total FROM curricula t LEFT JOIN academic_years y ON y.id = t.year_id',
    columns: [col('name', 'Учебен план'), col('kind', 'Вид'), col('grade', 'Клас'), col('year_name', 'Учебна година'), col('items_count', 'Предмети'), col('weekly_total', 'Седмична натовареност'), col('status', 'Статус')],
    fields: [ref('year_id', 'Учебна година', 'academic_years'), f('grade', 'Клас', 'number'), sel('kind', 'Вид', ['рамков', 'типов', 'училищен']), f('name', 'Наименование', 'text', { required: true }), f('approved_by', 'Утвърден от'), f('approved_at', 'Дата на утвърждаване', 'date'), sel('status', 'Статус', ['действащ', 'архивен', 'проект']), f('note', 'Бележка', 'textarea')],
    search: ['name'], order: 't.id DESC', filters: [{ key: 'year_id', label: 'Учебна година', ref: 'academic_years' }, { key: 'kind', label: 'Вид', options: ['рамков', 'типов', 'училищен'] }],
  },
  curriculum_items: {
    label: 'Раздели на учебния план', group: 'Институция', icon: 'list',
    sql: 'SELECT t.*, cu.name AS plan_name, s.name AS subject_name FROM curriculum_items t LEFT JOIN curricula cu ON cu.id = t.curriculum_id LEFT JOIN subjects s ON s.id = t.subject_id',
    columns: [col('plan_name', 'Учебен план'), col('subject_name', 'Предмет'), col('section', 'Раздел'), col('weekly_hours', 'Седмично'), col('annual_hours', 'Годишно'), col('weeks', 'Учебни седмици')],
    fields: [ref('curriculum_id', 'Учебен план', 'curricula', { required: true }), ref('subject_id', 'Учебен предмет', 'subjects', { required: true }), sel('section', 'Раздел', ['задължителни', 'избираеми', 'факултативни', 'профилирани', 'професионална подготовка']), f('weekly_hours', 'Седмична натовареност', 'number'), f('annual_hours', 'Годишен хорариум', 'number'), f('weeks', 'Учебни седмици', 'number')],
    search: [], order: 't.curriculum_id, t.id', filters: [{ key: 'curriculum_id', label: 'Учебен план', ref: 'curricula' }],
  },
  schedule: {
    label: 'Разписание', group: 'Институция', icon: 'grid',
    sql: `SELECT t.*, c.name AS class_name, s.name AS subject_name,
            (st.first_name || ' ' || st.last_name) AS teacher_name, g.name AS group_name
          FROM schedule_slots t
          LEFT JOIN classes c ON c.id = t.class_id
          LEFT JOIN subjects s ON s.id = t.subject_id
          LEFT JOIN staff st ON st.id = t.teacher_id
          LEFT JOIN groups g ON g.id = t.group_id`,
    columns: [col('class_name', 'Паралелка'), { key: 'day_of_week', label: 'Ден', type: 'dow' }, col('period_no', 'Час'), col('subject_name', 'Предмет'), col('teacher_name', 'Учител'), col('room', 'Кабинет'), col('kind', 'Вид')],
    fields: [ref('year_id', 'Учебна година', 'academic_years', { required: true }), ref('term_id', 'Срок', 'terms'), ref('class_id', 'Паралелка', 'classes', { required: true }), ref('group_id', 'Група', 'groups'), ref('subject_id', 'Предмет', 'subjects'), ref('teacher_id', 'Учител', 'staff'), sel('day_of_week', 'Ден от седмицата', [1, 2, 3, 4, 5]), f('period_no', 'Час', 'number', { required: true }), f('room', 'Кабинет'), sel('kind', 'Вид', ['редовен', 'лекторски', 'ИУП'])],
    search: [], order: 't.class_id, t.day_of_week, t.period_no', filters: [{ key: 'class_id', label: 'Паралелка', ref: 'classes' }, { key: 'teacher_id', label: 'Учител', ref: 'staff' }, { key: 'day_of_week', label: 'Ден', options: [1, 2, 3, 4, 5] }],
  },

  // ============ УЧЕНИЦИ ============
  students: {
    label: 'Ученици', group: 'Деца и ученици', icon: 'user',
    sql: `SELECT t.*, c.name AS class_name, c.grade,
            (SELECT COUNT(*) FROM grades g WHERE g.student_id = t.id) AS grades_count,
            (SELECT COUNT(*) FROM absences a WHERE a.student_id = t.id AND a.kind = 'неизвинено') AS unexcused
          FROM students t LEFT JOIN classes c ON c.id = t.class_id`,
    columns: [col('lon', 'ЛОН'), col('first_name', 'Име'), col('last_name', 'Фамилия'), col('class_name', 'Паралелка'), col('form', 'Форма'), col('status', 'Статус'), col('grades_count', 'Оценки'), col('unexcused', 'Неизв. отсъствия'), col('is_demo', 'Демо', { type: 'bool' })],
    fields: [f('lon', 'ЛОН (от НЕИСПУО)', 'text', { help: 'Попълва се само с действителен личен образователен номер.' }), f('first_name', 'Име', 'text', { required: true }), f('middle_name', 'Бащино име'), f('last_name', 'Фамилия', 'text', { required: true }), f('egn', 'ЕГН'), sel('gender', 'Пол', ['мъж', 'жена']), f('birth_date', 'Дата на раждане', 'date'), f('birth_place', 'Място на раждане'), f('nationality', 'Националност'), f('citizenship', 'Гражданство'), f('address', 'Адрес', 'text', { span: 2 }), f('phone', 'Телефон'), f('email', 'Електронна поща'), ref('class_id', 'Паралелка', 'classes', { required: true, help: 'Ученикът се появява в дневника на избраната паралелка.' }), sel('form', 'Форма на обучение', FORM_OPTIONS, { default: 'дневна' }), sel('status', 'Статус', STUDENT_STATUS, { default: 'записан', help: 'Само ученици със статус „записан“ се показват в дневника.' }), f('enrollment_date', 'Дата на записване', 'date'), f('has_sop', 'СОП', 'checkbox'), f('resource_support', 'Ресурсно подпомагане', 'checkbox'), f('scholarship', 'Стипендия', 'checkbox'), f('international_protection', 'Международна закрила', 'checkbox'), f('other_institution', 'Обучение в друга институция'), f('note', 'Бележка', 'textarea')],
    search: ['first_name', 'middle_name', 'last_name', 'lon', 'egn'], order: 'c.grade, t.class_id, t.first_name',
    filters: [{ key: 'class_id', label: 'Паралелка', ref: 'classes' }, { key: 'status', label: 'Статус', options: STUDENT_STATUS }, { key: 'form', label: 'Форма', options: FORM_OPTIONS }, { key: 'has_sop', label: 'СОП', options: [{ value: 1, label: 'да' }, { value: 0, label: 'не' }] }],
    detail: 'student',
  },
  student_history: {
    label: 'История на обучението', group: 'Деца и ученици', icon: 'history',
    sql: 'SELECT t.*, (s.first_name || \' \' || s.last_name) AS student_name, c.name AS class_name, y.name AS year_name FROM student_history t LEFT JOIN students s ON s.id = t.student_id LEFT JOIN classes c ON c.id = t.class_id LEFT JOIN academic_years y ON y.id = t.year_id',
    columns: [col('student_name', 'Ученик'), col('action', 'Действие'), col('class_name', 'Паралелка'), col('year_name', 'Учебна година'), col('from_date', 'От'), col('to_date', 'До'), col('document_no', 'Документ')],
    fields: [ref('student_id', 'Ученик', 'students', { required: true }), ref('year_id', 'Учебна година', 'academic_years'), ref('class_id', 'Паралелка', 'classes'), sel('form', 'Форма', FORM_OPTIONS), sel('action', 'Действие', ['записване', 'преместване', 'отписване', 'завършване', 'повтаряне', 'промяна на паралелка', 'промяна на форма']), f('from_date', 'От дата', 'date'), f('to_date', 'До дата', 'date'), f('document_no', 'Номер на документ'), f('note', 'Бележка', 'textarea')],
    search: [], order: 't.id DESC', filters: [{ key: 'student_id', label: 'Ученик', ref: 'students' }, { key: 'action', label: 'Действие', options: ['записване', 'преместване', 'отписване', 'завършване', 'повтаряне'] }],
  },
  parents: {
    label: 'Родители и настойници', group: 'Деца и ученици', icon: 'family',
    sql: 'SELECT t.*, (SELECT COUNT(*) FROM student_parents sp WHERE sp.parent_id = t.id) AS children_count FROM parents t',
    columns: [col('first_name', 'Име'), col('last_name', 'Фамилия'), col('phone', 'Телефон'), col('email', 'Електронна поща'), col('children_count', 'Деца')],
    fields: [f('first_name', 'Име', 'text', { required: true }), f('last_name', 'Фамилия', 'text', { required: true }), f('phone', 'Телефон'), f('email', 'Електронна поща'), f('address', 'Адрес', 'text', { span: 2 }), f('note', 'Бележка', 'textarea')],
    search: ['first_name', 'last_name', 'phone', 'email'], order: 't.last_name',
  },
  student_parents: {
    label: 'Връзки ученик – родител', group: 'Деца и ученици', icon: 'link',
    sql: 'SELECT t.*, (s.first_name || \' \' || s.last_name) AS student_name, (p.first_name || \' \' || p.last_name) AS parent_name FROM student_parents t LEFT JOIN students s ON s.id = t.student_id LEFT JOIN parents p ON p.id = t.parent_id',
    columns: [col('student_name', 'Ученик'), col('parent_name', 'Родител'), col('relation', 'Родство'), col('is_guardian', 'Настойник', { type: 'bool' }), col('primary_contact', 'Основен контакт', { type: 'bool' })],
    fields: [ref('student_id', 'Ученик', 'students', { required: true }), ref('parent_id', 'Родител', 'parents', { required: true }), sel('relation', 'Родство', ['майка', 'баща', 'настойник', 'друг']), f('is_guardian', 'Настойник', 'checkbox'), f('primary_contact', 'Основен контакт', 'checkbox')],
    search: [], order: 't.id DESC', filters: [{ key: 'student_id', label: 'Ученик', ref: 'students' }],
  },
  individual_plans: {
    label: 'Индивидуални учебни планове', group: 'Деца и ученици', icon: 'file',
    sql: 'SELECT t.*, (s.first_name || \' \' || s.last_name) AS student_name, y.name AS year_name FROM individual_plans t LEFT JOIN students s ON s.id = t.student_id LEFT JOIN academic_years y ON y.id = t.year_id',
    columns: [col('student_name', 'Ученик'), col('kind', 'Вид'), col('year_name', 'Учебна година'), col('from_date', 'От'), col('to_date', 'До'), col('order_no', 'Заповед')],
    fields: [ref('student_id', 'Ученик', 'students', { required: true }), ref('year_id', 'Учебна година', 'academic_years'), sel('kind', 'Вид', ['ИУП', 'ИУП за СОП']), f('subjects', 'Учебни предмети', 'textarea'), f('from_date', 'От дата', 'date'), f('to_date', 'До дата', 'date'), f('order_no', 'Заповед №'), f('note', 'Бележка', 'textarea')],
    search: [], order: 't.id DESC', filters: [{ key: 'student_id', label: 'Ученик', ref: 'students' }],
  },
  exam_results: {
    label: 'Изпитни резултати', group: 'Деца и ученици', icon: 'award',
    sql: 'SELECT t.*, (s.first_name || \' \' || s.last_name) AS student_name, sub.name AS subject_name, y.name AS year_name FROM exam_results t LEFT JOIN students s ON s.id = t.student_id LEFT JOIN subjects sub ON sub.id = t.subject_id LEFT JOIN academic_years y ON y.id = t.year_id',
    columns: [col('student_name', 'Ученик'), col('kind', 'Изпит'), col('subject_name', 'Предмет'), col('date', 'Дата'), col('points', 'Точки'), col('grade', 'Оценка'), col('protocol_no', 'Протокол')],
    fields: [ref('student_id', 'Ученик', 'students', { required: true }), ref('year_id', 'Учебна година', 'academic_years'), ref('subject_id', 'Предмет', 'subjects'), sel('kind', 'Вид изпит', ['НВО', 'ДЗИ', 'поправителен', 'проверка на способностите', 'друг']), f('date', 'Дата', 'date'), f('points', 'Точки', 'number'), f('grade', 'Оценка', 'number'), f('protocol_no', 'Протокол №'), f('note', 'Бележка', 'textarea')],
    search: [], order: 't.date DESC', filters: [{ key: 'student_id', label: 'Ученик', ref: 'students' }, { key: 'kind', label: 'Вид', options: ['НВО', 'ДЗИ', 'поправителен', 'проверка на способностите'] }],
  },
  scholarships: {
    label: 'Стипендии', group: 'Деца и ученици', icon: 'award',
    sql: 'SELECT t.*, (s.first_name || \' \' || s.last_name) AS student_name, y.name AS year_name FROM scholarships t LEFT JOIN students s ON s.id = t.student_id LEFT JOIN academic_years y ON y.id = t.year_id',
    columns: [col('student_name', 'Ученик'), col('kind', 'Вид'), col('amount', 'Размер'), col('year_name', 'Учебна година'), col('order_no', 'Заповед')],
    fields: [ref('student_id', 'Ученик', 'students', { required: true }), ref('year_id', 'Учебна година', 'academic_years'), f('kind', 'Вид стипендия'), f('amount', 'Размер (лв.)', 'number'), f('from_date', 'От', 'date'), f('to_date', 'До', 'date'), f('order_no', 'Заповед №'), f('note', 'Бележка', 'textarea')],
    search: [], order: 't.id DESC', filters: [{ key: 'student_id', label: 'Ученик', ref: 'students' }],
  },

  // ============ ПЕРСОНАЛ ============
  staff: {
    label: 'Персонал', group: 'Персонал', icon: 'briefcase',
    sql: `SELECT t.*, (t.first_name || ' ' || t.last_name) AS full_name,
            (SELECT COUNT(*) FROM schedule_slots ss WHERE ss.teacher_id = t.id) AS schedule_count,
            (SELECT COALESCE(SUM(ci.weekly_hours),0) FROM curriculum_items ci WHERE 0) AS dummy
          FROM staff t`,
    columns: [col('full_name', 'Име'), col('position', 'Длъжност'), col('category', 'Категория'), col('qualification', 'Квалификация'), col('pks', 'ПКС'), col('weekly_hours', 'Часове/седм.'), col('status', 'Статус')],
    fields: [f('first_name', 'Име', 'text', { required: true }), f('middle_name', 'Бащино име'), f('last_name', 'Фамилия', 'text', { required: true }), f('egn', 'ЕГН'), sel('gender', 'Пол', ['мъж', 'жена']), f('birth_date', 'Дата на раждане', 'date'), ref('position_ref', 'Длъжност (справочник)', 'positions', { virtual: true, help: 'Изберете от номенклатурата на длъжностите.' }), f('position', 'Длъжност', 'text'), sel('category', 'Категория персонал', ['педагогически', 'непедагогически']), f('degree', 'Образователна степен'), f('qualification', 'Професионална квалификация'), sel('pks', 'ПКС', ['', 'I ПКС', 'II ПКС', 'III ПКС', 'IV ПКС', 'V ПКС']), f('experience_years', 'Трудов стаж (години)', 'number'), sel('employment_type', 'Трудово правоотношение', ['основен трудов договор', 'втори трудов договор', 'граждански договор', 'заместване']), f('rate', 'Щатна заетост', 'number'), f('weekly_hours', 'Седмична натовареност', 'number'), f('hire_date', 'Дата на назначаване', 'date'), f('release_date', 'Дата на освобождаване', 'date'), sel('status', 'Статус', ['активен', 'в отпуск', 'освободен']), f('email', 'Електронна поща'), f('phone', 'Телефон'), f('is_teacher', 'Педагогически специалист', 'checkbox'), f('note', 'Бележка', 'textarea')],
    search: ['first_name', 'middle_name', 'last_name', 'position'], order: 't.category, t.last_name', filters: [{ key: 'category', label: 'Категория', options: ['педагогически', 'непедагогически'] }, { key: 'status', label: 'Статус', options: ['активен', 'в отпуск', 'освободен'] }],
  },
  staff_qualifications: {
    label: 'Квалификации', group: 'Персонал', icon: 'award',
    sql: 'SELECT t.*, (s.first_name || \' \' || s.last_name) AS staff_name FROM staff_qualifications t LEFT JOIN staff s ON s.id = t.staff_id',
    columns: [col('staff_name', 'Служител'), col('kind', 'Вид'), col('name', 'Наименование'), col('institution', 'Институция'), col('credits', 'Кредити'), col('date_to', 'Дата')],
    fields: [ref('staff_id', 'Служител', 'staff', { required: true }), sel('kind', 'Вид', ['ПКС', 'квалификационен курс', 'специализация', 'обучение']), f('name', 'Наименование', 'text', { required: true }), f('institution', 'Институция'), f('credits', 'Кредити', 'number'), f('date_from', 'От', 'date'), f('date_to', 'До', 'date'), f('note', 'Бележка', 'textarea')],
    search: ['name'], order: 't.id DESC', filters: [{ key: 'staff_id', label: 'Служител', ref: 'staff' }],
  },
  staff_assignments: {
    label: 'Назначения и освобождавания', group: 'Персонал', icon: 'file',
    sql: 'SELECT t.*, (s.first_name || \' \' || s.last_name) AS staff_name, y.name AS year_name FROM staff_assignments t LEFT JOIN staff s ON s.id = t.staff_id LEFT JOIN academic_years y ON y.id = t.year_id',
    columns: [col('staff_name', 'Служител'), col('kind', 'Вид'), col('position', 'Длъжност'), col('rate', 'Щат'), col('weekly_hours', 'Часове'), col('order_no', 'Заповед'), col('order_date', 'Дата')],
    fields: [ref('staff_id', 'Служител', 'staff', { required: true }), ref('year_id', 'Учебна година', 'academic_years'), f('position', 'Длъжност'), f('rate', 'Щатна заетост', 'number'), f('weekly_hours', 'Седмична натовареност', 'number'), sel('kind', 'Вид', ['назначение', 'освобождаване', 'заместване']), f('order_no', 'Заповед №'), f('order_date', 'Дата на заповед', 'date'), f('from_date', 'От', 'date'), f('to_date', 'До', 'date'), f('note', 'Бележка', 'textarea')],
    search: ['order_no'], order: 't.id DESC', filters: [{ key: 'staff_id', label: 'Служител', ref: 'staff' }, { key: 'kind', label: 'Вид', options: ['назначение', 'освобождаване', 'заместване'] }],
  },
  positions: {
    label: 'Номенклатура на длъжностите', group: 'Персонал', icon: 'list',
    sql: 'SELECT t.*, (SELECT COUNT(*) FROM staff s WHERE s.position = t.name) AS staff_count FROM positions t',
    columns: [col('name', 'Длъжност'), col('category', 'Категория'), col('staff_count', 'Служители')],
    fields: [f('name', 'Наименование', 'text', { required: true }), sel('category', 'Категория', ['педагогически', 'непедагогически']), f('note', 'Бележка')],
    search: ['name'], order: 't.category, t.name',
  },

  // ============ ДНЕВНИК ============
  lessons: {
    label: 'Учебни занятия', group: 'Дневник', icon: 'book',
    sql: `SELECT t.*, c.name AS class_name, s.name AS subject_name, (st.first_name || ' ' || st.last_name) AS teacher_name
          FROM lessons t LEFT JOIN classes c ON c.id = t.class_id LEFT JOIN subjects s ON s.id = t.subject_id
          LEFT JOIN staff st ON st.id = t.teacher_id`,
    columns: [col('date', 'Дата'), col('class_name', 'Паралелка'), col('period_no', 'Час'), col('subject_name', 'Предмет'), col('topic', 'Тема'), col('teacher_name', 'Учител'), col('kind', 'Вид')],
    fields: [f('date', 'Дата', 'date', { required: true }), ref('class_id', 'Паралелка', 'classes', { required: true }), ref('subject_id', 'Предмет', 'subjects'), ref('teacher_id', 'Учител', 'staff'), f('period_no', 'Час', 'number'), f('topic', 'Тема на урока', 'textarea', { required: true }), f('homework', 'Домашна работа', 'textarea'), sel('kind', 'Вид', ['редовен', 'лекторски', 'заместване', 'консултация']), ref('substitute_for_id', 'Замества учител', 'staff'), f('notes', 'Бележки', 'textarea')],
    search: ['topic'], order: 't.date DESC, t.period_no', filters: [{ key: 'class_id', label: 'Паралелка', ref: 'classes' }, { key: 'subject_id', label: 'Предмет', ref: 'subjects' }, { key: 'teacher_id', label: 'Учител', ref: 'staff' }],
  },
  grades: {
    label: 'Оценки', group: 'Дневник', icon: 'star',
    sql: `SELECT t.*, (s.first_name || ' ' || s.last_name) AS student_name, sub.name AS subject_name, c.name AS class_name,
            (st.first_name || ' ' || st.last_name) AS teacher_name
          FROM grades t LEFT JOIN students s ON s.id = t.student_id LEFT JOIN subjects sub ON sub.id = t.subject_id
          LEFT JOIN classes c ON c.id = t.class_id LEFT JOIN staff st ON st.id = t.teacher_id`,
    columns: [col('date', 'Дата'), col('student_name', 'Ученик'), col('class_name', 'Паралелка'), col('subject_name', 'Предмет'), col('value', 'Оценка'), col('text_value', 'Качествена'), col('kind', 'Вид'), col('teacher_name', 'Учител')],
    fields: [ref('student_id', 'Ученик', 'students', { required: true }), ref('subject_id', 'Предмет', 'subjects', { required: true }), ref('class_id', 'Паралелка', 'classes'), f('value', 'Оценка (2–6)', 'number'), f('text_value', 'Качествена оценка'), sel('kind', 'Вид', ['текуща', 'срочна', 'годишна', 'качествена']), f('date', 'Дата', 'date', { required: true }), ref('term_id', 'Срок', 'terms'), f('note', 'Бележка')],
    search: [], order: 't.date DESC', filters: [{ key: 'class_id', label: 'Паралелка', ref: 'classes' }, { key: 'subject_id', label: 'Предмет', ref: 'subjects' }, { key: 'kind', label: 'Вид', options: ['текуща', 'срочна', 'годишна', 'качествена'] }],
  },
  absences: {
    label: 'Отсъствия', group: 'Дневник', icon: 'clock',
    sql: `SELECT t.*, (s.first_name || ' ' || s.last_name) AS student_name, sub.name AS subject_name, c.name AS class_name
          FROM absences t LEFT JOIN students s ON s.id = t.student_id LEFT JOIN subjects sub ON sub.id = t.subject_id
          LEFT JOIN classes c ON c.id = t.class_id`,
    columns: [col('date', 'Дата'), col('student_name', 'Ученик'), col('class_name', 'Паралелка'), col('subject_name', 'Предмет'), col('kind', 'Вид'), col('reason', 'Причина'), col('document_no', 'Документ')],
    fields: [ref('student_id', 'Ученик', 'students', { required: true }), f('date', 'Дата', 'date', { required: true }), ref('class_id', 'Паралелка', 'classes'), ref('subject_id', 'Предмет', 'subjects'), sel('kind', 'Вид', ['извинено', 'неизвинено', 'закъснение']), f('reason', 'Причина'), f('document_no', 'Документ №'), f('note', 'Бележка')],
    search: ['reason'], order: 't.date DESC', filters: [{ key: 'class_id', label: 'Паралелка', ref: 'classes' }, { key: 'kind', label: 'Вид', options: ['извинено', 'неизвинено', 'закъснение'] }],
  },
  remarks: {
    label: 'Отзиви, похвали и забележки', group: 'Дневник', icon: 'message',
    sql: 'SELECT t.*, (s.first_name || \' \' || s.last_name) AS student_name, sub.name AS subject_name, (st.first_name || \' \' || st.last_name) AS author_name FROM remarks t LEFT JOIN students s ON s.id = t.student_id LEFT JOIN subjects sub ON sub.id = t.subject_id LEFT JOIN staff st ON st.id = t.author_id',
    columns: [col('date', 'Дата'), col('student_name', 'Ученик'), col('kind', 'Вид'), col('text', 'Текст'), col('author_name', 'Автор')],
    fields: [ref('student_id', 'Ученик', 'students', { required: true }), sel('kind', 'Вид', ['отзив', 'похвала', 'забележка']), f('text', 'Текст', 'textarea', { required: true }), f('date', 'Дата', 'date'), ref('subject_id', 'Предмет', 'subjects'), ref('author_id', 'Автор', 'staff')],
    search: ['text'], order: 't.date DESC', filters: [{ key: 'kind', label: 'Вид', options: ['отзив', 'похвала', 'забележка'] }],
  },
  homework: {
    label: 'Домашни работи', group: 'Дневник', icon: 'edit',
    sql: 'SELECT t.*, c.name AS class_name, sub.name AS subject_name, (st.first_name || \' \' || st.last_name) AS teacher_name FROM homework t LEFT JOIN classes c ON c.id = t.class_id LEFT JOIN subjects sub ON sub.id = t.subject_id LEFT JOIN staff st ON st.id = t.teacher_id',
    columns: [col('assigned_date', 'Възложена'), col('class_name', 'Паралелка'), col('subject_name', 'Предмет'), col('text', 'Задача'), col('due_date', 'Срок')],
    fields: [ref('class_id', 'Паралелка', 'classes', { required: true }), ref('subject_id', 'Предмет', 'subjects'), f('text', 'Задача', 'textarea', { required: true }), f('assigned_date', 'Дата на възлагане', 'date'), f('due_date', 'Срок', 'date'), ref('teacher_id', 'Учител', 'staff')],
    search: ['text'], order: 't.id DESC', filters: [{ key: 'class_id', label: 'Паралелка', ref: 'classes' }],
  },
  assessments: {
    label: 'Контролни и класни работи', group: 'Дневник', icon: 'clipboard',
    sql: 'SELECT t.*, c.name AS class_name, sub.name AS subject_name, (st.first_name || \' \' || st.last_name) AS teacher_name FROM assessments t LEFT JOIN classes c ON c.id = t.class_id LEFT JOIN subjects sub ON sub.id = t.subject_id LEFT JOIN staff st ON st.id = t.teacher_id',
    columns: [col('date', 'Дата'), col('class_name', 'Паралелка'), col('subject_name', 'Предмет'), col('kind', 'Вид'), col('title', 'Тема'), col('teacher_name', 'Учител')],
    fields: [ref('class_id', 'Паралелка', 'classes', { required: true }), ref('subject_id', 'Предмет', 'subjects'), sel('kind', 'Вид', ['контролна', 'класна', 'изпитване', 'самостоятелна']), f('date', 'Дата', 'date'), f('title', 'Тема', 'text', { required: true }), ref('teacher_id', 'Учител', 'staff'), ref('term_id', 'Срок', 'terms'), f('note', 'Бележка', 'textarea')],
    search: ['title'], order: 't.date DESC', filters: [{ key: 'class_id', label: 'Паралелка', ref: 'classes' }, { key: 'kind', label: 'Вид', options: ['контролна', 'класна', 'изпитване', 'самостоятелна'] }],
  },
  teacher_absences: {
    label: 'Учителски отсъствия', group: 'Дневник', icon: 'clock',
    sql: 'SELECT t.*, (s.first_name || \' \' || s.last_name) AS staff_name, (sub.first_name || \' \' || sub.last_name) AS substitute_name FROM teacher_absences t LEFT JOIN staff s ON s.id = t.staff_id LEFT JOIN staff sub ON sub.id = t.substitute_id',
    columns: [col('staff_name', 'Учител'), col('date_from', 'От'), col('date_to', 'До'), col('kind', 'Вид'), col('reason', 'Причина'), col('substitute_name', 'Заместващ')],
    fields: [ref('staff_id', 'Учител', 'staff', { required: true }), f('date_from', 'От дата', 'date', { required: true }), f('date_to', 'До дата', 'date', { required: true }), sel('kind', 'Вид', ['болничен', 'отпуск', 'обучение', 'друго']), f('reason', 'Причина'), ref('substitute_id', 'Заместващ учител', 'staff'), f('document_no', 'Документ №'), f('note', 'Бележка', 'textarea')],
    search: ['reason'], order: 't.date_from DESC', filters: [{ key: 'staff_id', label: 'Учител', ref: 'staff' }],
  },

  // ============ ДОКУМЕНТАЦИЯ ============
  documents: {
    label: 'Регистър на документите', group: 'Документация', icon: 'file',
    sql: 'SELECT t.*, r.name AS register_name, (s.first_name || \' \' || s.last_name) AS student_name FROM documents t LEFT JOIN document_registers r ON r.id = t.register_id LEFT JOIN students s ON s.id = t.student_id',
    columns: [col('number', 'Номер'), col('date', 'Дата'), col('kind', 'Вид'), col('title', 'Наименование'), col('student_name', 'Ученик'), col('status', 'Статус'), col('archived', 'Архив', { type: 'bool' })],
    fields: [ref('register_id', 'Регистър', 'document_registers'), sel('kind', 'Вид документ', ['заповед', 'протокол', 'удостоверение', 'служебна бележка', 'дубликат', 'друг']), f('number', 'Номер', 'text', { help: 'Оставено празно – номерът се генерира автоматично по регистъра.' }), f('date', 'Дата', 'date'), f('title', 'Наименование', 'text', { required: true }), f('correspondent', 'Кореспондент'), ref('student_id', 'Ученик', 'students'), ref('staff_id', 'Служител', 'staff'), f('file_ref', 'Електронен носител / папка'), sel('status', 'Статус', ['издаден', 'заличен', 'анулиран']), f('archived', 'Архивиран', 'checkbox'), f('note', 'Бележка', 'textarea')],
    search: ['number', 'title', 'correspondent'], order: 't.date DESC, t.id DESC', filters: [{ key: 'kind', label: 'Вид', options: ['заповед', 'протокол', 'удостоверение', 'служебна бележка', 'дубликат', 'друг'] }, { key: 'archived', label: 'Архив', options: [{ value: 1, label: 'да' }, { value: 0, label: 'не' }] }, { key: 'student_id', label: 'Ученик', ref: 'students' }],
    noDelete: true,
  },
  document_registers: {
    label: 'Регистри', group: 'Документация', icon: 'book',
    sql: 'SELECT t.*, (SELECT COUNT(*) FROM documents d WHERE d.register_id = t.id) AS docs_count, (SELECT last_number FROM document_sequences q WHERE q.register_id = t.id) AS last_number FROM document_registers t',
    columns: [col('code', 'Код'), col('name', 'Регистър'), col('retention', 'Срок на съхранение'), col('docs_count', 'Документи'), col('last_number', 'Последен №')],
    fields: [f('code', 'Код', 'text', { required: true }), f('name', 'Наименование', 'text', { required: true }), f('retention', 'Срок на съхранение'), f('note', 'Бележка', 'textarea')],
    search: ['code', 'name'], order: 't.code',
  },

  // ============ ОЦЕНКА ============
  self_evaluations: {
    label: 'Самооценка на институцията', group: 'Оценка и самооценка', icon: 'target',
    sql: 'SELECT t.*, y.name AS year_name, (SELECT COUNT(*) FROM self_eval_criteria c WHERE c.eval_id = t.id) AS criteria_count, (SELECT ROUND(AVG(c.score),2) FROM self_eval_criteria c WHERE c.eval_id = t.id) AS avg_score FROM self_evaluations t LEFT JOIN academic_years y ON y.id = t.year_id',
    columns: [col('year_name', 'Учебна година'), col('status', 'Статус'), col('criteria_count', 'Критерии'), col('avg_score', 'Средна оценка'), col('approved_at', 'Утвърдена')],
    fields: [ref('year_id', 'Учебна година', 'academic_years'), sel('status', 'Статус', ['чернова', 'в процес', 'приключена']), f('summary', 'Обобщение', 'textarea'), f('strengths', 'Силни страни', 'textarea'), f('weaknesses', 'Слабости', 'textarea')],
    search: [], order: 't.id DESC',
  },
  self_eval_criteria: {
    label: 'Критерии и индикатори', group: 'Оценка и самооценка', icon: 'check',
    sql: 'SELECT t.*, (e.year_id) AS year_id FROM self_eval_criteria t LEFT JOIN self_evaluations e ON e.id = t.eval_id',
    columns: [col('area', 'Област'), col('criterion', 'Критерий'), col('indicator', 'Индикатор'), col('score', 'Оценка (1–4)')],
    fields: [ref('eval_id', 'Самооценка', 'self_evaluations', { required: true }), sel('area', 'Област', ['Управление', 'Образователна среда', 'Педагогически резултати', 'Учебен процес', 'Взаимодействие с родители', 'Квалификация на персонала']), f('criterion', 'Критерий', 'text', { required: true }), f('indicator', 'Индикатор'), f('score', 'Оценка', 'number'), f('evidence', 'Доказателства', 'textarea'), f('note', 'Бележка', 'textarea')],
    search: ['criterion'], order: 't.id', filters: [{ key: 'eval_id', label: 'Самооценка', ref: 'self_evaluations' }],
  },
  improvement_actions: {
    label: 'План за подобрение', group: 'Оценка и самооценка', icon: 'target',
    sql: 'SELECT t.*, (s.first_name || \' \' || s.last_name) AS responsible_name FROM improvement_actions t LEFT JOIN staff s ON s.id = t.responsible_id',
    columns: [col('measure', 'Мярка'), col('responsible_name', 'Отговорник'), col('deadline', 'Срок'), col('status', 'Статус')],
    fields: [ref('eval_id', 'Самооценка', 'self_evaluations'), f('measure', 'Мярка', 'textarea', { required: true }), ref('responsible_id', 'Отговорно лице', 'staff'), f('deadline', 'Срок', 'date'), sel('status', 'Статус', ['планирана', 'в изпълнение', 'изпълнена']), f('report', 'Отчет за изпълнението', 'textarea')],
    search: ['measure'], order: 't.deadline', filters: [{ key: 'status', label: 'Статус', options: ['планирана', 'в изпълнение', 'изпълнена'] }],
  },

  // ============ ПОДКРЕПА ============
  support_plans: {
    label: 'Планове за подкрепа', group: 'Подкрепа за личностно развитие', icon: 'heart', restricted: true,
    sql: 'SELECT t.*, (s.first_name || \' \' || s.last_name) AS student_name, y.name AS year_name FROM support_plans t LEFT JOIN students s ON s.id = t.student_id LEFT JOIN academic_years y ON y.id = t.year_id',
    columns: [col('student_name', 'Ученик'), col('kind', 'Вид подкрепа'), col('year_name', 'Учебна година'), col('status', 'Статус'), col('start_date', 'От')],
    fields: [ref('student_id', 'Ученик', 'students', { required: true }), ref('year_id', 'Учебна година', 'academic_years'), sel('kind', 'Вид', ['обща', 'допълнителна']), f('start_date', 'От дата', 'date'), f('end_date', 'До дата', 'date'), f('goals', 'Цели', 'textarea'), f('measures', 'Мерки', 'textarea'), f('progress', 'Напредък', 'textarea'), sel('status', 'Статус', ['активен', 'приключен'])],
    search: [], order: 't.id DESC', filters: [{ key: 'kind', label: 'Вид', options: ['обща', 'допълнителна'] }],
  },
  support_team: {
    label: 'Екипи за подкрепа', group: 'Подкрепа за личностно развитие', icon: 'users', restricted: true,
    sql: 'SELECT t.*, (s.first_name || \' \' || s.last_name) AS staff_name, (st.first_name || \' \' || st.last_name) AS student_name FROM support_team t LEFT JOIN staff s ON s.id = t.staff_id LEFT JOIN support_plans p ON p.id = t.plan_id LEFT JOIN students st ON st.id = p.student_id',
    columns: [col('student_name', 'Ученик'), col('staff_name', 'Специалист'), col('role', 'Роля')],
    fields: [ref('plan_id', 'План за подкрепа', 'support_plans', { required: true }), ref('staff_id', 'Специалист', 'staff'), f('role', 'Роля в екипа')],
    search: [], order: 't.id', filters: [{ key: 'plan_id', label: 'План', ref: 'support_plans' }],
  },
  consultations: {
    label: 'Консултации', group: 'Подкрепа за личностно развитие', icon: 'message', restricted: true,
    sql: 'SELECT t.*, (s.first_name || \' \' || s.last_name) AS student_name, (st.first_name || \' \' || st.last_name) AS staff_name FROM consultations t LEFT JOIN students s ON s.id = t.student_id LEFT JOIN staff st ON st.id = t.staff_id',
    columns: [col('date', 'Дата'), col('student_name', 'Ученик'), col('staff_name', 'Специалист'), col('kind', 'Вид'), col('topic', 'Тема')],
    fields: [ref('student_id', 'Ученик', 'students'), ref('staff_id', 'Специалист', 'staff'), f('date', 'Дата', 'date'), sel('kind', 'Вид', ['консултация', 'работа с родители']), f('topic', 'Тема'), f('notes', 'Бележки', 'textarea')],
    search: ['topic'], order: 't.date DESC', filters: [{ key: 'kind', label: 'Вид', options: ['консултация', 'работа с родители'] }],
  },

  // ============ ЕКСКУРЗИИ ============
  excursions: {
    label: 'Екскурзии', group: 'Екскурзии и извънучилищни дейности', icon: 'map',
    sql: 'SELECT t.*, c.name AS class_name, (s.first_name || \' \' || s.last_name) AS leader_name FROM excursions t LEFT JOIN classes c ON c.id = t.class_id LEFT JOIN staff s ON s.id = t.leader_id',
    columns: [col('number', '№'), col('title', 'Наименование'), col('class_name', 'Паралелка'), col('destination', 'Дестинация'), col('date_from', 'От'), col('date_to', 'До'), col('status', 'Статус')],
    fields: [f('title', 'Наименование', 'text', { required: true }), ref('class_id', 'Паралелка', 'classes'), f('destination', 'Дестинация'), f('route', 'Маршрут', 'textarea'), f('date_from', 'От дата', 'date'), f('date_to', 'До дата', 'date'), sel('transport_kind', 'Вид превоз', ['автобус', 'влак', 'друг']), f('carrier', 'Превозвач'), f('carrier_seat', 'Седалище на превозвача'), ref('leader_id', 'Ръководител', 'staff'), f('participants_count', 'Брой участници', 'number'), sel('status', 'Статус', ['чернова', 'очаква одобрение', 'одобрена', 'отказана', 'изтекъл срок']), f('approver', 'Одобрил (РУО)'), f('note', 'Бележка', 'textarea')],
    search: ['title', 'destination'], order: 't.id DESC', filters: [{ key: 'status', label: 'Статус', options: ['чернова', 'очаква одобрение', 'одобрена', 'отказана', 'изтекъл срок'] }, { key: 'class_id', label: 'Паралелка', ref: 'classes' }],
  },
  excursion_participants: {
    label: 'Участници в екскурзии', group: 'Екскурзии и извънучилищни дейности', icon: 'users',
    sql: 'SELECT t.*, (s.first_name || \' \' || s.last_name) AS student_name, e.title AS excursion_title FROM excursion_participants t LEFT JOIN students s ON s.id = t.student_id LEFT JOIN excursions e ON e.id = t.excursion_id',
    columns: [col('excursion_title', 'Екскурзия'), col('student_name', 'Ученик'), col('consent', 'Съгласие', { type: 'bool' })],
    fields: [ref('excursion_id', 'Екскурзия', 'excursions', { required: true }), ref('student_id', 'Ученик', 'students', { required: true }), f('consent', 'Съгласие от родител', 'checkbox')],
    search: [], order: 't.id', filters: [{ key: 'excursion_id', label: 'Екскурзия', ref: 'excursions' }],
  },

  // ============ АДМИНИСТРАЦИЯ ============
  users: {
    label: 'Потребители', group: 'Администрация', icon: 'key',
    sql: `SELECT t.id, t.username, t.full_name, t.email, t.role, t.active, t.created_at, t.last_login_at,
            t.staff_id, t.student_id, t.parent_id,
            (SELECT group_concat(ur.role, ', ') FROM user_roles ur WHERE ur.user_id = t.id) AS roles
          FROM users t`,
    columns: [col('username', 'Потребителско име'), col('full_name', 'Име'), col('role', 'Основна роля'), col('roles', 'Роли'), col('email', 'Електронна поща'), col('active', 'Активен', { type: 'bool' }), col('last_login_at', 'Последен вход')],
    fields: [f('username', 'Потребителско име', 'text', { required: true }), f('full_name', 'Име', 'text', { required: true }), f('email', 'Електронна поща'), sel('role', 'Основна роля', Object.keys(ROLES)), { key: 'roles', label: 'Допълнителни роли', type: 'multi', options: Object.keys(ROLES), span: 2, help: 'Могат да се изберат няколко роли – например учител и класен ръководител. Основната роля винаги се добавя.' }, ref('staff_id', 'Служител', 'staff'), ref('student_id', 'Ученик', 'students'), ref('parent_id', 'Родител', 'parents'), { key: 'active', label: 'Активен', type: 'checkbox', default: true }, f('password', 'Парола', 'password', { help: 'Минимум 8 символа. При редакция оставете празно, за да запазите текущата парола.' })],
    search: ['username', 'full_name'], order: 't.role, t.username', filters: [{ key: 'role', label: 'Роля', options: Object.keys(ROLES) }, { key: 'active', label: 'Активен', options: [{ value: 1, label: 'да' }, { value: 0, label: 'не' }] }],
    noDelete: true,
  },
  role_delegations: {
    label: 'Делегиране на права', group: 'Администрация', icon: 'shield',
    sql: 'SELECT t.*, u.full_name AS user_name, g.full_name AS granted_by_name FROM role_delegations t LEFT JOIN users u ON u.id = t.user_id LEFT JOIN users g ON g.id = t.granted_by',
    columns: [col('user_name', 'Потребител'), col('scope', 'Обхват'), col('actions', 'Действия'), col('from_date', 'От'), col('to_date', 'До')],
    fields: [ref('user_id', 'Потребител', 'users', { required: true }), f('scope', 'Обхват (ресурс или journal:<id>)', 'text', { required: true }), sel('actions', 'Действия', ['read', 'read,write']), f('from_date', 'От', 'date'), f('to_date', 'До', 'date'), f('note', 'Бележка')],
    search: ['scope'], order: 't.id DESC',
  },
  audit_log: {
    label: 'Регистър на действията', group: 'Администрация', icon: 'activity',
    sql: 'SELECT t.* FROM audit_log t',
    columns: [col('at', 'Дата и час'), col('username', 'Потребител'), col('action', 'Действие'), col('entity', 'Обект'), col('entity_id', 'ID'), col('details', 'Детайли')],
    fields: [], search: ['username', 'entity'], order: 't.id DESC', readOnly: true,
    filters: [{ key: 'action', label: 'Действие', options: ['create', 'update', 'delete', 'login', 'export', 'approve'] }],
  },
  login_history: {
    label: 'История на влизанията', group: 'Администрация', icon: 'activity',
    sql: 'SELECT t.*, u.full_name FROM login_history t LEFT JOIN users u ON u.id = t.user_id',
    columns: [col('at', 'Дата и час'), col('username', 'Потребител'), col('ip', 'IP адрес'), col('success', 'Успешен', { type: 'bool' })],
    fields: [], search: ['username'], order: 't.id DESC', readOnly: true,
  },
  tickets: {
    label: 'Заявки за поддръжка', group: 'Администрация', icon: 'help',
    sql: 'SELECT t.*, u.full_name AS author_name, (s.first_name || \' \' || s.last_name) AS assignee_name FROM tickets t LEFT JOIN users u ON u.id = t.created_by LEFT JOIN staff s ON s.id = t.assigned_to',
    columns: [col('number', '№'), col('subject', 'Тема'), col('category', 'Категория'), col('priority', 'Приоритет'), col('status', 'Статус'), col('author_name', 'Подал'), col('assignee_name', 'Отговорник'), col('created_at', 'Създадена')],
    fields: [f('subject', 'Тема', 'text', { required: true }), f('description', 'Описание', 'textarea'), sel('category', 'Категория', ['грешка', 'заявка', 'достъп', 'друго']), sel('priority', 'Приоритет', ['нисък', 'нормален', 'висок', 'критичен']), sel('status', 'Статус', ['нова', 'в процес', 'решена', 'затворена']), ref('assigned_to', 'Отговорник', 'staff')],
    search: ['subject', 'number'], order: 't.id DESC', filters: [{ key: 'status', label: 'Статус', options: ['нова', 'в процес', 'решена', 'затворена'] }],
  },
  ticket_messages: {
    label: 'Комуникация по заявки', group: 'Администрация', icon: 'message',
    sql: 'SELECT t.*, tk.number AS ticket_number, u.full_name AS author_name FROM ticket_messages t LEFT JOIN tickets tk ON tk.id = t.ticket_id LEFT JOIN users u ON u.id = t.author_id',
    columns: [col('ticket_number', 'Заявка'), col('at', 'Дата'), col('author_name', 'Автор'), col('text', 'Съобщение')],
    fields: [ref('ticket_id', 'Заявка', 'tickets', { required: true }), f('text', 'Съобщение', 'textarea', { required: true })],
    search: ['text'], order: 't.id DESC', filters: [{ key: 'ticket_id', label: 'Заявка', ref: 'tickets' }],
  },
  faq: {
    label: 'Често задавани въпроси', group: 'Администрация', icon: 'help',
    sql: 'SELECT t.* FROM faq t',
    columns: [col('category', 'Категория'), col('question', 'Въпрос'), col('answer', 'Отговор')],
    fields: [f('category', 'Категория'), f('question', 'Въпрос', 'text', { required: true }), f('answer', 'Отговор', 'textarea')],
    search: ['question', 'answer'], order: 't.category, t.id',
  },
  system_notices: {
    label: 'Технически известия', group: 'Администрация', icon: 'bell',
    sql: 'SELECT t.* FROM system_notices t',
    columns: [col('title', 'Заглавие'), col('published_at', 'Публикувано'), col('active', 'Активно', { type: 'bool' })],
    fields: [f('title', 'Заглавие', 'text', { required: true }), f('body', 'Съдържание', 'textarea'), f('active', 'Активно', 'checkbox')],
    search: ['title'], order: 't.id DESC',
  },
  messages: {
    label: 'Съобщения', group: 'Администрация', icon: 'mail',
    sql: 'SELECT t.*, u.full_name AS from_name, r.full_name AS to_name FROM messages t LEFT JOIN users u ON u.id = t.from_user_id LEFT JOIN users r ON r.id = t.to_user_id',
    columns: [col('sent_at', 'Дата'), col('from_name', 'От'), col('to_name', 'До'), col('subject', 'Тема'), col('read_at', 'Прочетено')],
    fields: [ref('to_user_id', 'До', 'users', { required: true }), f('subject', 'Тема'), f('body', 'Съобщение', 'textarea', { required: true })],
    search: ['subject', 'body'], order: 't.id DESC',
  },

  // ==================== МОДУЛИ ПО ОФИЦИАЛНИТЕ ВИДЕА НА МОН ====================
  physical_areas: {
    label: 'Зони за спорт и плувни басейни', group: 'Физическа среда', icon: 'map',
    sql: `SELECT t.*, CASE WHEN t.functioning = 1 THEN 'функционира' ELSE 'не функционира' END AS functioning_label
          FROM physical_areas t`,
    columns: [col('area_type', 'Вид зона'), col('building', 'Сграда'), col('name', 'Наименование'), col('area_sqm', 'Площ (м²)'), col('stage', 'Етап'), col('functioning_label', 'Състояние'), col('reason_not_functioning', 'Причина')],
    fields: [sel('area_type', 'Вид зона', ['закрита зона за спорт', 'закрит плувен басейн', 'зала за спорт и музикални занимания', 'зала с плувен басейн'], { required: true }), f('building', 'Сграда'), f('name', 'Наименование', 'text', { required: true }), f('purpose', 'Предназначение'), f('area_sqm', 'Площ (м²)', 'number'), sel('stage', 'Етап на обучение', ['начален', 'прогимназиален', 'гимназиален', 'всички']), f('functioning', 'Функционира', 'checkbox', { default: true }), f('reason_not_functioning', 'Причина за нефункциониране'), f('note', 'Допълнителна информация', 'textarea')],
    search: ['name', 'building', 'purpose'], order: 't.area_type, t.name',
    filters: [{ key: 'area_type', label: 'Вид зона', options: ['закрита зона за спорт', 'закрит плувен басейн', 'зала за спорт и музикални занимания', 'зала с плувен басейн'] }, { key: 'functioning', label: 'Състояние', options: [{ value: 1, label: 'функционира' }, { value: 0, label: 'не функционира' }] }],
  },
  textbooks: {
    label: 'Учебници', group: 'Учебници', icon: 'book',
    sql: `SELECT t.*, s.name AS subject_name, (st.first_name || ' ' || st.last_name) AS teacher_name
          FROM textbooks t LEFT JOIN subjects s ON s.id = t.subject_id LEFT JOIN staff st ON st.id = t.teacher_id`,
    columns: [col('grade', 'Клас', { cls: 'num' }), col('subject_name', 'Предмет'), col('title', 'Учебник'), col('author', 'Автор'), col('publisher', 'Издателство'), col('publish_year', 'Година'), col('electronic', 'Електронен', { type: 'bool' })],
    fields: [f('grade', 'Клас', 'number', { required: true }), ref('subject_id', 'Учебен предмет', 'subjects', { required: true }), f('title', 'Наименование на учебника', 'text', { required: true }), f('author', 'Автор'), f('publisher', 'Издателство'), f('publish_year', 'Година на издаване', 'number'), f('electronic', 'Електронно четим', 'checkbox'), ref('teacher_id', 'Преподавател', 'staff'), f('note', 'Бележка', 'textarea')],
    search: ['title', 'author', 'publisher'], order: 't.grade, t.title',
    filters: [{ key: 'grade', label: 'Клас', options: [1,2,3,4,5,6,7,8,9,10,11,12] }, { key: 'subject_id', label: 'Предмет', ref: 'subjects' }],
  },
  professions: {
    label: 'Списък на професиите', group: 'Списък на професиите', icon: 'list',
    sql: 'SELECT t.* FROM professions t',
    columns: [col('code', 'Код'), col('name', 'Професия'), col('direction', 'Професионално направление'), col('level', 'Степен'), col('list_year', 'Списък от'), col('active', 'Активна', { type: 'bool' })],
    fields: [f('code', 'Код'), f('name', 'Професия', 'text', { required: true }), f('direction', 'Професионално направление'), sel('level', 'Степен на професионална квалификация', [1, 2, 3], { help: 'Според списъка на професиите от 2024 г.' }), f('list_year', 'Списък от година', 'number', { default: 2024 }), f('active', 'Активна', 'checkbox', { default: true })],
    search: ['code', 'name', 'direction'], order: 't.name',
    filters: [{ key: 'level', label: 'Степен', options: [1, 2, 3] }, { key: 'list_year', label: 'Списък от', options: [2024, 2023] }],
  },
  document_requests: {
    label: 'Заявки за документи', group: 'Документация', icon: 'file',
    sql: `SELECT t.*, d.code AS register_code, c.name AS class_name FROM document_requests t
          LEFT JOIN document_registers d ON d.id = t.register_id LEFT JOIN classes c ON c.id = t.class_id`,
    columns: [col('request_no', 'Заявка №'), col('document_type', 'Документ'), col('register_code', 'Регистър'), col('class_name', 'Паралелка'), col('status', 'Статус'), col('submitted_at', 'Подадена')],
    fields: [f('request_no', 'Заявка №'), f('document_type', 'Вид документ', 'text', { required: true }), ref('register_id', 'Регистър', 'document_registers'), ref('class_id', 'Паралелка', 'classes'), sel('status', 'Статус', ['чернова', 'подадена', 'одобрена', 'отхвърлена'], { default: 'чернова' }), f('submitted_at', 'Подадена на', 'date'), f('note', 'Бележка', 'textarea')],
    search: ['request_no', 'document_type'], order: 't.id DESC',
    filters: [{ key: 'status', label: 'Статус', options: ['чернова', 'подадена', 'одобрена', 'отхвърлена'] }],
  },
  destruction_protocols: {
    label: 'Протоколи за унищожаване', group: 'Документация', icon: 'clipboard',
    sql: `SELECT t.*, d.code AS register_code FROM destruction_protocols t LEFT JOIN document_registers d ON d.id = t.register_id`,
    columns: [col('protocol_no', 'Протокол №'), col('date', 'Дата'), col('register_code', 'Регистър'), col('document_count', 'Документи'), col('reason', 'Основание')],
    fields: [f('protocol_no', 'Протокол №'), f('date', 'Дата', 'date'), ref('register_id', 'Регистър', 'document_registers'), f('document_count', 'Брой документи', 'number'), f('reason', 'Основание'), f('note', 'Бележка', 'textarea')],
    search: ['protocol_no', 'reason'], order: 't.date DESC, t.id DESC',
  },
  print_templates: {
    label: 'Шаблони за печат', group: 'Документация', icon: 'layers',
    sql: 'SELECT t.* FROM print_templates t',
    columns: [col('name', 'Шаблон'), col('document_type', 'Документ'), col('form_code', 'Печатна форма'), col('page_side', 'Страница'), col('active', 'Активен', { type: 'bool' })],
    fields: [f('name', 'Наименование на шаблона', 'text', { required: true }), f('document_type', 'Вид документ'), f('form_code', 'Печатна форма / издание на бланката'), f('font', 'Шрифт'), f('margin_left', 'Отляво (mm)', 'number'), f('margin_right', 'Отдясно (mm)', 'number'), f('margin_top', 'Отгоре (mm)', 'number'), f('margin_bottom', 'Отдолу (mm)', 'number'), sel('page_side', 'Страница', ['лице', 'гръб', 'ляво', 'дясно'], { default: 'лице' }), f('default_text', 'Текст по подразбиране', 'textarea'), f('active', 'Активен', 'checkbox', { default: true })],
    search: ['name', 'document_type', 'form_code'], order: 't.name',
  },
  list_submissions: {
    label: 'Подаване на списък-образци', group: 'Документация', icon: 'clipboard',
    sql: `SELECT t.*, y.name AS year_name FROM list_submissions t LEFT JOIN academic_years y ON y.id = t.year_id`,
    columns: [col('kind', 'Списък-образец'), col('year_name', 'Учебна година'), col('status', 'Статус'), col('submitted_at', 'Подаден'), col('signed_at', 'Подписан')],
    fields: [sel('kind', 'Списък-образец', ['Списък-образец № 1', 'Списък-образец № 2', 'Списък-образец № 3'], { required: true }), ref('year_id', 'Учебна година', 'academic_years'), sel('status', 'Статус', ['чернова', 'подаден', 'подписан'], { default: 'чернова' }), f('submitted_at', 'Подаден на', 'date'), f('signed_at', 'Подписан на', 'date'), f('note', 'Бележка', 'textarea')],
    search: ['kind'], order: 't.id DESC',
    filters: [{ key: 'kind', label: 'Образец', options: ['Списък-образец № 1', 'Списък-образец № 2', 'Списък-образец № 3'] }, { key: 'status', label: 'Статус', options: ['чернова', 'подаден', 'подписан'] }],
  },
};

// ---------------------------------------------------------------- профил на институцията
const PROFILE_SECTIONS = [
  {
    key: 'additional', title: 'Допълнителни данни',
    fields: [
      { key: 'status', label: 'Статут на институцията', type: 'select', options: ['държавна', 'общинска', 'частна'] },
      { key: 'financing', label: 'Финансиране', type: 'select', options: ['делегиран бюджет', 'субсидия', 'собствени приходи'] },
      { key: 'accreditation', label: 'Акредитация / институционална оценка' },
      { key: 'license_no', label: 'Лиценз / разрешение №' },
      { key: 'head_unit', label: 'Настоятелство / учредител' },
      { key: 'working_time', label: 'Режим на работа' },
      { key: 'capacity', label: 'Капацитет (брой места)', type: 'number' },
    ],
  },
  {
    key: 'addresses', title: 'Адреси и контакти',
    fields: [
      { key: 'address_legal', label: 'Адрес по седалище' },
      { key: 'address_correspondence', label: 'Адрес за кореспонденция' },
      { key: 'phone_main', label: 'Телефон (централа)' },
      { key: 'phone_director', label: 'Телефон на директора' },
      { key: 'email_main', label: 'Електронна поща' },
      { key: 'email_director', label: 'Електронна поща на директора' },
      { key: 'website', label: 'Уеб сайт' },
      { key: 'e_mail_gdpr', label: 'Контакт за защита на личните данни' },
    ],
  },
  {
    key: 'leadership', title: 'Ръководство',
    fields: [
      { key: 'director_name', label: 'Директор' },
      { key: 'director_order', label: 'Заповед за назначаване №' },
      { key: 'deputy_academic', label: 'Заместник-директор по учебната дейност' },
      { key: 'deputy_admin', label: 'Заместник-директор по административната и стопанската дейност' },
      { key: 'chief_accountant', label: 'Главен счетоводител' },
      { key: 'pedagogical_council', label: 'Председател на педагогическия съвет' },
    ],
  },
  {
    key: 'public_council', title: 'Обществен съвет',
    fields: [
      { key: 'council_exists', label: 'Създаден обществен съвет', type: 'select', options: ['да', 'не'] },
      { key: 'council_chair', label: 'Председател' },
      { key: 'council_members', label: 'Брой членове', type: 'number' },
      { key: 'council_protocol', label: 'Протокол за избор №' },
      { key: 'council_meetings', label: 'Проведени заседания (за учебната година)', type: 'number' },
    ],
  },
  {
    key: 'shifts', title: 'Сменност на обучението',
    fields: [
      { key: 'shift_count', label: 'Брой смени', type: 'number' },
      { key: 'shift_1_classes', label: 'Паралелки в I смяна', type: 'number' },
      { key: 'shift_2_classes', label: 'Паралелки в II смяна', type: 'number' },
      { key: 'shift_note', label: 'Организация на учебния ден', type: 'textarea' },
    ],
  },
  {
    key: 'innovation', title: 'Иновации',
    fields: [
      { key: 'innovative_school', label: 'Иновативно училище', type: 'select', options: ['да', 'не'] },
      { key: 'innovation_program', label: 'Програма / проект' },
      { key: 'innovation_period', label: 'Период' },
      { key: 'innovation_partners', label: 'Партньори' },
    ],
  },
  {
    key: 'projects', title: 'Проектна дейност',
    fields: [
      { key: 'projects_count', label: 'Брой активни проекти', type: 'number' },
      { key: 'projects_list', label: 'Проекти (наименование, програма, период)', type: 'textarea' },
      { key: 'projects_financing', label: 'Финансиране (лв.)', type: 'number' },
    ],
  },
  {
    key: 'other_activities', title: 'Други дейности',
    fields: [
      { key: 'clubs', label: 'Клубове и извънкласни дейности', type: 'textarea' },
      { key: 'sports', label: 'Спортни дейности' },
      { key: 'arts', label: 'Творчески дейности' },
      { key: 'volunteering', label: 'Доброволчество' },
    ],
  },
  {
    key: 'transport', title: 'Транспорт',
    fields: [
      { key: 'transport_organized', label: 'Организиран транспорт', type: 'select', options: ['да', 'не'] },
      { key: 'transport_buses', label: 'Брой автобуси', type: 'number' },
      { key: 'transport_carrier', label: 'Превозвач' },
      { key: 'transport_routes', label: 'Маршрути', type: 'textarea' },
    ],
  },
  {
    key: 'facilities', title: 'Физическа среда',
    fields: [
      { key: 'buildings', label: 'Сгради', type: 'number' },
      { key: 'classrooms', label: 'Класни стаи', type: 'number' },
      { key: 'labs', label: 'Кабинети и лаборатории', type: 'number' },
      { key: 'gym', label: 'Физкултурен салон', type: 'select', options: ['да', 'не'] },
      { key: 'library', label: 'Библиотека', type: 'select', options: ['да', 'не'] },
      { key: 'canteen', label: 'Столова / бюфет', type: 'select', options: ['да', 'не'] },
      { key: 'accessibility', label: 'Достъпна среда', type: 'select', options: ['пълна', 'частична', 'няма'] },
      { key: 'area_m2', label: 'Застроена площ (кв. м)', type: 'number' },
    ],
  },
  {
    key: 'equipment', title: 'Учебно-технически средства',
    fields: [
      { key: 'interactive_boards', label: 'Интерактивни дъски', type: 'number' },
      { key: 'projectors', label: 'Проектори', type: 'number' },
      { key: 'printers', label: 'Принтери и копири', type: 'number' },
      { key: 'lab_equipment', label: 'Лабораторно оборудване', type: 'textarea' },
    ],
  },
  {
    key: 'computers', title: 'Компютърно оборудване',
    fields: [
      { key: 'computer_labs', label: 'Компютърни кабинети', type: 'number' },
      { key: 'desktops', label: 'Настолни компютри', type: 'number' },
      { key: 'laptops', label: 'Преносими компютри', type: 'number' },
      { key: 'tablets', label: 'Таблети', type: 'number' },
      { key: 'internet', label: 'Интернет свързаност' },
      { key: 'platforms', label: 'Образователни платформи', type: 'textarea' },
    ],
  },
  {
    key: 'bank', title: 'Банкова информация',
    fields: [
      { key: 'bank_name', label: 'Банка' },
      { key: 'iban', label: 'IBAN' },
      { key: 'bic', label: 'BIC' },
      { key: 'account_holder', label: 'Титуляр' },
    ],
  },
  {
    key: 'staff_numbers', title: 'Численост на персонала',
    fields: [
      { key: 'teachers_count', label: 'Педагогически специалисти', type: 'number' },
      { key: 'non_teaching_count', label: 'Непедагогически персонал', type: 'number' },
      { key: 'total_count', label: 'Общо', type: 'number' },
      { key: 'vacancies', label: 'Незаети щатни места', type: 'number' },
    ],
  },
];

module.exports = { ROLES, PERMISSIONS, RESOURCES, PROFILE_SECTIONS, FORM_OPTIONS, STUDENT_STATUS };
