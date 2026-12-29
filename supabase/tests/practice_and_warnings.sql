-- Practice, topic progress and early warnings, with people and classes of its own.
\set QUIET 1
\o /dev/null
RESET ROLE;
SELECT set_config('request.jwt.claim.sub', '', false);
INSERT INTO auth.users (id, email) SELECT test.id('user-' || who, 0), who || '@example.test' FROM unnest(ARRAY['pr-kid', 'pr-mum', 'pr-other', 'pr-teach', 'pr-out']) who;
INSERT INTO profiles (id, full_name) SELECT id, 'Practice' FROM auth.users WHERE email LIKE 'pr-%' ON CONFLICT DO NOTHING;
INSERT INTO user_roles (user_id, role) VALUES (test.id('user-pr-kid', 0), 'student'), (test.id('user-pr-other', 0), 'student'), (test.id('user-pr-mum', 0), 'parent'), (test.id('user-pr-teach', 0), 'teacher'), (test.id('user-pr-out', 0), 'teacher');
INSERT INTO students (id, user_id, full_name, email, grade, board) VALUES (test.id('pr', 1), test.id('user-pr-kid', 0), 'Pia', 'pia@example.test', '7', 'CBSE'), (test.id('pr', 2), test.id('user-pr-other', 0), 'Omar', 'omar@example.test', '7', 'ICSE');
INSERT INTO parents (student_id, user_id, full_name, email) VALUES (test.id('pr', 1), test.id('user-pr-mum', 0), 'Mum', 'pr-mum@example.test');
INSERT INTO teachers (id, user_id, full_name, email) VALUES (test.id('pr-teacher', 1), test.id('user-pr-teach', 0), 'Tara', 'tara@example.test'), (test.id('pr-teacher', 2), test.id('user-pr-out', 0), 'Outside', 'outside@example.test');
INSERT INTO classes (id, name, teacher_id) VALUES (test.id('pr-class', 1), 'Seven', test.id('pr-teacher', 1)), (test.id('pr-class', 2), 'Elsewhere', test.id('pr-teacher', 2));
INSERT INTO student_classes (student_id, class_id, enrolled_at) SELECT test.id('pr', n), test.id('pr-class', 1), now() - interval '1 year' FROM unnest(ARRAY[1, 2]) n;
-- 1 to 6: usable. 7: in an open test. 8: kept out by a teacher. 9: no right choice. 10: written. 11: another grade. 12: another board. 13: in a finished test.
INSERT INTO questions (id, question_text, question_type, subject, topic, grade, board, options, correct_answer, explanation, difficulty_level, for_practice)
SELECT test.id('pr-q', n), 'Question ' || n, CASE WHEN n = 10 THEN 'descriptive' WHEN n = 2 THEN 'true_false' ELSE 'mcq' END::question_type, 'Maths', CASE WHEN n <= 5 THEN 'Fractions' WHEN n = 6 THEN 'Angles' WHEN n = 13 THEN 'fractions ' ELSE 'Hidden' END,
 CASE WHEN n = 11 THEN '8' ELSE '7' END, CASE WHEN n = 12 THEN 'IB' ELSE 'CBSE' END,
 CASE WHEN n IN (2, 10) THEN NULL WHEN n = 9 THEN '["a", "b"]' WHEN n = 3 THEN '["right", "wrong"]' ELSE '[{"text": "right", "is_correct": true}, {"text": "wrong", "is_correct": false}]' END::jsonb,
 CASE WHEN n = 2 THEN 'true' WHEN n = 3 THEN 'right' WHEN n = 9 THEN 'z' END, 'Because ' || n, 'medium', n <> 8 FROM generate_series(1, 13) n;
INSERT INTO tests (id, title, subject, topic, duration_minutes, total_marks, passing_marks, status, class_id, ends_at) VALUES
 (test.id('pr-test', 1), 'Open', 'Maths', NULL, 30, 4, 1, 'active', test.id('pr-class', 1), NULL), (test.id('pr-test', 2), 'Over', 'Maths', NULL, 30, 4, 1, 'active', test.id('pr-class', 1), now() - interval '1 day'),
 (test.id('pr-test', 3), 'Paper', 'Maths', 'Angles', 30, 10, 4, 'completed', test.id('pr-class', 1), NULL);
INSERT INTO test_questions (test_id, question_id, question_order, marks) VALUES (test.id('pr-test', 1), test.id('pr-q', 7), 1, 4), (test.id('pr-test', 2), test.id('pr-q', 13), 1, 4);
CREATE FUNCTION test.session(place int DEFAULT 1) RETURNS uuid LANGUAGE sql SECURITY DEFINER AS $$ SELECT id FROM public.practice_sessions WHERE student_id = test.id('pr', 1) ORDER BY created_at DESC, id OFFSET place - 1 LIMIT 1 $$;
CREATE FUNCTION test.practised() RETURNS text[] LANGUAGE sql SECURITY DEFINER AS $$ SELECT array_agg(q.question_text ORDER BY q.question_text) FROM public.practice_answers a JOIN public.questions q ON q.id = a.question_id WHERE a.session_id = test.session() $$;
SET ROLE authenticated;

SELECT test.act_as('pr-kid');
SELECT test.ok((SELECT count(*) = 2 AND sum(available) = 7 AND bool_and(level = 'not_started') FROM topic_progress(test.id('pr', 1))), 'a student sees topics that have usable questions, ignoring capital letters and spaces');
SELECT start_practice('maths', NULL, 20);
SELECT test.ok(test.practised() = ARRAY['Question 1', 'Question 13', 'Question 2', 'Question 3', 'Question 4', 'Question 5', 'Question 6'], 'practice leaves out open tests, held back, unmarkable, written, other grade and other board questions');
SELECT test.ok((SELECT count(*) = 7 AND bool_and(NOT q ? 'correct' AND NOT q ? 'explanation' AND jsonb_typeof(q -> 'choices' -> 0) = 'string') FROM jsonb_array_elements(get_practice(test.session()) -> 'questions') q), 'answers are not sent before a question is answered');
SELECT test.refused($$SELECT * FROM practice_answers$$, 'the practice tables cannot be read directly');
SELECT test.refused($$SELECT * FROM practice_pool(test.id('pr', 1))$$, 'nor can the pool of questions');
SELECT test.ok((SELECT count(*) = 0 FROM questions), 'nor the question bank');
SELECT test.ok((SELECT a ->> 'is_correct' = 'true' AND a ->> 'explanation' = 'Because 1' AND a -> 'correct' = '["right"]' FROM answer_practice(test.session(), test.id('pr-q', 1), 'right') a), 'a right answer comes back with its explanation');
SELECT test.ok((SELECT a ->> 'is_correct' = 'false' AND a -> 'correct' = '["true"]' FROM answer_practice(test.session(), test.id('pr-q', 2), 'false') a), 'a wrong answer shows the right one');
SELECT test.ok((SELECT a ->> 'is_correct' = 'false' AND a ->> 'selected' = 'false' FROM answer_practice(test.session(), test.id('pr-q', 2), 'true') a), 'the first answer stands');
SELECT test.ok((SELECT a ->> 'is_correct' = 'false' FROM answer_practice(test.session(), test.id('pr-q', 3), NULL) a), 'asking for the answer does not count as right');
SELECT answer_practice(test.session(), test.id('pr-q', 4), 'right');
SELECT test.ok((SELECT level = 'too_little' AND questions = 4 FROM topic_progress(test.id('pr', 1)) WHERE topic = 'Fractions'), 'four questions are too few to judge');
SELECT answer_practice(test.session(), test.id('pr-q', 5), 'right');
SELECT test.ok((SELECT level = 'getting_there' AND percentage = 60 AND practice_percentage = 60 AND test_percentage IS NULL FROM topic_progress(test.id('pr', 1)) WHERE topic = 'Fractions'), 'three of five right is getting there');
SELECT test.ok((SELECT total = 7 AND answered = 5 AND correct = 3 FROM my_practice()), 'the practice list shows how far it got');
SELECT test.refused($$SELECT answer_practice(test.session(), test.id('pr-q', 7), 'right')$$, 'a question outside the practice cannot be answered');
SELECT start_practice('x', p_again := test.session());
SELECT test.ok((SELECT jsonb_array_length(get_practice(test.session()) -> 'questions') = 7), 'the same questions can be taken again');
SELECT answer_practice(test.session(), test.id('pr-q', 2), 'true');
SELECT test.ok((SELECT percentage = 60 FROM topic_progress(test.id('pr', 1)) WHERE topic = 'Fractions'), 'repeating a question at once does not raise progress');
SELECT test.refused($$SELECT start_practice('History')$$, 'a subject without questions says so', 'P0001');

RESET ROLE;
INSERT INTO test_questions (test_id, question_id, question_order, marks) VALUES (test.id('pr-test', 1), test.id('pr-q', 1), 2, 4);
SET ROLE authenticated;
SELECT test.ok((SELECT bool_and(q ->> 'text' <> 'Question 1') FROM jsonb_array_elements(get_practice(test.session(2)) -> 'questions') q), 'a question that joins an open test disappears from practice, answers included');
SELECT test.refused($$SELECT answer_practice(test.session(), test.id('pr-q', 1), 'right')$$, 'and can no longer be answered', 'P0001');

SELECT test.act_as('pr-other');
SELECT test.refused($$SELECT get_practice(test.session())$$, 'another student cannot open it');
SELECT test.refused($$SELECT answer_practice(test.session(), test.id('pr-q', 6), 'right')$$, 'or answer in it');
SELECT test.refused($$SELECT start_practice('x', p_again := test.session())$$, 'or repeat it');
SELECT test.refused($$SELECT * FROM topic_progress(test.id('pr', 1))$$, 'or see the progress of someone else');
SELECT test.refused($$SELECT start_practice('Maths')$$, 'a student of another board gets none of these questions', 'P0001');
SELECT test.act_as('pr-mum');
SELECT test.ok((SELECT count(*) = 2 FROM topic_progress(test.id('pr', 1))), 'a parent sees their child''s progress');
SELECT test.refused($$SELECT * FROM topic_progress(test.id('pr', 2))$$, 'but no other child''s');
SELECT test.refused($$SELECT start_practice('Maths')$$, 'a parent cannot practise as the child');

-- Tests and paper tests
RESET ROLE;
SELECT set_config('request.jwt.claim.sub', '', false);
INSERT INTO test_submissions (id, test_id, student_id, status, obtained_marks, total_marks, percentage, submitted_at) VALUES (test.id('pr-sub', 1), test.id('pr-test', 2), test.id('pr', 1), 'graded', 1, 4, 25, now() - interval '1 day');
INSERT INTO student_answers (submission_id, question_id, marks_obtained, marks_assigned) VALUES (test.id('pr-sub', 1), test.id('pr-q', 13), 0, 1);
INSERT INTO offline_test_scores (test_id, student_id, obtained_marks, total_marks, percentage) VALUES (test.id('pr-test', 3), test.id('pr', 1), 9, 10, 90);
SET ROLE authenticated;
SELECT test.act_as('pr-kid');
SELECT test.ok((SELECT test_percentage = 25 AND questions = 6 AND percentage = 54.2 AND level = 'needs_work' FROM topic_progress(test.id('pr', 1)) WHERE topic = 'Fractions'), 'marks a teacher gave for a question count towards its topic');
SELECT test.ok((SELECT level = 'strong' AND questions = 10 FROM topic_progress(test.id('pr', 1)) WHERE topic = 'Angles'), 'a paper test on one topic counts as ten questions');
SELECT start_practice('Maths', NULL, 5);
SELECT test.ok((SELECT q ->> 'topic' <> 'Angles' FROM jsonb_array_elements(get_practice(test.session()) -> 'questions') WITH ORDINALITY AS x (q, n) WHERE n = 1), 'mixed practice starts with the weakest topic');
SELECT test.refused($$SELECT class_topics(test.id('pr-class', 1))$$, 'a student cannot see the class');
SELECT test.act_as('pr-out');
SELECT test.refused($$SELECT class_topics(test.id('pr-class', 1))$$, 'nor can a teacher of another class');
SELECT test.act_as('pr-teach');
SELECT test.ok((SELECT t ->> 'students' = '2' AND t -> 'topics' -> 0 ->> 'topic' = 'Fractions' AND t -> 'topics' -> 0 -> 'students' -> 0 ->> 'name' = 'Pia' FROM class_topics(test.id('pr-class', 1)) t), 'the teacher sees the class''s weakest topic first');

-- Early warnings
RESET ROLE;
SELECT set_config('request.jwt.claim.sub', '', false);
INSERT INTO attendance_records (student_id, class_id, attendance_date, status)
SELECT test.id('pr', s), test.id('pr-class', 1), test.today() - n * 2, CASE WHEN s = 1 AND n IN (4, 5, 6) THEN 'absent' WHEN n = 7 THEN 'excused' ELSE 'late' END::attendance_status FROM generate_series(1, 9) n, generate_series(1, 2) s;
INSERT INTO tests (id, title, subject, duration_minutes, total_marks, passing_marks, status, class_id) SELECT test.id('pr-old', n), 'Old ' || n, 'Science', 30, 10, 4, 'completed', test.id('pr-class', 1) FROM generate_series(1, 6) n;
INSERT INTO offline_test_scores (test_id, student_id, obtained_marks, total_marks, percentage, created_at)
SELECT test.id('pr-old', n), test.id('pr', 2), CASE WHEN n <= 3 THEN 6 ELSE 8 END, 10, CASE WHEN n <= 3 THEN 60 ELSE 80 END, now() - n * interval '5 days' FROM generate_series(1, 6) n;
SET ROLE authenticated;
SELECT test.act_as('pr-kid');
SELECT test.refused($$SELECT * FROM early_warnings()$$, 'a student cannot see the warning list');
SELECT test.act_as('pr-mum');
SELECT test.refused($$SELECT * FROM early_warnings()$$, 'nor can a parent');
SELECT test.act_as('pr-out');
SELECT test.ok((SELECT count(*) = 0 FROM early_warnings()), 'a teacher sees nobody from other classes');
SELECT test.act_as('pr-teach');
SELECT test.ok((SELECT count(*) = 2 AND bool_and(level = 'watch' AND NOT handled) FROM early_warnings()), 'one sign means keep watching');
SELECT test.ok((SELECT signs -> 0 ->> 'detail' = 'Came to 5 of 8 classes in 30 days (63%)' FROM early_warnings() WHERE full_name = 'Pia'), 'low attendance is explained, without the excused day');
SELECT test.ok((SELECT signs -> 0 ->> 'detail' = 'Test average fell from 80% to 60%' FROM early_warnings() WHERE full_name = 'Omar'), 'falling marks are explained');
SELECT test.refused($$SELECT follow_up_student(test.id('pr', 1), ' ')$$, 'a follow-up needs a note', 'P0001');
SELECT follow_up_student(test.id('pr', 1), 'Called home');
SELECT test.ok((SELECT handled AND follow_up ->> 'note' = 'Called home' AND follow_up ->> 'by' = 'Tara' FROM early_warnings() WHERE full_name = 'Pia'), 'a follow-up takes the student off the open list');
SELECT test.refused($$INSERT INTO student_follow_ups (student_id, note) VALUES (test.id('pr', 1), 'x')$$, 'follow-ups go through their function');
SELECT test.act_as('pr-out');
SELECT test.refused($$SELECT follow_up_student(test.id('pr', 1), 'x')$$, 'a teacher cannot follow up someone they do not teach');
SELECT test.ok((SELECT count(*) = 0 FROM student_follow_ups), 'or read the note');
SELECT test.act_as('pr-mum');
SELECT test.ok((SELECT count(*) = 0 FROM student_follow_ups), 'families cannot read the notes');
RESET ROLE;
SELECT set_config('request.jwt.claim.sub', '', false);
INSERT INTO assignments (id, title, subject, due_date, assigned_date, class_id, status, assign_to) SELECT test.id('pr-hw', n), 'Task ' || n, 'Maths', now() - n * interval '2 days', now() - interval '20 days', test.id('pr-class', 1), 'published', 'all' FROM generate_series(1, 4) n;
INSERT INTO assignment_submissions (assignment_id, student_id) SELECT test.id('pr-hw', n), test.id('pr', 2) FROM generate_series(1, 3) n;
SET ROLE authenticated;
SELECT test.act_as('pr-teach');
SELECT test.ok((SELECT level = 'act' AND NOT handled AND signs -> 1 ->> 'detail' = 'Missed 3 of 3 homework tasks in 30 days' FROM early_warnings() WHERE full_name = 'Pia'), 'a new sign brings the student back, and homework nobody handed in online is ignored');
SELECT test.act_as('head');
SELECT test.ok((SELECT count(*) >= 2 FROM early_warnings()), 'an administrator sees every class');
SELECT test.ok((SELECT count(*) = 1 AND bool_and(actor_name = 'Tara' AND changes IS NULL) FROM audit_logs WHERE entity_type = 'student_follow_ups' AND subject = 'Pia'), 'the log says who followed up which student, without the note');
SELECT test.act_as('desk');
SELECT test.refused($$SELECT * FROM early_warnings()$$, 'staff accounts cannot see the early warning list');
SELECT test.refused($$SELECT follow_up_student(test.id('pr', 1), 'x')$$, 'or follow up a student');
SELECT test.refused($$SELECT * FROM topic_progress(test.id('pr', 1))$$, 'or see topic progress');
SELECT test.ok((SELECT count(*) = 0 FROM student_follow_ups), 'or read the notes');
RESET ROLE;
SET ROLE anon;
SELECT set_config('request.jwt.claim.sub', '', false);
SELECT test.refused($$SELECT * FROM early_warnings()$$, 'signed-out visitors get nothing');
SELECT test.refused($$SELECT * FROM topic_progress(test.id('pr', 1))$$, 'nor any progress');
RESET ROLE;
