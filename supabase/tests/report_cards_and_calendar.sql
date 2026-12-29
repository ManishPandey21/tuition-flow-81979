-- Report cards, class changes and event alerts. Runs after alerts.sql and uses its people.
\set QUIET 1
\o /dev/null
RESET ROLE;
SELECT set_config('request.jwt.claim.sub', '', false);
INSERT INTO auth.users (id, email) SELECT test.id('user-' || who, 0), who || '@example.test' FROM unnest(ARRAY['rc-teach', 'rc-other']) who;
INSERT INTO profiles (id, full_name) SELECT id, 'Teacher' FROM auth.users WHERE email LIKE 'rc-%' ON CONFLICT DO NOTHING;
INSERT INTO user_roles (user_id, role) VALUES (test.id('user-rc-teach', 0), 'teacher'), (test.id('user-rc-other', 0), 'teacher');
INSERT INTO teachers (id, user_id, full_name, email) VALUES (test.id('rc-teacher', 1), test.id('user-rc-teach', 0), 'Class teacher', 'rc-teach@example.test'), (test.id('rc-teacher', 2), test.id('user-rc-other', 0), 'Other', 'rc-other@example.test');
UPDATE classes SET teacher_id = test.id('rc-teacher', 1) WHERE id = test.id('al-class', 1);
DELETE FROM attendance_records WHERE student_id = test.id('al', 1);
INSERT INTO attendance_records (student_id, class_id, attendance_date, status) VALUES
 (test.id('al', 1), test.id('al-class', 1), test.today() - 6, 'present'), (test.id('al', 1), test.id('al-class', 1), test.today() - 5, 'late'),
 (test.id('al', 1), test.id('al-class', 1), test.today() - 4, 'absent'), (test.id('al', 1), test.id('al-class', 1), test.today() - 3, 'excused');
INSERT INTO tests (id, title, subject, duration_minutes, total_marks, passing_marks, status, class_id) VALUES (test.id('rc-test', 1), 'Lab', 'Science', 30, 10, 4, 'active', test.id('al-class', 1));
INSERT INTO offline_test_scores (test_id, student_id, obtained_marks, total_marks, percentage) VALUES (test.id('rc-test', 1), test.id('al', 1), 5, 10, 50);
SET ROLE authenticated;

SELECT test.act_as('rc-other');
SELECT test.refused($$SELECT prepare_report_cards(test.id('al-class', 1), 'Term 1', '2026-27', test.today() - 30, test.today())$$, 'a teacher cannot prepare cards for a class they do not teach');
SELECT test.act_as('al-mum');
SELECT test.refused($$SELECT prepare_report_cards(test.id('al-class', 1), 'Term 1', '2026-27', test.today() - 30, test.today())$$, 'a parent cannot prepare cards');
SELECT test.act_as('rc-teach');
SELECT test.ok(prepare_report_cards(test.id('al-class', 1), ' Term 1 ', '2026-27', test.today() - 30, test.today()) = 2, 'a teacher prepares a card for each student of their class');
SELECT test.ok((SELECT overall_percentage = 62.5 AND overall_grade = letter_grade(62.5) AND jsonb_array_length(subjects) = 2 FROM report_cards WHERE student_id = test.id('al', 1)), 'each subject counts the same in the overall figure');
SELECT test.ok((SELECT (attendance->>'percentage')::numeric = 66.7 AND (attendance->>'counted')::int = 3 FROM report_cards WHERE student_id = test.id('al', 1)), 'late counts as attended and excused days are left out');
UPDATE report_cards SET teacher_remarks = 'Good work' WHERE student_id = test.id('al', 1);
SELECT test.refused($$UPDATE report_cards SET overall_percentage = 99$$, 'marks on a card cannot be typed in');
SELECT test.refused($$UPDATE report_cards SET published_at = now()$$, 'publishing goes through its own function');
SELECT test.refused($$UPDATE report_cards SET principal_remarks = 'Me' WHERE student_id = test.id('al', 1)$$, 'a teacher cannot write for the principal');
SELECT test.ok(prepare_report_cards(test.id('al-class', 1), 'Term 1', '2026-27', test.today() - 30, test.today()) = 2 AND (SELECT count(*) = 1 AND bool_and(teacher_remarks = 'Good work') FROM report_cards WHERE student_id = test.id('al', 1)), 'preparing again keeps the remarks and makes no second card');

SELECT test.act_as('al-mum');
SELECT test.ok((SELECT count(*) = 0 FROM report_cards), 'a parent does not see a draft');
SELECT test.ok(publish_report_cards(ARRAY(SELECT test.id('al', 1)), true) = 0, 'a parent cannot publish');
SELECT test.act_as('rc-other');
SELECT test.ok((SELECT count(*) = 0 FROM report_cards), 'another teacher does not see the cards');
SELECT test.act_as('rc-teach');
SELECT test.ok(publish_report_cards(ARRAY(SELECT id FROM report_cards WHERE student_id = test.id('al', 1)), true) = 1, 'the teacher publishes');
SELECT test.refused($$UPDATE report_cards SET teacher_remarks = 'Changed' WHERE student_id = test.id('al', 1)$$, 'a published card is locked', 'P0001');
SELECT test.ok(prepare_report_cards(test.id('al-class', 1), 'Term 1', '2026-27', test.today() - 30, test.today()) = 1, 'and is not prepared again');
SELECT test.act_as('al-mum');
SELECT test.ok((SELECT count(*) = 1 AND bool_and(teacher_remarks = 'Good work') FROM report_cards), 'the parent sees their own child''s card');
SELECT test.ok((SELECT count(*) = 1 FROM notifications WHERE title = 'Report card: Term 1'), 'and gets an alert');
SELECT test.act_as('al-kid');
SELECT test.ok((SELECT count(*) = 1 FROM report_cards), 'the student sees it too');
SELECT test.act_as('al-out');
SELECT test.ok((SELECT count(*) = 0 FROM report_cards), 'another family does not');

-- Class changes
SELECT test.act_as('rc-teach');
SELECT test.refused($$INSERT INTO class_changes (class_id, class_date, cancelled) VALUES (test.id('al-class', 1), test.today() + 1, true)$$, 'only administrators move classes');
SELECT test.act_as('head');
SELECT test.refused($$INSERT INTO class_changes (class_id, class_date, new_date, new_start, new_end) VALUES (test.id('al-class', 1), test.today() + 1, test.today() + 2, '17:00', '16:00')$$, 'a class cannot end before it starts', '23514');
INSERT INTO class_changes (class_id, class_date, new_date, new_start, new_end, note) VALUES (test.id('al-class', 1), test.today() + 1, test.today() + 2, '16:30', '17:30', 'Room 2');
SELECT test.act_as('al-mum');
SELECT test.ok((SELECT count(*) = 1 FROM class_changes), 'a parent sees changes to their child''s class');
SELECT test.ok((SELECT count(*) = 1 AND bool_and(message LIKE '%4:30 pm to 5:30 pm. Room 2') FROM notifications WHERE type = 'timetable'), 'and is told about it');
SELECT test.act_as('rc-teach');
SELECT test.ok((SELECT count(*) = 1 FROM notifications WHERE type = 'timetable'), 'the teacher is told too');
SELECT test.act_as('rc-other');
SELECT test.ok((SELECT count(*) = 0 FROM class_changes) AND (SELECT count(*) = 0 FROM notifications WHERE type = 'timetable'), 'others are not');
SELECT test.act_as('head');
UPDATE classes SET weekdays = '{Monday}', start_time = '09:00', end_time = '10:00' WHERE id = test.id('al-class', 1);
UPDATE classes SET name = 'Renamed' WHERE id = test.id('al-class', 1);
SELECT test.act_as('al-kid');
SELECT test.ok((SELECT count(*) = 1 FROM notifications WHERE title = 'New class times: Alert class'), 'new weekly times are announced once');
SELECT test.refused($$SELECT notify_class(test.id('al-class', 1), 'x', 'x', 'x')$$, 'a student cannot alert a class');
