-- Homework given before a student joined the class. Runs after corrected_homework.sql and uses its people.
\set QUIET 1
\o /dev/null
RESET ROLE;
SELECT set_config('request.jwt.claim.sub', '', false), set_config('request.jwt.claim.role', '', false);
-- Kid joined ten days ago; Peer (the newcomer) joined today. Kid has a new brother in the same class.
UPDATE student_classes SET enrolled_at = now() - interval '10 days' WHERE student_id = test.id('cc', 1);
UPDATE student_classes SET enrolled_at = now() WHERE student_id = test.id('cc', 2);
INSERT INTO students (id, full_name, email, phone, board, grade) VALUES (test.id('cc', 4), 'Brother', 'cc-bro@corrected.test', '9876511004', 'CBSE', '10');
INSERT INTO student_classes (student_id, class_id) VALUES (test.id('cc', 4), test.id('cc-class', 1));
INSERT INTO parents (student_id, user_id, full_name, email) VALUES (test.id('cc', 4), test.id('user-cc-mum', 0), 'Mum', 'cc-mum@corrected.test');
INSERT INTO assignments (id, title, subject, assigned_date, due_date, class_id, created_by, status, assign_to, total_marks)
SELECT test.id('lj', n), title, 'Maths', now() - given, now() + due, test.id('cc-class', 1), test.id('user-cc-teach', 0), status::assignment_status, who, 10 FROM (VALUES
 (1, 'Old, past due', interval '5 days', interval '-2 days', 'published', 'all'), (2, 'Old, still open', interval '5 days', interval '2 days', 'published', 'all'),
 (3, 'Given today', interval '0', interval '2 days', 'published', 'all'), (4, 'Old, chosen', interval '5 days', interval '2 days', 'published', 'selected'),
 (5, 'Old draft', interval '5 days', interval '2 days', 'draft', 'all'), (6, 'Old, handed in', interval '5 days', interval '2 days', 'published', 'all')) v(n, title, given, due, status, who);
INSERT INTO assignment_students (assignment_id, student_id) VALUES (test.id('lj', 4), test.id('cc', 2));
INSERT INTO assignment_submissions (assignment_id, student_id) VALUES (test.id('lj', 6), test.id('cc', 2)), (test.id('lj', 1), test.id('cc', 1));
INSERT INTO assignment_attachments (assignment_id, file_name, file_path) VALUES (test.id('lj', 1), 'q.pdf', test.id('lj', 1) || '/q.pdf');
CREATE FUNCTION test.lj() RETURNS text LANGUAGE sql AS $$ SELECT string_agg(title, '; ' ORDER BY title) FROM assignments WHERE title IN ('Old, past due', 'Old, still open', 'Given today', 'Old, chosen', 'Old draft', 'Old, handed in') $$;
SET ROLE authenticated;

SELECT test.act_as('cc-peer');
SELECT test.ok(test.lj() = 'Given today; Old, chosen; Old, handed in', 'a newcomer sees homework from the day they joined, homework chosen for them, and work already handed in');
SELECT test.refused($$INSERT INTO assignment_submissions (assignment_id, student_id) VALUES (test.id('lj', 2), test.id('cc', 2))$$, 'older homework cannot be handed in');
SELECT test.ok(NOT can_download_assignment_file(test.id('lj', 1) || '/q.pdf'), 'nor its files opened');
SELECT test.act_as('cc-peermum');
SELECT test.ok(test.lj() = 'Given today; Old, chosen; Old, handed in', 'the newcomer''s parent sees the same');
SELECT test.act_as('cc-kid');
SELECT test.ok(test.lj() = 'Given today; Old, handed in; Old, past due; Old, still open', 'a classmate who was there keeps the older homework');
SELECT test.ok(can_download_assignment_file(test.id('lj', 1) || '/q.pdf'), 'and its files');
SELECT test.act_as('cc-mum');
SELECT test.ok((SELECT count(*) = 4 FROM child_homework(test.id('cc', 1)) WHERE child_homework IN (SELECT test.id('lj', n) FROM generate_series(1, 6) n)), 'a parent of two gets the older homework for the child who was there');
SELECT test.ok((SELECT count(*) = 1 FROM child_homework(test.id('cc', 4)) WHERE child_homework IN (SELECT test.id('lj', n) FROM generate_series(1, 6) n)), 'but not for the brother who has just joined');
SELECT test.ok((SELECT count(*) = 0 FROM child_homework(test.id('cc', 2))), 'and nothing about someone else''s child');

SELECT test.act_as('cc-teach');
SELECT test.ok((SELECT string_agg(full_name, ',' ORDER BY full_name) = 'Kid' FROM homework_students(test.id('lj', 2))), 'the marking list leaves out students who had not joined');
SELECT test.ok((SELECT string_agg(full_name, ',' ORDER BY full_name) = 'Brother,Kid,Peer' FROM homework_students(test.id('lj', 3))), 'and lists everyone for homework given since');
SELECT test.ok((progress_facts(test.id('cc', 2), current_date - 30, current_date + 1) -> 'homework' ->> 'due')::int = 0, 'a progress summary does not count homework from before');
UPDATE assignments SET status = 'published' WHERE id = test.id('lj', 5);
SELECT test.act_as('cc-other');
SELECT test.ok((SELECT count(*) = 0 FROM homework_students(test.id('lj', 2))), 'another teacher cannot list the class');
SELECT test.act_as('cc-peer');
SELECT test.ok(test.lj() LIKE '%Old draft%', 'a draft written before they joined but published after is theirs');

-- Moving to another class counts as joining it
RESET ROLE;
SELECT set_config('request.jwt.claim.sub', '', false);
INSERT INTO classes (id, name, teacher_id) VALUES (test.id('cc-class', 2), 'Corrected Nine', test.id('cc-t', 1));
INSERT INTO student_classes (student_id, class_id, enrolled_at) VALUES (test.id('cc', 3), test.id('cc-class', 2), now() - interval '10 days');
UPDATE student_classes SET class_id = test.id('cc-class', 1) WHERE student_id = test.id('cc', 3);
SELECT test.ok(NOT homework_is_for_student(test.id('lj', 2), test.id('cc', 3)) AND homework_is_for_student(test.id('lj', 3), test.id('cc', 3)), 'a student moved into the class starts from the day of the move');
