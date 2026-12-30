-- Isolated fixtures created by access_rules.sql; never run this on the live database.
RESET ROLE;
SELECT set_config('request.jwt.claim.sub', '', false);
GRANT ALL ON storage.objects TO authenticated;
INSERT INTO curriculum_subjects(id,board,grade,subject_name,is_active) VALUES
 (test.id('curriculum',1),'CBSE','9','Active',true), (test.id('curriculum',2),'CBSE','9','Inactive',false);
INSERT INTO curriculum_topics(id,subject_id,topic_name,is_active) VALUES
 (test.id('topic',1),test.id('curriculum',1),'Active',true),
 (test.id('topic',2),test.id('curriculum',1),'Hidden',false),
 (test.id('topic',3),test.id('curriculum',2),'Hidden parent',true);
INSERT INTO conversations(id,subject,created_by) VALUES
 (test.id('conversation',1),'Own',test.id('user-student',0)),
 (test.id('conversation',2),'Private',test.id('user-other',0));
INSERT INTO conversation_participants(id,conversation_id,user_id) VALUES
 (test.id('participant',1),test.id('conversation',1),test.id('user-student',0));
INSERT INTO assignment_students(assignment_id,student_id) VALUES
 (test.id('assignment',1),test.id('student',1)), (test.id('assignment',3),test.id('student',1));
INSERT INTO assignment_attachments(assignment_id,file_name,file_path) VALUES
 (test.id('assignment',1),'own.txt',test.id('assignment',1)::text||'/own.txt'),
 (test.id('assignment',3),'draft.txt',test.id('assignment',3)::text||'/draft.txt');
INSERT INTO assignments(id,title,subject,due_date,class_id,created_by,status) VALUES
 (test.id('assignment',4),'Other teacher','Maths',now()+interval '1 day',test.id('class',2),test.id('user-admin',0),'draft');
INSERT INTO storage.objects(bucket_id,name) VALUES
 ('assignment-files',test.id('assignment',1)::text||'/own.txt'),
 ('assignment-files',test.id('assignment',4)::text||'/other.txt');

-- A deactivated student must not retain a previously assigned file download.
INSERT INTO assignments(id,title,subject,due_date,class_id,created_by,status,assign_to) VALUES
 (test.id('assignment',5),'Inactive access','Maths',now()+interval '1 day',NULL,test.id('user-admin',0),'published','selected');
INSERT INTO assignment_students(assignment_id,student_id) VALUES (test.id('assignment',5),test.id('student',2));
INSERT INTO assignment_attachments(assignment_id,file_name,file_path) VALUES
 (test.id('assignment',5),'inactive.txt',test.id('assignment',5)::text||'/inactive.txt');
UPDATE students SET enrollment_status='inactive' WHERE id=test.id('student',2);
SET ROLE authenticated;
SELECT test.act_as('other');
SELECT test.ok(NOT public.can_download_assignment_file(test.id('assignment',5)::text||'/inactive.txt'),'inactive students cannot open assigned files');
RESET ROLE;
INSERT INTO messages(id,conversation_id,sender_id,content,created_at) VALUES
 (test.id('message',1),test.id('conversation',1),test.id('user-student',0),'Old',now()-interval '1 hour'),
 (test.id('message',2),test.id('conversation',1),test.id('user-student',0),'Recent',now());
INSERT INTO message_attachments(message_id,file_name,file_path) VALUES
 (test.id('message',1),'old.txt','old.txt'), (test.id('message',2),'recent.txt','recent.txt');
INSERT INTO storage.objects(bucket_id,name) VALUES ('message-files','old.txt'),('message-files','recent.txt');
INSERT INTO report_configurations(id,name,report_type,category,created_by,is_public) VALUES
 (test.id('report',1),'Private','academic','student',test.id('user-teacher',0),false);
INSERT INTO scheduled_reports(id,name,schedule_type,recipients,format,created_by,is_active) VALUES
 (test.id('schedule',1),'Private','monthly','[]','excel',test.id('user-teacher',0),false);

SET ROLE authenticated;
SELECT test.act_as('student');
SELECT test.ok((SELECT count(*)=1 FROM curriculum_topics WHERE id IN (test.id('topic',1),test.id('topic',2),test.id('topic',3))), 'students only read active topics under active subjects');
SELECT test.refused($$UPDATE conversation_participants SET conversation_id=test.id('conversation',2) WHERE id=test.id('participant',1)$$,'cannot join another conversation by updating membership');
UPDATE conversation_participants SET last_read_at=now() WHERE id=test.id('participant',1);
SELECT test.ok((SELECT last_read_at IS NOT NULL FROM conversation_participants WHERE id=test.id('participant',1)),'read receipts still update');
SELECT test.ok((SELECT count(*)=1 FROM assignment_students WHERE student_id=test.id('student',1)),'draft assignment recipient links remain hidden');
DELETE FROM storage.objects WHERE bucket_id='message-files' AND name='old.txt';
DELETE FROM storage.objects WHERE bucket_id='message-files' AND name='recent.txt';
RESET ROLE;
SELECT test.ok((SELECT count(*)=1 FROM storage.objects WHERE bucket_id='message-files' AND name='old.txt'),'locked message file cannot be deleted');
SELECT test.ok((SELECT count(*)=0 FROM storage.objects WHERE bucket_id='message-files' AND name='recent.txt'),'recent own message file can be deleted');
SET ROLE anon;
SELECT test.refused($$SELECT public.generate_student_id()$$,'public callers cannot learn student numbers');
SELECT test.refused($$SELECT * FROM public.check_class_time_overlap(test.id('teacher',1),'09:00','10:00',ARRAY['Monday'])$$,'public callers cannot read teacher schedules');
SET ROLE authenticated;
SELECT test.act_as('student');
SELECT test.refused($$SELECT * FROM public.check_class_time_overlap(test.id('teacher',1),'09:00','10:00',ARRAY['Monday'])$$,'students cannot read teacher schedules');
SELECT test.act_as('teacher');
SELECT * FROM public.check_class_time_overlap(test.id('teacher',1),'09:00','10:00',ARRAY['Monday']);
SELECT test.refused($$INSERT INTO assignments(title,subject,due_date,class_id,created_by) VALUES ('Wrong class','Maths',now(),test.id('class',2),auth.uid())$$,'teacher cannot assign another class');
SELECT test.refused($$INSERT INTO attendance_records(student_id,class_id,attendance_date,status) VALUES(test.id('student',2),test.id('class',2),current_date,'present')$$,'teacher cannot mark another class attendance');
SELECT test.refused($$INSERT INTO attendance_records(student_id,class_id,attendance_date,status) VALUES(test.id('student',2),test.id('class',1),current_date,'present')$$,'teacher cannot mark a student outside the selected class');
INSERT INTO attendance_records(student_id,class_id,attendance_date,status) VALUES(test.id('student',1),test.id('class',1),current_date,'present');
SELECT test.ok((SELECT count(*)=1 FROM attendance_records),'own class attendance remains editable');
SELECT test.refused($$INSERT INTO offline_test_scores(test_id,student_id,obtained_marks,total_marks,percentage) VALUES(test.id('test',1),test.id('student',2),8,8,100)$$,'offline score must belong to a class student');
INSERT INTO offline_test_scores(test_id,student_id,obtained_marks,total_marks,percentage) VALUES(test.id('test',1),test.id('student',1),8,8,100);
SELECT test.ok((SELECT count(*)=1 FROM offline_test_scores),'own class offline score is permitted');
SELECT test.refused($$UPDATE assignment_submissions SET student_id=test.id('student',2) WHERE assignment_id=test.id('assignment',1)$$,'teacher cannot reassign a submission');
UPDATE assignment_submissions SET feedback='Still editable' WHERE assignment_id=test.id('assignment',1);
SELECT test.ok((SELECT feedback='Still editable' FROM assignment_submissions WHERE assignment_id=test.id('assignment',1)),'teacher grading remains editable');
SELECT test.refused($$INSERT INTO assignment_attachments(assignment_id,file_name,file_path) VALUES(test.id('assignment',1),'stolen.txt',test.id('assignment',4)::text||'/other.txt')$$,'cannot alias another assignment file');
DELETE FROM storage.objects WHERE bucket_id='assignment-files' AND name=test.id('assignment',4)::text||'/other.txt';
DELETE FROM storage.objects WHERE bucket_id='assignment-files' AND name=test.id('assignment',1)::text||'/own.txt';
INSERT INTO announcements(title,content,audience,created_by,created_at) VALUES('Date protection','x','teachers',auth.uid(),now()-interval '1 year');
SELECT test.ok((SELECT created_at>now()-interval '1 minute' FROM announcements WHERE title='Date protection'),'posting date comes from server');
UPDATE announcements SET created_at=now()-interval '1 year' WHERE title='Date protection';
SELECT test.ok((SELECT created_at>now()-interval '1 minute' FROM announcements WHERE title='Date protection'),'announcement edits preserve posting date');
RESET ROLE;
SELECT test.ok((SELECT count(*)=1 FROM storage.objects WHERE name=test.id('assignment',4)::text||'/other.txt'),'another teachers file survives deletion attempt');
SELECT test.ok((SELECT count(*)=0 FROM storage.objects WHERE name=test.id('assignment',1)::text||'/own.txt'),'own assignment file deletion is permitted');
UPDATE classes SET teacher_id=NULL WHERE id=test.id('class',1);
SET ROLE authenticated;
SELECT test.act_as('teacher');
SELECT test.ok((SELECT count(*)=0 FROM announcements WHERE title='Class'),'removed class teacher loses creator-only class announcements');
RESET ROLE;
DELETE FROM user_roles WHERE user_id=test.id('user-teacher',0) AND role='teacher';
SET ROLE authenticated;
SELECT test.act_as('teacher');
SELECT test.ok((SELECT count(*)=0 FROM announcements WHERE title='Date protection'),'former staff loses private creator announcements');
SELECT test.ok((SELECT count(*)=0 FROM report_configurations WHERE id=test.id('report',1)),'former teacher loses private report setups');
SELECT test.ok((SELECT count(*)=0 FROM scheduled_reports WHERE id=test.id('schedule',1)),'former teacher loses report schedules');
RESET ROLE;
SELECT set_config('request.jwt.claim.sub','',false);
INSERT INTO fee_structures(id,name,academic_year) VALUES(test.id('fee-structure',1),'Test','2026');
INSERT INTO student_fees(id,student_id,fee_structure_id,total_amount,final_amount,academic_year) VALUES(test.id('fee',1),test.id('student',1),test.id('fee-structure',1),6000,6000,'2026');
INSERT INTO fee_payments(student_id,student_fee_id,amount) VALUES(test.id('student',1),test.id('fee',1),1000);
SELECT test.ok(public.recurring_fee_balance(test.id('fee',1),test.id('student',1))=5000,'recurring balance uses all saved payments');
SELECT test.ok(public.recurring_fee_balance(test.id('fee',1),test.id('student',2)) IS NULL,'recurring charge cannot belong to another student');
SET ROLE authenticated;
SELECT test.act_as('student');
SELECT test.refused($$SELECT public.recurring_fee_balance(test.id('fee',1),test.id('student',1))$$,'private recurring balance helper is service-only');
RESET ROLE;