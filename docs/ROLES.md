# Роли и права

Правата се проверяват **на сървъра** за всяка заявка (`src/auth.js` → `can(role, resource, action)`).
Интерфейсът скрива недостъпните модули, но това е удобство, не защита.

> **Системният администратор (`sysadmin`) е технически суперпотребител** – `can()` връща `true`
> за всички ресурси и действия, независимо от матрицата по-долу. Това е единственият профил,
> който се създава при чиста инсталация.

## 1. Роли

| Код | Роля |
|---|---|
| `director` | Директор |
| `deputy_academic` | Заместник-директор по учебната дейност |
| `deputy_admin` | Заместник-директор по административната и стопанската дейност |
| `teacher` | Учител |
| `class_teacher` | Класен ръководител |
| `admin_staff` | Административен персонал |
| `accountant` | Счетоводител |
| `counselor` | Педагогически съветник / психолог |
| `resource_teacher` | Ресурсен учител |
| `medical` | Медицинско лице |
| `student` | Ученик |
| `parent` | Родител |
| `sysadmin` | Системен администратор |

## 2. Матрица на правата

„Четене“ включва преглед, търсене, филтриране и експорт. „Запис“ включва създаване, редакция
и изтриване (където е разрешено). Кодовете на ролите са от таблицата по-горе.

| Ресурс | Наименование | Четене | Запис |
|---|---|---|---|
| `dashboard` | dashboard | director, deputy_academic, deputy_admin, teacher, class_teacher, admin_staff, accountant, counselor, resource_teacher, medical, sysadmin | — |
| `portal` | portal | parent, student, director, class_teacher, sysadmin | parent, student |
| `control` | control | director, deputy_academic, deputy_admin, sysadmin | — |
| `reports` | reports | director, deputy_academic, deputy_admin, teacher, class_teacher, admin_staff, accountant, counselor, resource_teacher, medical, sysadmin | — |
| `institution` | institution | director, deputy_academic, deputy_admin, teacher, class_teacher, admin_staff, accountant, counselor, resource_teacher, medical, sysadmin | director, deputy_admin |
| `institution_profile` | institution_profile | director, deputy_academic, deputy_admin, teacher, class_teacher, admin_staff, accountant, counselor, resource_teacher, medical, sysadmin | director, deputy_admin |
| `academic_years` | Учебни години | director, deputy_academic, deputy_admin, teacher, class_teacher, admin_staff, accountant, counselor, resource_teacher, medical, sysadmin | director, deputy_academic |
| `terms` | Учебни периоди (срокове) | director, deputy_academic, deputy_admin, teacher, class_teacher, admin_staff, accountant, counselor, resource_teacher, medical, sysadmin | director, deputy_academic |
| `non_school_days` | Неучебни дни | director, deputy_academic, deputy_admin, teacher, class_teacher, admin_staff, accountant, counselor, resource_teacher, medical, sysadmin | director, deputy_academic, admin_staff |
| `shifts` | Смени | director, deputy_academic, deputy_admin, teacher, class_teacher, admin_staff, accountant, counselor, resource_teacher, medical, sysadmin | director, deputy_academic |
| `classes` | Паралелки | director, deputy_academic, deputy_admin, teacher, class_teacher, admin_staff, accountant, counselor, resource_teacher, medical, sysadmin | director, deputy_academic, admin_staff |
| `groups` | Групи | director, deputy_academic, deputy_admin, teacher, class_teacher, admin_staff, accountant, counselor, resource_teacher, medical, sysadmin | director, deputy_academic |
| `subjects` | Учебни предмети | director, deputy_academic, deputy_admin, teacher, class_teacher, admin_staff, accountant, counselor, resource_teacher, medical, sysadmin | director, deputy_academic |
| `curricula` | Учебни планове | director, deputy_academic, deputy_admin, teacher, class_teacher, admin_staff, accountant, counselor, resource_teacher, medical, sysadmin | director, deputy_academic |
| `curriculum_items` | Раздели на учебния план | director, deputy_academic, deputy_admin, teacher, class_teacher, admin_staff, accountant, counselor, resource_teacher, medical, sysadmin | director, deputy_academic |
| `schedule` | Разписание | director, deputy_academic, deputy_admin, teacher, class_teacher, admin_staff, accountant, counselor, resource_teacher, medical, sysadmin | director, deputy_academic |
| `obrazec1` | obrazec1 | director, deputy_academic, deputy_admin | director, deputy_academic |
| `year_rollover` | year_rollover | director, deputy_academic, sysadmin | director |
| `students` | Ученици | director, deputy_academic, deputy_admin, teacher, class_teacher, admin_staff, accountant, counselor, resource_teacher, medical, sysadmin | director, deputy_academic, admin_staff |
| `student_history` | История на обучението | director, deputy_academic, deputy_admin, teacher, class_teacher, admin_staff, accountant, counselor, resource_teacher, medical, sysadmin | director, deputy_academic, admin_staff |
| `parents` | Родители и настойници | director, deputy_academic, deputy_admin, teacher, class_teacher, admin_staff, accountant, counselor, resource_teacher, medical, sysadmin | director, admin_staff |
| `student_parents` | Връзки ученик – родител | director, deputy_academic, deputy_admin, teacher, class_teacher, admin_staff, accountant, counselor, resource_teacher, medical, sysadmin | director, admin_staff, class_teacher |
| `individual_plans` | Индивидуални учебни планове | director, deputy_academic, teacher, class_teacher, counselor, resource_teacher | director, deputy_academic, class_teacher |
| `exam_results` | Изпитни резултати | director, deputy_academic, teacher, class_teacher, counselor, resource_teacher | director, deputy_academic, admin_staff |
| `scholarships` | Стипендии | director, deputy_academic, deputy_admin | director, deputy_academic |
| `staff` | Персонал | director, deputy_academic, deputy_admin, teacher, class_teacher, admin_staff, accountant, counselor, resource_teacher, medical, sysadmin | director, deputy_admin |
| `staff_qualifications` | Квалификации | director, deputy_academic, deputy_admin, teacher, class_teacher, admin_staff, accountant, counselor, resource_teacher, medical, sysadmin | director, deputy_admin |
| `staff_assignments` | Назначения и освобождавания | director, deputy_academic, deputy_admin, teacher, class_teacher, admin_staff, accountant, counselor, resource_teacher, medical, sysadmin | director, deputy_admin |
| `positions` | Номенклатура на длъжностите | director, deputy_academic, deputy_admin, teacher, class_teacher, admin_staff, accountant, counselor, resource_teacher, medical, sysadmin | director, deputy_admin |
| `lessons` | Учебни занятия | director, deputy_academic, teacher, class_teacher, counselor, resource_teacher | director, deputy_academic, teacher, class_teacher |
| `grades` | Оценки | director, deputy_academic, teacher, class_teacher, counselor, resource_teacher | director, deputy_academic, teacher, class_teacher |
| `absences` | Отсъствия | director, deputy_academic, teacher, class_teacher, counselor, resource_teacher | director, deputy_academic, teacher, class_teacher |
| `remarks` | Отзиви, похвали и забележки | director, deputy_academic, teacher, class_teacher, counselor, resource_teacher | director, deputy_academic, teacher, class_teacher |
| `homework` | Домашни работи | director, deputy_academic, teacher, class_teacher, counselor, resource_teacher | director, deputy_academic, teacher, class_teacher |
| `assessments` | Контролни и класни работи | director, deputy_academic, teacher, class_teacher, counselor, resource_teacher | director, deputy_academic, teacher, class_teacher |
| `teacher_absences` | Учителски отсъствия | director, deputy_academic, deputy_admin, teacher, class_teacher, admin_staff, accountant, counselor, resource_teacher, medical, sysadmin | director, deputy_academic, deputy_admin |
| `documents` | Регистър на документите | director, deputy_academic, deputy_admin, teacher, class_teacher, admin_staff, accountant, counselor, resource_teacher, medical, sysadmin | director, deputy_admin, admin_staff, deputy_academic |
| `document_registers` | Регистри | director, deputy_academic, deputy_admin, teacher, class_teacher, admin_staff, accountant, counselor, resource_teacher, medical, sysadmin | director, admin_staff |
| `self_evaluations` | Самооценка на институцията | director, deputy_academic, deputy_admin | director, deputy_academic, deputy_admin |
| `self_eval_criteria` | Критерии и индикатори | director, deputy_academic, deputy_admin | director, deputy_academic, deputy_admin |
| `improvement_actions` | План за подобрение | director, deputy_academic, deputy_admin | director, deputy_academic, deputy_admin |
| `support_plans` | Планове за подкрепа | director, deputy_academic, counselor, resource_teacher, class_teacher | director, deputy_academic, counselor, resource_teacher |
| `support_team` | Екипи за подкрепа | director, deputy_academic, counselor, resource_teacher | director, deputy_academic, counselor, resource_teacher |
| `consultations` | Консултации | director, deputy_academic, counselor, resource_teacher, class_teacher | director, deputy_academic, counselor, resource_teacher |
| `excursions` | Екскурзии | director, deputy_academic, deputy_admin, teacher, class_teacher, admin_staff, accountant, counselor, resource_teacher, medical, sysadmin | director, deputy_academic, deputy_admin, class_teacher |
| `excursion_participants` | Участници в екскурзии | director, deputy_academic, deputy_admin, teacher, class_teacher, admin_staff, accountant, counselor, resource_teacher, medical, sysadmin | director, deputy_academic, class_teacher |
| `users` | Потребители | director, sysadmin | director, sysadmin |
| `role_delegations` | Делегиране на права | director, sysadmin | director, sysadmin |
| `audit_log` | Регистър на действията | director, sysadmin | — |
| `login_history` | История на влизанията | director, sysadmin | — |
| `tickets` | Заявки за поддръжка | director, deputy_academic, deputy_admin, teacher, class_teacher, admin_staff, accountant, counselor, resource_teacher, medical, sysadmin | director, deputy_academic, deputy_admin, teacher, class_teacher, admin_staff, accountant, counselor, resource_teacher, medical, sysadmin |
| `ticket_messages` | Комуникация по заявки | director, deputy_academic, deputy_admin, teacher, class_teacher, admin_staff, accountant, counselor, resource_teacher, medical, sysadmin | director, deputy_academic, deputy_admin, teacher, class_teacher, admin_staff, accountant, counselor, resource_teacher, medical, sysadmin |
| `faq` | Често задавани въпроси | director, deputy_academic, deputy_admin, teacher, class_teacher, admin_staff, accountant, counselor, resource_teacher, medical, sysadmin | director, sysadmin |
| `system_notices` | Технически известия | director, deputy_academic, deputy_admin, teacher, class_teacher, admin_staff, accountant, counselor, resource_teacher, medical, sysadmin | director, sysadmin |
| `messages` | Съобщения | director, deputy_academic, deputy_admin, teacher, class_teacher, admin_staff, accountant, counselor, resource_teacher, medical, sysadmin | director, deputy_academic, deputy_admin, teacher, class_teacher, admin_staff, accountant, counselor, resource_teacher, medical, sysadmin |

## 3. Правила

1. **Директорът** има пълен достъп и единствен утвърждава Списък-образец № 1.
2. **Заместник-директор по учебната дейност** отговаря за паралелки, учебни планове,
   разписание, дневник и подготовката на Образец № 1.
3. **Заместник-директор по АСД** отговаря за институционалния профил, персонала,
   документите и екскурзиите.
4. **Учителят** работи с дневника на своите паралелки и предмети. Може да коригира свой
   запис (оценка, тема, отсъствие) **до 1 час**; след това – класен ръководител или администратор.
5. **Класният ръководител** има права върху дневника на класа, отзивите и връзките с родители.
6. **Административният персонал** поддържа ученическите регистри и документите, без достъп до оценки.
7. **Счетоводителят** чете кадрови данни и поддържа банковата информация; не променя педагогически данни.
8. **Педагогическият съветник и ресурсният учител** имат достъп до модула за подкрепа
   за личностно развитие – ограничен кръг от специалисти.
9. **Родител и ученик** виждат само собствените данни, само за четене, чрез портала.
10. **Системният администратор** има пълен достъп до всички модули и управлява потребителите,
    ролите и одита. Профилът е предвиден за техническа поддръжка и първоначално въвеждане;
    при ежедневна работа е препоръчително да се използват профили с по-тесни права.
11. **Делегирането** (`role_delegations`) дава временен достъп до ресурс или дневник,
    с период на валидност и отговорник.
12. **Деактивиран профил** губи всички сесии незабавно; историята на действията се запазва.

## 4. Създаване на профил

1. Администрация → Потребители → Нов запис.
2. Задават се потребителско име, име, роля и връзка към служител / ученик / родител.
3. Паролата се задава от администратора; при първи вход се препоръчва смяна.
4. Достъпът се прекратява чрез деактивиране, не чрез изтриване – заради проследимостта.
