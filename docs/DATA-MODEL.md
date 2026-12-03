# Модел на данните

База: SQLite, 50 таблици, външни ключове с `ON DELETE` правила, WAL режим.
Файл: `data/neispuo.db`. Схема: `src/db.js`.

## 1. Области

| Област | Таблици |
|---|---|
| Институция | `institutions`, `institution_profile`, `academic_years`, `terms`, `non_school_days`, `shifts` |
| Потребители и одит | `users`, `sessions`, `login_history`, `audit_log`, `role_delegations` |
| Персонал | `positions`, `staff`, `staff_qualifications`, `staff_assignments` |
| Структура | `classes`, `groups`, `subjects`, `curricula`, `curriculum_items` |
| Разписание | `schedule_slots`, `teacher_absences` |
| Учебен процес | `lessons`, `homework`, `assessments`, `grades`, `absences`, `remarks` |
| Ученици | `students`, `student_history`, `parents`, `student_parents`, `individual_plans`, `exam_results`, `scholarships` |
| Документация | `document_registers`, `documents`, `document_sequences` |
| Образец № 1 | `obrazec1`, `obrazec1_checks` |
| Оценка | `self_evaluations`, `self_eval_criteria`, `improvement_actions` |
| Подкрепа | `support_plans`, `support_team`, `consultations` |
| Екскурзии | `excursions`, `excursion_participants` |
| Комуникация и поддръжка | `messages`, `tickets`, `ticket_messages`, `faq`, `system_notices` |

## 2. Ключови връзки

```
academic_years 1─n classes 1─n students
                     │            │
                     ├─n groups   ├─n student_history
                     └─n schedule_slots
students n─n parents        (student_parents)
students 1─n grades / absences / remarks / exam_results / individual_plans / scholarships
staff    1─n staff_qualifications / staff_assignments / lessons / schedule_slots
classes  1─n lessons 1─n grades
subjects 1─n curriculum_items n─1 curricula
document_registers 1─n documents 1─1 document_sequences
obrazec1 1─n obrazec1_checks
support_plans 1─n support_team
excursions 1─n excursion_participants
tickets 1─n ticket_messages
```

## 3. Съществени решения

### 3.1 Институция – една редица
`institutions.id = 1` (CHECK). Инсталацията обслужва една институция; профилът е в
`institution_profile` като двойки `section + field → value`. Това позволява добавяне на
полета в профила без промяна на схемата (изискване на дългите административни формуляри).

### 3.2 Учебна година и срокове
`academic_years.is_current` е единствен по подразбиране (приложна логика при
`/year/rollover`). `terms` пази сроковете; `non_school_days` – неучебни/празнични дни;
`shifts` – смени.

### 3.3 Паралелки
`classes` има уникален ключ `(year_id, grade, letter)`, `kind` (вид паралелка),
`form` (форма на обучение), `profile`, `plan_id`, `class_teacher_id`.
`groups` покрива групи, ЦДО, ДПЛР и други.

### 3.4 Ученик и ЛОД
`students.class_id` е текущата паралелка (денормализация за бързи справки), а
`student_history` пази пълната история: записване, преместване, отписване, завършване,
повтаряне, промяна на паралелка/форма. Историята се допълва автоматично от CRUD hooks
при промяна на `class_id` или `status`.
`lon` е `NULL` по подразбиране – ЛОН се въвежда само с действителна стойност от НЕИСПУО.

### 3.5 Оценки
`grades.value` е реално число 2–6 (проверка в API), `text_value` – качествена оценка,
`kind` ∈ {текуща, срочна, годишна, качествена}. `lesson_id` позволява връзка с конкретно
занятие. `created_by` + `created_at` реализират едночасовото правило за корекция.

### 3.6 Отсъствия
`absences.kind` ∈ {извинено, неизвинено, закъснение}; `document_no` – основание за
извиняване; `excused_by` – кой е извинил.

### 3.7 Документи
`documents.number` се генерира като `КОД-0001/ГОДИНА` от `document_sequences`
(по регистър и година) в транзакция. `noDelete` в метаданните забранява изтриване –
корекциите се правят чрез статус (`заличен`, `анулиран`), което пази следа.

### 3.8 Образец № 1
`obrazec1` е един запис на учебна година със статус `чернова → подаден → утвърден`.
`obrazec1_checks` пази резултата от последната валидация (код, раздел, тежест, съобщение).
Самите раздели А–Е не се дублират в базата – изчисляват се от оперативните данни, така че
винаги са актуални.

### 3.9 Подкрепа за личностно развитие
`support_plans`, `support_team`, `consultations` са с ограничени права (директор,
зам.-директор, съветник, ресурсен учител, класен ръководител – само четене). Това е
чувствителна категория данни по смисъла на GDPR (чл. 9).

### 3.10 Екскурзии
`excursions.status` ∈ {чернова, очаква одобрение, одобрена, отказана, изтекъл срок};
`submitted_at`/`approved_at` се попълват автоматично при смяна на статуса.
`excursion_participants.consent` – съгласие от родител.

## 4. Индекси

```sql
idx_students_class            students(class_id)
idx_students_name             students(last_name, first_name)
idx_grades_student            grades(student_id, subject_id)
idx_absences_student          absences(student_id)
idx_lessons_class_date        lessons(class_id, date)
idx_audit_at                  audit_log(at)
idx_docs_kind                 documents(kind, date)
idx_schedule_class            schedule_slots(class_id, day_of_week, period_no)
```

## 5. Миграции

Проектът използва идемпотентна схема (`IF NOT EXISTS`). При промяна на съществуваща
таблица се добавя `ALTER TABLE ... ADD COLUMN` в `init()` – SQLite позволява добавяне на
колони без пресъздаване. За структурни промени: `npm run reset` (изтрива данните) или
ръчно копие на базата преди промяната.

## 6. Резервни копия

```bash
sqlite3 data/neispuo.db ".backup 'backup-$(date +%F).db'"
```
Копието е последователно дори при активни записи (WAL). Препоръчително: дневен cron +
съхранение извън сървъра, срок съгласно вътрешната политика за съхранение.
