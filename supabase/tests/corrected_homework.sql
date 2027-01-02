-- Drafts, marking and corrected copies. Runs after the other files and brings its own people.
\set QUIET 1
\o /dev/null
RESET ROLE;
SELECT set_config('request.jwt.claim.sub', '', false), set_config('request.jwt.claim.role', '', false);
INSERT INTO auth.users (id, email) SELECT test.id('user-' || who, 0), who || '@corrected.test' FROM unnest(ARRAY['cc-kid', 'cc-peer', 'cc-mum', 'cc-peermum', 'cc-teach', 'cc-other']) who;
INSERT INTO user_roles (user_id, role) SELECT test.id('user-' || who, 0), role::app_role FROM (VALUES
 ('cc-kid', 'student'), ('cc-peer', 'student'), ('cc-mum', 'parent'), ('cc-peermum', 'parent'), ('cc-teach', 'teacher'), ('cc-other', 'teacher')) r(who, role) ON CONFLICT DO NOTHING;
INSERT INTO students (id, user_id, full_name, email, phone, board, grade) VALUES
 (test.id('cc', 1), test.id('user-cc-kid', 0), 'Kid', 'cc-kid@corrected.test', '9876511001', 'CBSE', '10'),
 (test.id('cc', 2), test.id('user-cc-peer', 0), 'Peer', 'cc-peer@corrected.test', '9876511002', 'CBSE', '10'),
 (test.id('cc', 3), NULL, 'Elsewhere', 'cc-else@corrected.test', '9876511003', 'CBSE', '10');
INSERT INTO parents (student_id, user_id, full_name, email) VALUES
 (test.id('cc', 1), test.id('user-cc-mum', 0), 'Mum', 'cc-mum@corrected.test'), (test.id('cc', 2), test.id('user-cc-peermum', 0), 'Peer Mum', 'cc-peermum@corrected.test');
INSERT INTO teachers (id, user_id, full_name, email) VALUES
 (test.id('cc-t', 1), test.id('user-cc-teach', 0), 'Teach', 'cc-teach@corrected.test'), (test.id('cc-t', 2), test.id('user-cc-other', 0), 'Other', 'cc-other@corrected.test');
INSERT INTO classes (id, name, teacher_id) VALUES (test.id('cc-class', 1), 'Corrected Ten', test.id('cc-t', 1));
INSERT INTO student_classes (student_id, class_id) VALUES (test.id('cc', 1), test.id('cc-class', 1)), (test.id('cc', 2), test.id('cc-class', 1));
CREATE TABLE test.cc_paths AS SELECT test.id('cc-hw', 1) || '/question.pdf' AS question, test.id('cc-sub', 1) || '/work.jpg' AS work,
 test.id('cc-hw', 1) || '/corrected/' || test.id('cc-sub', 1) || '/fixed.pdf' AS corrected;
GRANT SELECT ON test.cc_paths TO authenticated;
SET ROLE authenticated;

-- A draft stays with the teacher until it is published
SELECT test.act_as('cc-teach');
INSERT INTO assignments (id, title, subject, due_date, class_id, created_by, status, total_marks) VALUES (test.id('cc-hw', 1), 'Corrected', 'Maths', now() + interval '1 day', test.id('cc-class', 1), auth.uid(), 'draft', 10);
INSERT INTO assignment_attachments (assignment_id, file_name, file_path, uploaded_by) SELECT test.id('cc-hw', 1), 'question.pdf', question, auth.uid() FROM test.cc_paths;
SELECT test.refused($$INSERT INTO assignment_submissions (assignment_id, student_id) VALUES (test.id('cc-hw', 1), test.id('cc', 2))$$, 'a teacher cannot record work for a draft');
SELECT test.act_as('cc-kid');
SELECT test.ok((SELECT count(*) = 0 FROM assignments WHERE id = test.id('cc-hw', 1)), 'a student does not see a draft');
SELECT test.act_as('cc-mum');
SELECT test.ok((SELECT count(*) = 0 FROM assignments WHERE id = test.id('cc-hw', 1)), 'a parent does not see a draft');
SELECT test.ok((SELECT count(*) = 0 FROM assignment_attachments), 'a parent does not see the files of a draft');
SELECT test.act_as('cc-teach');
UPDATE assignments SET status = 'published' WHERE id = test.id('cc-hw', 1);
SELECT test.act_as('cc-kid');
SELECT test.ok((SELECT count(*) = 1 FROM assignments WHERE id = test.id('cc-hw', 1)), 'publishing shows it to the student');
SELECT test.act_as('cc-mum');
SELECT test.ok((SELECT count(*) = 1 FROM assignments WHERE id = test.id('cc-hw', 1)), 'publishing shows it to the parent');
SELECT test.ok((SELECT count(*) = 1 FROM assignment_attachments WHERE assignment_id = test.id('cc-hw', 1)), 'a parent sees the question files');
SELECT test.ok((SELECT can_download_assignment_file(question) FROM test.cc_paths), 'a parent can download the question files');

-- Handing in
SELECT test.act_as('cc-kid');
INSERT INTO assignment_submissions (id, assignment_id, student_id, submission_text) VALUES (test.id('cc-sub', 1), test.id('cc-hw', 1), test.id('cc', 1), 'Work');
INSERT INTO submission_attachments (submission_id, file_name, file_path) SELECT test.id('cc-sub', 1), 'work.jpg', work FROM test.cc_paths;
SELECT test.act_as('cc-peer');
INSERT INTO assignment_submissions (id, assignment_id, student_id, submission_text) VALUES (test.id('cc-sub', 2), test.id('cc-hw', 1), test.id('cc', 2), 'Mine');
SELECT test.refused($$INSERT INTO submission_attachments (submission_id, file_name, file_path) SELECT test.id('cc-sub', 2), 'x', work FROM test.cc_paths$$, 'a student cannot claim a classmate''s file');
SELECT test.act_as('cc-mum');
SELECT test.ok((SELECT count(*) = 1 FROM submission_attachments), 'a parent sees the files their child handed in');
SELECT test.ok((SELECT can_download_assignment_file(work) FROM test.cc_paths), 'a parent can download the files their child handed in');
SELECT test.act_as('cc-peermum');
SELECT test.ok((SELECT count(*) = 0 FROM submission_attachments), 'another parent does not see them');
SELECT test.ok((SELECT NOT can_download_assignment_file(work) FROM test.cc_paths), 'another parent cannot download them');

-- The corrected copy
SELECT test.act_as('cc-kid');
SELECT test.refused($$INSERT INTO submission_corrections (submission_id, file_name, file_path) SELECT test.id('cc-sub', 1), 'x', corrected FROM test.cc_paths$$, 'a student cannot add a corrected copy');
SELECT test.act_as('cc-other');
SELECT test.refused($$INSERT INTO submission_corrections (submission_id, file_name, file_path) SELECT test.id('cc-sub', 1), 'x', corrected FROM test.cc_paths$$, 'another teacher cannot add a corrected copy');
SELECT test.act_as('cc-teach');
SELECT test.refused($$INSERT INTO submission_corrections (submission_id, file_name, file_path) SELECT test.id('cc-sub', 2), 'x', corrected FROM test.cc_paths$$, 'a corrected copy cannot point at another student''s file');
SELECT test.refused($$INSERT INTO submission_corrections (submission_id, file_name, file_path) SELECT test.id('cc-sub', 1), 'x', replace(corrected, 'fixed', '../' || test.id('cc-sub', 2)) FROM test.cc_paths$$, 'a corrected copy cannot step out of its folder');
INSERT INTO submission_corrections (submission_id, file_name, file_path) SELECT test.id('cc-sub', 1), 'fixed.pdf', corrected FROM test.cc_paths;
SELECT test.ok((SELECT uploaded_by = auth.uid() AND student_id = test.id('cc', 1) FROM submission_corrections), 'the database records who corrected whose work');
SELECT test.refused($$UPDATE submission_corrections SET file_name = 'y'$$, 'a corrected copy is replaced, not edited');
SELECT test.act_as('cc-kid');
SELECT test.ok((SELECT count(*) = 0 FROM submission_corrections), 'a corrected copy waits for the marks');
SELECT test.ok((SELECT NOT can_download_assignment_file(corrected) FROM test.cc_paths), 'its file waits too');
SELECT test.act_as('cc-teach');
UPDATE assignment_submissions SET marks_obtained = 0, feedback = NULL, graded_by = auth.uid(), graded_at = now() WHERE id = test.id('cc-sub', 1);
SELECT test.act_as('cc-kid');
SELECT test.ok((SELECT count(*) = 1 FROM submission_corrections), 'the student sees the corrected copy once marked, even at 0');
SELECT test.ok((SELECT can_download_assignment_file(corrected) FROM test.cc_paths), 'the student can download it');
DELETE FROM submission_corrections;
SELECT test.ok((SELECT count(*) = 1 FROM submission_corrections), 'the student cannot remove it');
SELECT test.refused($$INSERT INTO submission_attachments (submission_id, file_name, file_path) VALUES (test.id('cc-sub', 1), 'late.jpg', test.id('cc-sub', 1) || '/late.jpg')$$, 'files cannot be added after marking');
SELECT test.refused($$DELETE FROM submission_attachments WHERE submission_id = test.id('cc-sub', 1)$$, 'files cannot be removed after marking');
SELECT test.act_as('cc-mum');
SELECT test.ok((SELECT count(*) = 1 FROM submission_corrections), 'the parent sees the corrected copy');
SELECT test.ok((SELECT can_download_assignment_file(corrected) FROM test.cc_paths), 'the parent can download it');
SELECT test.act_as('cc-peer');
SELECT test.ok((SELECT count(*) = 0 FROM submission_corrections), 'a classmate does not see it');
SELECT test.ok((SELECT NOT can_download_assignment_file(corrected) FROM test.cc_paths), 'a classmate cannot download it');
SELECT test.act_as('cc-peermum');
SELECT test.ok((SELECT count(*) = 0 FROM submission_corrections), 'another parent does not see it');
SELECT test.ok((SELECT NOT can_download_assignment_file(corrected) FROM test.cc_paths), 'another parent cannot download it');

-- Work handed in on paper
RESET ROLE;
DELETE FROM assignment_submissions WHERE id = test.id('cc-sub', 2);
SET ROLE authenticated;
SELECT test.act_as('cc-other');
SELECT test.refused($$INSERT INTO assignment_submissions (assignment_id, student_id) VALUES (test.id('cc-hw', 1), test.id('cc', 2))$$, 'another teacher cannot record work');
SELECT test.act_as('cc-teach');
SELECT test.refused($$INSERT INTO assignment_submissions (assignment_id, student_id) VALUES (test.id('cc-hw', 1), test.id('cc', 3))$$, 'work cannot be recorded for a student outside the class');
INSERT INTO assignment_submissions (id, assignment_id, student_id) VALUES (test.id('cc-sub', 2), test.id('cc-hw', 1), test.id('cc', 2));
UPDATE assignment_submissions SET marks_obtained = 7, graded_by = auth.uid(), graded_at = now() WHERE id = test.id('cc-sub', 2);
RESET ROLE;
SELECT test.ok((SELECT count(*) = 1 FROM notifications WHERE user_id = test.id('user-cc-peermum', 0) AND title LIKE 'Homework marked%'), 'the family is told once when paper work is marked');
SELECT test.ok((SELECT count(*) = 1 FROM audit_logs WHERE entity_type = 'submission_corrections' AND action = 'added' AND subject = 'Kid'), 'the activity log names the student whose copy was added');
SET ROLE authenticated;
SELECT test.act_as('cc-teach');
DELETE FROM submission_corrections;
SELECT test.ok((SELECT count(*) = 0 FROM submission_corrections), 'the teacher can take a corrected copy back');
RESET ROLE;
DELETE FROM assignments WHERE id = test.id('cc-hw', 1);
SELECT test.ok((SELECT count(*) = 0 FROM assignment_submissions WHERE id IN (test.id('cc-sub', 1), test.id('cc-sub', 2))), 'homework with marked files can still be deleted');
