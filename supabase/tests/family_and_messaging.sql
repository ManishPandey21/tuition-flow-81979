-- Runs after access_rules.sql in the same database and brings its own people, so earlier changes do not matter.
\set QUIET 1
\o /dev/null
RESET ROLE;
SELECT set_config('request.jwt.claim.sub', '', false), set_config('request.jwt.claim.role', '', false);
INSERT INTO auth.users (id, email) SELECT test.id('user-' || who, 0), who || '@family.test'
FROM unnest(ARRAY['asha', 'bala', 'chitra', 'mum', 'dad', 'tara', 'uma', 'head']) who;
INSERT INTO user_roles (user_id, role) SELECT test.id('user-' || who, 0), role::app_role FROM (VALUES
 ('asha', 'student'), ('bala', 'student'), ('chitra', 'student'), ('mum', 'parent'), ('dad', 'parent'), ('tara', 'teacher'), ('uma', 'teacher'), ('head', 'admin')) r(who, role)
ON CONFLICT DO NOTHING;
INSERT INTO students (id, user_id, full_name, email, phone, board, grade) VALUES
 (test.id('fam', 1), test.id('user-asha', 0), 'Asha', 'asha@family.test', '9876500001', 'CBSE', '10'),
 (test.id('fam', 2), test.id('user-bala', 0), 'Bala', 'bala@family.test', '9876500002', 'CBSE', '10'),
 (test.id('fam', 3), test.id('user-chitra', 0), 'Chitra', 'chitra@family.test', '9876500003', 'CBSE', '9');
INSERT INTO parents (student_id, user_id, full_name, email) VALUES
 (test.id('fam', 1), test.id('user-mum', 0), 'Mum', 'mum@family.test'), (test.id('fam', 2), test.id('user-mum', 0), 'Mum', 'mum@family.test'),
 (test.id('fam', 3), test.id('user-dad', 0), 'Dad', 'dad@family.test');
INSERT INTO teachers (id, user_id, full_name, email) VALUES
 (test.id('tch', 1), test.id('user-tara', 0), 'Tara', 'tara@family.test'), (test.id('tch', 2), test.id('user-uma', 0), 'Uma', 'uma@family.test');
INSERT INTO classes (id, name, teacher_id) VALUES (test.id('cls', 1), 'Family Ten', test.id('tch', 1)), (test.id('cls', 2), 'Family Nine', test.id('tch', 2));
INSERT INTO student_classes (student_id, class_id) VALUES (test.id('fam', 1), test.id('cls', 1)), (test.id('fam', 2), test.id('cls', 1)), (test.id('fam', 3), test.id('cls', 2));
INSERT INTO attendance_records (student_id, class_id, attendance_date, status) SELECT test.id('fam', n), test.id('cls', CASE n WHEN 3 THEN 2 ELSE 1 END), current_date - 2, 'present' FROM generate_series(1, 3) n;
INSERT INTO fee_structures (id, name, academic_year) VALUES (test.id('plan', 1), 'Tuition', '2026');
INSERT INTO student_fees (id, student_id, fee_structure_id, academic_year, total_amount, final_amount) SELECT test.id('due', n), test.id('fam', n), test.id('plan', 1), '2026', 1000, 1000 FROM generate_series(1, 3) n;
INSERT INTO fee_payments (student_id, student_fee_id, amount) SELECT test.id('fam', n), test.id('due', n), 400 FROM generate_series(1, 3) n;
INSERT INTO report_cards (id, student_id, academic_year, term, published_at) SELECT test.id('card', n), test.id('fam', n), '2026', 'One', now() FROM generate_series(1, 3) n;
INSERT INTO assignments (id, title, subject, due_date, class_id, created_by, status, assign_to) VALUES
 (test.id('hw', 1), 'Everyone', 'Maths', now() + interval '1 day', test.id('cls', 1), test.id('user-tara', 0), 'published', 'all'),
 (test.id('hw', 2), 'Not for this family', 'Maths', now() + interval '1 day', test.id('cls', 1), test.id('user-tara', 0), 'published', 'specific'),
 (test.id('hw', 3), 'Draft', 'Maths', now() + interval '1 day', test.id('cls', 1), test.id('user-tara', 0), 'draft', 'all');
INSERT INTO tests (id, title, subject, duration_minutes, total_marks, passing_marks, status, class_id, created_by) VALUES
 (test.id('exam', 1), 'Ten', 'Maths', 30, 6, 1, 'active', test.id('cls', 1), test.id('user-head', 0)),
 (test.id('exam', 2), 'Nine', 'Maths', 30, 6, 1, 'active', test.id('cls', 2), test.id('user-uma', 0));
INSERT INTO questions (id, question_text, question_type, subject, options, correct_answer, created_by) VALUES
 (test.id('ask', 1), '2+2', 'mcq', 'Maths', '[{"text":"3","is_correct":false},{"text":"4","is_correct":true}]', '', test.id('user-tara', 0)),
 (test.id('ask', 2), '3+3', 'mcq', 'Maths', '["5","6"]', '6', test.id('user-tara', 0)),
 (test.id('ask', 3), 'Zero is even', 'true_false', 'Maths', NULL, 'true', test.id('user-uma', 0));
INSERT INTO test_questions (test_id, question_id, question_order, marks) SELECT test.id('exam', 1), test.id('ask', n), n, 2 FROM generate_series(1, 3) n;
INSERT INTO test_submissions (id, test_id, student_id, total_marks, status) VALUES (test.id('sit', 3), test.id('exam', 2), test.id('fam', 3), 6, 'submitted');
INSERT INTO announcements (title, content, audience, class_id, created_by) VALUES
 ('Family all', 'x', 'all', NULL, test.id('user-head', 0)), ('Family ten', 'x', 'class', test.id('cls', 1), test.id('user-tara', 0));

-- Announcements
SET ROLE anon;
SELECT set_config('request.jwt.claim.role', 'anon', false);
SELECT test.ok((SELECT count(*) = 0 FROM announcements), 'signed-out visitors read no announcements');
RESET ROLE;
SET ROLE authenticated;

-- A parent reads both children and nobody else
SELECT test.act_as('mum');
SELECT test.ok((SELECT count(*) = 2 FROM fee_payments), 'a parent sees payments for their children only');
SELECT test.ok((SELECT count(*) = 2 FROM attendance_records), 'a parent sees attendance for their children only');
SELECT test.ok((SELECT count(*) = 2 FROM student_classes), 'a parent sees class places for their children only');
SELECT test.ok((SELECT string_agg(name, ',') = 'Family Ten' FROM classes), 'a parent sees only their children''s classes');
SELECT test.ok((SELECT string_agg(title, ',') = 'Everyone' FROM assignments), 'a parent sees homework set for their children, not drafts or other pupils'' work');
SELECT test.ok((SELECT string_agg(title, ',') = 'Ten' FROM tests), 'a parent sees tests for their children''s class only');
SELECT test.ok((SELECT count(*) = 0 FROM questions), 'a parent cannot read questions or answers');
SELECT test.ok((SELECT count(*) = 1 FROM announcements WHERE title = 'Family ten'), 'a parent sees their child''s class announcement');
SELECT test.refused($$INSERT INTO fee_payments (student_id, student_fee_id, amount) VALUES (test.id('fam', 1), test.id('due', 1), 600)$$, 'a parent cannot record a payment');
UPDATE attendance_records SET status = 'absent';
SELECT test.ok((SELECT bool_and(status = 'present') FROM attendance_records), 'a parent cannot change attendance');
SELECT test.act_as('dad');
SELECT test.ok((SELECT count(*) = 0 FROM announcements WHERE title = 'Family ten'), 'another class''s announcement stays hidden');
SELECT test.ok((SELECT count(*) = 1 FROM test_submissions), 'a parent sees only their child''s test result');

-- Automatic payments
SELECT test.act_as('mum');
INSERT INTO recurring_payments (student_id, student_fee_id, amount, start_date, next_payment_date) VALUES (test.id('fam', 1), test.id('due', 1), 100, current_date, current_date);
UPDATE recurring_payments SET is_active = false;
SELECT test.ok((SELECT count(*) = 1 AND NOT bool_or(is_active) FROM recurring_payments), 'a parent can set up and cancel automatic payments');
SELECT test.refused($$INSERT INTO recurring_payments (student_id, student_fee_id, amount, start_date, next_payment_date) VALUES (test.id('fam', 3), test.id('due', 3), 100, current_date, current_date)$$, 'a parent cannot set up payments for another family');
SELECT test.refused($$INSERT INTO recurring_payments (student_id, student_fee_id, amount, start_date, next_payment_date) VALUES (test.id('fam', 1), test.id('due', 3), 100, current_date, current_date)$$, 'a payment plan cannot point at another family''s fee');

-- Taking a test
SELECT test.act_as('asha');
SELECT test.ok((SELECT count(*) = 0 FROM get_test_questions(test.id('exam', 1))), 'questions stay hidden until the test is started');
INSERT INTO test_submissions (id, test_id, student_id, total_marks, status) VALUES (test.id('sit', 1), test.id('exam', 1), test.id('fam', 1), 6, 'in_progress');
SELECT test.ok((SELECT count(*) = 3 AND bool_or(options = '["3", "4"]') AND NOT bool_or(options::text LIKE '%correct%') FROM get_test_questions(test.id('exam', 1))), 'a started test shows questions without the answers');
SELECT test.ok((SELECT count(*) = 0 FROM questions), 'a student cannot read the question bank');
SELECT test.act_as('bala');
SELECT test.ok((SELECT count(*) = 0 FROM get_test_questions(test.id('exam', 1))), 'a classmate who has not started sees no questions');
SELECT test.act_as('asha');
INSERT INTO student_answers (submission_id, question_id, selected_option) VALUES
 (test.id('sit', 1), test.id('ask', 1), '4'), (test.id('sit', 1), test.id('ask', 2), '6'), (test.id('sit', 1), test.id('ask', 3), 'false');
UPDATE test_submissions SET status = 'submitted' WHERE id = test.id('sit', 1);
SELECT test.ok((SELECT obtained_marks = 4 FROM test_submissions WHERE id = test.id('sit', 1)), 'choices marked in the options and in the answer field both earn marks');
SELECT test.ok((SELECT count(*) = 2 FROM student_answers WHERE is_correct), 'each answer is marked the same way as the total');

-- Teachers stay within their classes
SELECT test.act_as('uma');
SELECT test.ok((SELECT string_agg(id::text, ',') = test.id('sit', 3)::text FROM test_submissions), 'a teacher sees only their classes'' test results');
SELECT test.ok((SELECT count(*) = 0 FROM student_answers), 'a teacher cannot read another class''s answers');
UPDATE test_submissions SET obtained_marks = 0;
UPDATE report_cards SET teacher_remarks = 'F' WHERE student_id <> test.id('fam', 3);
UPDATE questions SET correct_answer = 'x' WHERE id = test.id('ask', 1);
UPDATE tests SET title = 'Taken over' WHERE id = test.id('exam', 1);
UPDATE assignment_submissions SET marks_obtained = 0;
SELECT test.refused($$INSERT INTO tests (title, subject, duration_minutes, total_marks, passing_marks, class_id, created_by) VALUES ('x', 'Maths', 1, 1, 1, test.id('cls', 1), auth.uid())$$, 'a teacher cannot set a test for another class');
SELECT test.ok((SELECT string_agg(id::text, ',') = test.id('card', 3)::text FROM report_cards), 'a teacher sees only their own students'' report cards');
SELECT test.act_as('tara');
SELECT test.ok((SELECT count(*) = 1 FROM tests WHERE id = test.id('exam', 1)), 'a teacher sees a test an administrator set for their class');
UPDATE test_submissions SET obtained_marks = 5, status = 'graded' WHERE id = test.id('sit', 1);
INSERT INTO tests (title, subject, duration_minutes, total_marks, passing_marks, class_id, created_by) VALUES ('Mine', 'Maths', 1, 1, 1, test.id('cls', 1), auth.uid()) RETURNING id;
RESET ROLE;
SELECT test.ok((SELECT obtained_marks = 5 FROM test_submissions WHERE id = test.id('sit', 1)), 'a teacher can still grade their own class, and another class''s teacher did not change it');
SELECT test.ok((SELECT bool_and(teacher_remarks IS NULL) FROM report_cards WHERE id IN (test.id('card', 1), test.id('card', 2))), 'a teacher cannot change another class''s report cards');
SELECT test.ok((SELECT correct_answer = '' FROM questions WHERE id = test.id('ask', 1)), 'a teacher cannot change another teacher''s question');
SELECT test.ok((SELECT title = 'Ten' FROM tests WHERE id = test.id('exam', 1)), 'a teacher cannot change another class''s test');
SET ROLE authenticated;

-- Messaging
SELECT test.act_as('norole');
SELECT test.ok((SELECT count(*) = 0 FROM messaging_contacts()), 'an account with no role gets no contacts');
SELECT test.act_as('mum');
SELECT test.ok((SELECT array_agg(DISTINCT full_name) FILTER (WHERE role <> 'admin') = ARRAY['Tara'] AND count(*) FILTER (WHERE role = 'admin') > 0 FROM messaging_contacts()), 'a parent can write to their children''s teachers and administrators only');
SELECT test.act_as('tara');
SELECT test.ok((SELECT array_agg(full_name ORDER BY full_name) FILTER (WHERE role <> 'admin') = ARRAY['Asha', 'Bala', 'Mum'] FROM messaging_contacts()), 'a teacher can write to their class and its parents only');
SELECT test.act_as('mum');
INSERT INTO conversations (id, subject, created_by) VALUES (test.id('chat', 1), 'Hello', auth.uid()) RETURNING id;
INSERT INTO conversation_participants (conversation_id, user_id) VALUES (test.id('chat', 1), auth.uid()), (test.id('chat', 1), test.id('user-tara', 0));
SELECT test.refused($$INSERT INTO conversation_participants (conversation_id, user_id) VALUES (test.id('chat', 1), test.id('user-dad', 0))$$, 'a parent cannot pull another family into a conversation');
INSERT INTO messages (conversation_id, sender_id, content) VALUES (test.id('chat', 1), auth.uid(), 'Hi') RETURNING id;
SELECT test.act_as('tara');
SELECT test.ok((SELECT count(*) = 1 FROM messages), 'the teacher receives the message');
SELECT test.ok((SELECT array_agg(full_name ORDER BY full_name) = ARRAY['Mum', 'Tara'] FROM conversation_people(test.id('chat', 1))), 'people in a conversation see each other''s names');
SELECT test.act_as('dad');
SELECT test.ok((SELECT count(*) = 0 FROM conversations) AND (SELECT count(*) = 0 FROM messages) AND (SELECT count(*) = 0 FROM conversation_people(test.id('chat', 1))), 'an outsider sees nothing of the conversation');
RESET ROLE;
