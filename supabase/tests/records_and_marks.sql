-- Records survive deletes, marks stay within range. Runs after family_and_messaging.sql.
\set QUIET 1
\o /dev/null
RESET ROLE;
SELECT set_config('request.jwt.claim.sub', '', false);
INSERT INTO questions (id, question_text, question_type, subject, correct_answer) VALUES
 (test.id('rm-q', 1), 'Pick', 'mcq', 'Maths', '4'), (test.id('rm-q', 2), 'Explain', 'descriptive', 'Maths', ''), (test.id('rm-q', 3), 'Spare', 'mcq', 'Maths', '4');
INSERT INTO tests (id, title, subject, duration_minutes, total_marks, passing_marks, status, class_id) VALUES
 (test.id('rm-test', 1), 'Choices', 'Maths', 30, 4, 1, 'active', test.id('cls', 1)), (test.id('rm-test', 2), 'Written', 'Maths', 30, 10, 1, 'active', test.id('cls', 1));
INSERT INTO test_questions (test_id, question_id, question_order, marks) VALUES
 (test.id('rm-test', 1), test.id('rm-q', 1), 1, 4), (test.id('rm-test', 2), test.id('rm-q', 1), 1, 4), (test.id('rm-test', 2), test.id('rm-q', 2), 2, 6);
INSERT INTO classes (id, name) VALUES (test.id('rm-class', 1), 'Empty');
INSERT INTO student_classes (student_id, class_id) VALUES (test.id('fam', 1), test.id('rm-class', 1));
UPDATE assignments SET total_marks = 10 WHERE id = test.id('hw', 1);
SET ROLE authenticated;

SELECT test.act_as('asha');
INSERT INTO test_submissions (id, test_id, student_id, status) VALUES
 (test.id('rm-sit', 1), test.id('rm-test', 1), test.id('fam', 1), 'in_progress'), (test.id('rm-sit', 2), test.id('rm-test', 2), test.id('fam', 1), 'in_progress');
INSERT INTO student_answers (id, submission_id, question_id, selected_option) VALUES
 (test.id('rm-a', 1), test.id('rm-sit', 1), test.id('rm-q', 1), '4'), (test.id('rm-a', 2), test.id('rm-sit', 2), test.id('rm-q', 1), '4');
INSERT INTO student_answers (id, submission_id, question_id, answer_text) VALUES (test.id('rm-a', 3), test.id('rm-sit', 2), test.id('rm-q', 2), 'Because');
UPDATE test_submissions SET status = 'submitted' WHERE id IN (test.id('rm-sit', 1), test.id('rm-sit', 2));
SELECT test.ok((SELECT status = 'graded' AND grade = 'A+' AND percentage = 100 FROM test_submissions WHERE id = test.id('rm-sit', 1)), 'a test with only choices is final at once');
SELECT test.ok((SELECT status = 'submitted' AND grade IS NULL FROM test_submissions WHERE id = test.id('rm-sit', 2)), 'a test with a written answer waits for the teacher');

INSERT INTO assignment_submissions (assignment_id, student_id, submission_text) VALUES (test.id('hw', 1), test.id('fam', 1), 'Work');

SELECT test.act_as('tara');
SELECT test.refused($$UPDATE student_answers SET marks_assigned = 7 WHERE id = test.id('rm-a', 3)$$, 'a question cannot earn more than its marks', '23514');
SELECT test.refused($$UPDATE student_answers SET marks_assigned = -1 WHERE id = test.id('rm-a', 3)$$, 'a question cannot earn negative marks', '23514');
UPDATE student_answers SET marks_assigned = 6 WHERE id = test.id('rm-a', 3);
SELECT test.refused($$UPDATE test_submissions SET obtained_marks = 11 WHERE id = test.id('rm-sit', 2)$$, 'a test cannot earn more than its total', '23514');
UPDATE test_submissions SET obtained_marks = 10, percentage = 100, status = 'graded' WHERE id = test.id('rm-sit', 2);
SELECT test.ok((SELECT obtained_marks = 10 FROM test_submissions WHERE id = test.id('rm-sit', 2)), 'full marks are allowed');
SELECT test.refused($$INSERT INTO offline_test_scores (test_id, student_id, obtained_marks, total_marks, percentage) VALUES (test.id('rm-test', 1), test.id('fam', 1), 5, 100, 5)$$, 'offline marks follow the test''s own total', '23514');
SELECT test.refused($$UPDATE assignment_submissions SET marks_obtained = 99 WHERE assignment_id = test.id('hw', 1)$$, 'homework cannot earn more than its marks', '23514');
SELECT test.refused($$INSERT INTO attendance_records (student_id, class_id, attendance_date, marked_by) VALUES (test.id('fam', 1), test.id('cls', 1), (now() AT TIME ZONE 'Asia/Kolkata')::date + 1, auth.uid())$$, 'tomorrow''s attendance is refused', '23514');
INSERT INTO attendance_records (student_id, class_id, attendance_date, marked_by) VALUES (test.id('fam', 1), test.id('cls', 1), (now() AT TIME ZONE 'Asia/Kolkata')::date, auth.uid());

SELECT test.act_as('head');
SELECT test.refused($$DELETE FROM questions WHERE id = test.id('rm-q', 1)$$, 'a question used in a test cannot be deleted', '23503');
DELETE FROM questions WHERE id = test.id('rm-q', 3);
SELECT test.refused($$DELETE FROM classes WHERE id = test.id('cls', 1)$$, 'a class with records cannot be deleted', '23503');
DELETE FROM classes WHERE id = test.id('rm-class', 1);
SELECT test.ok((SELECT count(*) = 0 FROM questions WHERE id = test.id('rm-q', 3)) AND (SELECT count(*) = 0 FROM classes WHERE id = test.id('rm-class', 1)), 'unused questions and empty classes can still be deleted');
DELETE FROM tests WHERE id = test.id('rm-test', 1);
SELECT test.ok((SELECT count(*) = 0 FROM tests WHERE id = test.id('rm-test', 1)), 'a test can still be deleted');
RESET ROLE;
