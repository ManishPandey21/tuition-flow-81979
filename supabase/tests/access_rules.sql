-- Each check acts as a signed-in person through the same role and claims Supabase uses. Run with run.sh.
\set QUIET 1
\o /dev/null
CREATE SCHEMA test;
GRANT USAGE ON SCHEMA test TO anon, authenticated;
CREATE FUNCTION test.id(kind text, n int) RETURNS uuid LANGUAGE sql IMMUTABLE AS $$ SELECT md5(kind || n)::uuid $$;
CREATE FUNCTION test.act_as(who text) RETURNS void LANGUAGE sql AS $$
 SELECT set_config('request.jwt.claim.sub', test.id('user-' || who, 0)::text, false), set_config('request.jwt.claim.role', 'authenticated', false) $$;
CREATE FUNCTION test.ok(passed boolean, label text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN IF passed IS NOT TRUE THEN RAISE EXCEPTION 'FAILED: %', label; END IF; RAISE NOTICE 'ok: %', label; END $$;
CREATE FUNCTION test.refused(statement text, label text, expected text DEFAULT '42501') RETURNS void LANGUAGE plpgsql AS $$
BEGIN
 BEGIN EXECUTE statement;
 EXCEPTION WHEN OTHERS THEN
  IF SQLSTATE = expected THEN RAISE NOTICE 'ok: %', label; RETURN; END IF;
  RAISE EXCEPTION 'FAILED: % (unexpected error % %)', label, SQLSTATE, SQLERRM;
 END;
 RAISE EXCEPTION 'FAILED: % (it was allowed)', label;
END $$;

INSERT INTO auth.users (id, email) SELECT test.id('user-' || who, 0), who || '@example.test'
FROM unnest(ARRAY['norole', 'student', 'other', 'parent', 'teacher', 'admin']) who;
INSERT INTO user_roles (user_id, role) VALUES
 (test.id('user-student', 0), 'student'), (test.id('user-other', 0), 'student'), (test.id('user-parent', 0), 'parent'),
 (test.id('user-teacher', 0), 'teacher'), (test.id('user-admin', 0), 'admin');
INSERT INTO students (id, user_id, full_name, email, phone, board, grade, monthly_fee) VALUES
 (test.id('student', 1), test.id('user-student', 0), 'Student One', 'student@example.test', '9876543210', 'CBSE', '10', 1000),
 (test.id('student', 2), test.id('user-other', 0), 'Student Two', 'other@example.test', '9876543211', 'CBSE', '10', 1000);
INSERT INTO parents (student_id, user_id, full_name, email) VALUES (test.id('student', 1), test.id('user-parent', 0), 'Parent', 'parent@example.test');
INSERT INTO teachers (id, user_id, full_name, email) VALUES (test.id('teacher', 1), test.id('user-teacher', 0), 'Teacher', 'teacher@example.test');
INSERT INTO classes (id, name, teacher_id) VALUES (test.id('class', 1), 'Ten', test.id('teacher', 1)), (test.id('class', 2), 'Other', NULL);
INSERT INTO student_classes (student_id, class_id) VALUES (test.id('student', 1), test.id('class', 1));
INSERT INTO assignments (id, title, subject, due_date, class_id, created_by, status, assign_to) VALUES
 (test.id('assignment', 1), 'Open', 'Maths', now() + interval '1 day', test.id('class', 1), test.id('user-teacher', 0), 'published', 'all'),
 (test.id('assignment', 2), 'Past due', 'Maths', now() - interval '1 day', test.id('class', 1), test.id('user-teacher', 0), 'published', 'all'),
 (test.id('assignment', 3), 'Draft', 'Maths', now() + interval '1 day', test.id('class', 1), test.id('user-teacher', 0), 'draft', 'all');
INSERT INTO tests (id, title, subject, duration_minutes, total_marks, passing_marks, status, class_id, created_by, starts_at, ends_at) VALUES
 (test.id('test', 1), 'Open', 'Maths', 30, 8, 1, 'active', test.id('class', 1), test.id('user-teacher', 0), NULL, NULL),
 (test.id('test', 2), 'Ended', 'Maths', 30, 8, 1, 'active', test.id('class', 1), test.id('user-teacher', 0), NULL, now() - interval '1 day'),
 (test.id('test', 3), 'Not started', 'Maths', 30, 8, 1, 'active', test.id('class', 1), test.id('user-teacher', 0), now() + interval '1 day', NULL);
INSERT INTO questions (id, question_text, question_type, subject, correct_answer, created_by) VALUES
 (test.id('question', 1), '2+2', 'mcq', 'Maths', '4', test.id('user-teacher', 0)),
 (test.id('question', 2), '3+3', 'mcq', 'Maths', '6', test.id('user-teacher', 0));
INSERT INTO test_questions (test_id, question_id, question_order, marks) VALUES
 (test.id('test', 1), test.id('question', 1), 1, 4), (test.id('test', 1), test.id('question', 2), 2, 4);

SET ROLE authenticated;

-- Parent links
SELECT test.act_as('norole');
SELECT test.refused($$INSERT INTO parents (student_id, user_id, full_name) VALUES (test.id('student', 1), auth.uid(), 'Stranger')$$, 'a stranger cannot link themselves to a student');
SELECT test.ok((SELECT count(*) = 0 FROM students), 'a stranger sees no students');
SELECT test.act_as('parent');
SELECT test.refused($$INSERT INTO parents (student_id, user_id, full_name) VALUES (test.id('student', 2), auth.uid(), 'Parent')$$, 'a parent cannot link another child');
SELECT test.ok((SELECT count(*) = 1 FROM students), 'a parent still sees their own child');
UPDATE parents SET full_name = 'Parent Renamed' WHERE user_id = auth.uid();
SELECT test.ok((SELECT full_name = 'Parent Renamed' FROM parents), 'a parent can still edit their contact details');
SELECT test.act_as('admin');
INSERT INTO parents (student_id, full_name, email) VALUES (test.id('student', 2), 'Added by admin', 'second@example.test');
SELECT test.ok((SELECT count(*) = 2 FROM parents), 'an administrator can add a parent');

-- Announcements
SELECT test.act_as('norole');
SELECT test.refused($$INSERT INTO announcements (title, content, audience, created_by) VALUES ('Fake', 'x', 'all', auth.uid())$$, 'an account with no role cannot announce');
SELECT test.act_as('student');
SELECT test.refused($$INSERT INTO announcements (title, content, audience, created_by) VALUES ('Fake', 'x', 'all', auth.uid())$$, 'a student cannot announce');
SELECT test.act_as('teacher');
INSERT INTO announcements (title, content, audience, created_by) VALUES ('All', 'x', 'all', auth.uid()) RETURNING id;
INSERT INTO announcements (title, content, audience, class_id, created_by) VALUES ('Class', 'x', 'class', test.id('class', 1), auth.uid()) RETURNING id;
SELECT test.refused($$INSERT INTO announcements (title, content, audience, class_id, created_by) VALUES ('Other', 'x', 'class', test.id('class', 2), auth.uid())$$, 'a teacher cannot announce to another class');
SELECT test.refused($$UPDATE announcements SET class_id = test.id('class', 2) WHERE title = 'Class'$$, 'a teacher cannot move an announcement to another class');
SELECT test.refused($$INSERT INTO announcements (title, content, audience, created_by) VALUES ('Forged', 'x', 'all', test.id('user-admin', 0))$$, 'a teacher cannot announce as someone else');
UPDATE announcements SET content = 'edited' WHERE title = 'All';
SELECT test.ok((SELECT content = 'edited' FROM announcements WHERE title = 'All'), 'a teacher can edit their announcement');
SELECT test.act_as('admin');
INSERT INTO announcements (title, content, audience, class_id, created_by) VALUES ('Admin', 'x', 'class', test.id('class', 2), auth.uid()) RETURNING id;
SELECT test.act_as('student');
SELECT test.ok((SELECT count(*) = 2 FROM announcements), 'a student still reads announcements for them');

-- Homework
INSERT INTO assignment_submissions (assignment_id, student_id, submission_text, status, marks_obtained, feedback, graded_at)
VALUES (test.id('assignment', 1), test.id('student', 1), 'work', 'graded', 100, 'Great', now()) RETURNING id;
SELECT test.ok((SELECT marks_obtained IS NULL AND feedback IS NULL AND graded_at IS NULL AND status = 'submitted' FROM assignment_submissions), 'marks sent with new homework are dropped');
UPDATE assignment_submissions SET submission_text = 'better', marks_obtained = 100, status = 'graded';
SELECT test.ok((SELECT submission_text = 'better' AND marks_obtained IS NULL AND status = 'submitted' FROM assignment_submissions), 'a student can revise work but not mark it');
INSERT INTO assignment_submissions (assignment_id, student_id, status) VALUES (test.id('assignment', 2), test.id('student', 1), 'submitted');
SELECT test.ok((SELECT status = 'late' FROM assignment_submissions WHERE assignment_id = test.id('assignment', 2)), 'late work is recorded as late');
SELECT test.refused($$INSERT INTO assignment_submissions (assignment_id, student_id) VALUES (test.id('assignment', 3), test.id('student', 1))$$, 'a draft assignment cannot be submitted');
SELECT test.act_as('teacher');
UPDATE assignment_submissions SET marks_obtained = 8, feedback = 'Good', status = 'graded', graded_by = auth.uid(), graded_at = now() WHERE assignment_id = test.id('assignment', 1);
SELECT test.act_as('student');
SELECT test.ok((SELECT marks_obtained = 8 AND status = 'graded' FROM assignment_submissions WHERE assignment_id = test.id('assignment', 1)), 'a teacher can still grade');
SELECT test.refused($$UPDATE assignment_submissions SET submission_text = 'after' WHERE assignment_id = test.id('assignment', 1)$$, 'graded work cannot be changed');

-- Student profile
SELECT test.refused($$UPDATE students SET enrollment_status = 'inactive' WHERE user_id = auth.uid()$$, 'a student cannot deactivate themselves');
SELECT test.refused($$UPDATE students SET grade = '12' WHERE user_id = auth.uid()$$, 'a student cannot change grade');
SELECT test.refused($$UPDATE students SET monthly_fee = 1 WHERE user_id = auth.uid()$$, 'a student cannot change their fee');
UPDATE students SET full_name = 'Student Uno', phone = '9876500000', address = 'New', photo_url = 'students/a.jpg' WHERE user_id = auth.uid();
SELECT test.ok((SELECT full_name = 'Student Uno' AND phone = '+919876500000' FROM students), 'a student can still edit contact details');
SELECT test.act_as('admin');
UPDATE students SET enrollment_status = 'inactive', grade = '11' WHERE id = test.id('student', 2);
SELECT test.ok((SELECT enrollment_status = 'inactive' AND grade = '11' FROM students WHERE id = test.id('student', 2)), 'an administrator can still change enrolment');

-- Online tests
SELECT test.act_as('other');
SELECT test.refused($$INSERT INTO test_submissions (test_id, student_id, total_marks, status) VALUES (test.id('test', 1), test.id('student', 2), 8, 'in_progress')$$, 'a student outside the class cannot start a test');
SELECT test.act_as('student');
SELECT test.refused($$INSERT INTO test_submissions (test_id, student_id, total_marks, status) VALUES (test.id('test', 2), test.id('student', 1), 8, 'in_progress')$$, 'an ended test cannot be started');
SELECT test.refused($$INSERT INTO test_submissions (test_id, student_id, total_marks, status) VALUES (test.id('test', 3), test.id('student', 1), 8, 'in_progress')$$, 'a future test cannot be started');
INSERT INTO test_submissions (id, test_id, student_id, total_marks, status) VALUES (test.id('submission', 1), test.id('test', 1), test.id('student', 1), 999, 'in_progress') RETURNING id;
INSERT INTO student_answers (submission_id, question_id, selected_option, is_correct, marks_obtained) VALUES
 (test.id('submission', 1), test.id('question', 1), '4', true, 4), (test.id('submission', 1), test.id('question', 2), '5', true, 4);
SELECT test.ok((SELECT bool_and(is_correct IS NULL AND marks_obtained IS NULL) FROM student_answers), 'answers do not reveal correctness during a test');
-- Backdate the attempt as the server; the student cannot move their own start time.
UPDATE test_submissions SET started_at = now() + interval '1 day';
SELECT test.ok((SELECT started_at <= now() FROM test_submissions), 'a student cannot extend their own test');
RESET ROLE;
SELECT set_config('request.jwt.claim.sub', '', false);
UPDATE test_submissions SET started_at = now() - interval '33 minutes';
SET ROLE authenticated;
SELECT test.act_as('student');
SELECT test.refused($$UPDATE student_answers SET selected_option = '6' WHERE question_id = test.id('question', 2)$$, 'answers are refused after time is up', 'LT001');
UPDATE test_submissions SET status = 'submitted', obtained_marks = 8;
SELECT test.ok((SELECT obtained_marks = 4 AND percentage = 50 AND total_marks = 8 FROM test_submissions), 'a late submission is still graded by the server');
SELECT test.ok((SELECT is_correct AND marks_obtained = 4 FROM student_answers WHERE question_id = test.id('question', 1)), 'a right answer is marked after submission');
SELECT test.ok((SELECT NOT is_correct AND marks_obtained = 0 FROM student_answers WHERE question_id = test.id('question', 2)), 'a wrong answer is marked after submission');

-- Registration
RESET ROLE;
SET ROLE anon;
SELECT set_config('request.jwt.claim.sub', '', false), set_config('request.jwt.claim.role', 'anon', false);
INSERT INTO student_registrations (id, first_name, last_name, email, parent_email, registration_source, student_verification_token, parent_verification_token, verification_sent_at)
VALUES (test.id('registration', 1), 'New', 'Student', 'new@example.test', 'newparent@example.test', 'self_signup', 'known', 'known', now());
RESET ROLE;
SELECT set_config('request.jwt.claim.role', 'service_role', false);
SELECT test.ok((SELECT student_verification_token <> 'known' AND parent_verification_token <> 'known' AND student_verification_token <> parent_verification_token AND verification_sent_at IS NULL FROM student_registrations), 'applicants cannot choose verification codes');
UPDATE student_registrations SET student_email_verified = true, parent_email_verified = true;
SET ROLE authenticated;
SELECT test.act_as('admin');
UPDATE student_registrations SET first_name = 'Renamed', email = 'NEW@example.test';
SELECT test.ok((SELECT student_email_verified AND parent_email_verified FROM student_registrations), 'editing other details keeps verification');
UPDATE student_registrations SET parent_email = 'changed@example.test';
SELECT test.ok((SELECT student_email_verified AND NOT parent_email_verified FROM student_registrations), 'a changed email must be verified again');
UPDATE student_registrations SET student_email_verified = false, parent_email_verified = false;
UPDATE student_registrations SET student_email_verified = true, parent_email_verified = true;
SELECT test.ok((SELECT NOT student_email_verified AND NOT parent_email_verified FROM student_registrations), 'browser callers cannot grant themselves email verification');
