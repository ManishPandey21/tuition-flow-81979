-- Rollback-only regression checks: no existing grades, files or users are changed.
BEGIN;
DO $$
DECLARE sid uuid; uid uuid; sid2 uuid; teacher_uid uuid;
 tid uuid:=gen_random_uuid(); qid uuid:=gen_random_uuid(); subid uuid:=gen_random_uuid(); aid uuid:=gen_random_uuid();
 result numeric; correct boolean;
BEGIN
 SELECT s.id,s.user_id INTO sid,uid FROM public.students s WHERE s.user_id IS NOT NULL AND public.has_role(s.user_id,'student') AND NOT public.has_role(s.user_id,'admin') AND NOT public.has_role(s.user_id,'teacher') LIMIT 1;
 SELECT id INTO sid2 FROM public.students WHERE id<>sid LIMIT 1;
 SELECT user_id INTO teacher_uid FROM public.user_roles WHERE role='teacher' LIMIT 1;
 IF uid IS NULL OR sid2 IS NULL THEN RAISE EXCEPTION 'No student test identity'; END IF;
 PERFORM set_config('request.jwt.claims',json_build_object('role','service_role')::text,true);
 INSERT INTO public.tests(id,title,subject,duration_minutes,total_marks,passing_marks,status) VALUES(tid,'Temporary security regression','Mathematics',30,10,4,'active');
 INSERT INTO public.questions(id,question_text,question_type,subject,marks,correct_answer) VALUES(qid,'Temporary grading question','mcq','Mathematics',10,'A');
 INSERT INTO public.test_questions(test_id,question_id,question_order,marks) VALUES(tid,qid,1,10);
 INSERT INTO public.assignments(id,title,subject,due_date,status,assign_to,publish_at) VALUES(aid,'Temporary access regression','Mathematics',now()+interval '1 day','published','selected',now()-interval '1 day');
 INSERT INTO public.assignment_attachments(assignment_id,file_name,file_path) VALUES(aid,'access.txt','security-regression/'||aid);
 INSERT INTO public.assignment_students(assignment_id,student_id) VALUES(aid,sid2);
 PERFORM set_config('request.jwt.claims',json_build_object('sub',uid,'role','authenticated')::text,true);
 INSERT INTO public.test_submissions(id,test_id,student_id,total_marks,obtained_marks,percentage) VALUES(subid,tid,sid,999,999,999);
 SELECT total_marks INTO result FROM public.test_submissions WHERE id=subid; IF result<>10 THEN RAISE EXCEPTION 'Test total trusted input'; END IF;
 INSERT INTO public.student_answers(submission_id,question_id,selected_option,marks_obtained,marks_assigned,is_correct) VALUES(subid,qid,'B',999,999,true);
 SELECT marks_obtained,is_correct INTO result,correct FROM public.student_answers WHERE submission_id=subid; IF result<>0 OR correct THEN RAISE EXCEPTION 'Wrong answer trusted forged score'; END IF;
 UPDATE public.student_answers SET selected_option='A',marks_obtained=999,marks_assigned=999 WHERE submission_id=subid;
 SELECT marks_obtained INTO result FROM public.student_answers WHERE submission_id=subid; IF result<>10 THEN RAISE EXCEPTION 'Correct answer not automatically graded'; END IF;
 UPDATE public.test_submissions SET status='submitted',obtained_marks=999,percentage=999 WHERE id=subid;
 SELECT obtained_marks INTO result FROM public.test_submissions WHERE id=subid; IF result<>10 THEN RAISE EXCEPTION 'Submission trusted forged total'; END IF;
 BEGIN UPDATE public.test_submissions SET obtained_marks=999 WHERE id=subid; RAISE EXCEPTION 'Closed result allowed update'; EXCEPTION WHEN raise_exception THEN IF SQLERRM='Closed result allowed update' THEN RAISE; END IF; END;
 BEGIN UPDATE public.student_answers SET selected_option='B' WHERE submission_id=subid; RAISE EXCEPTION 'Closed answer allowed update'; EXCEPTION WHEN raise_exception THEN IF SQLERRM='Closed answer allowed update' THEN RAISE; END IF; END;
 IF public.can_download_assignment_file('security-regression/'||aid) THEN RAISE EXCEPTION 'Unrelated assignment file allowed'; END IF;
 INSERT INTO public.assignment_students(assignment_id,student_id) VALUES(aid,sid);
 IF NOT public.can_download_assignment_file('security-regression/'||aid) THEN RAISE EXCEPTION 'Recipient assignment file denied'; END IF;
 UPDATE public.assignments SET publish_at=now()+interval '1 day' WHERE id=aid;
 IF public.can_download_assignment_file('security-regression/'||aid) THEN RAISE EXCEPTION 'Future assignment file allowed'; END IF;
 IF teacher_uid IS NOT NULL THEN
  PERFORM set_config('request.jwt.claims',json_build_object('sub',teacher_uid,'role','authenticated')::text,true);
  UPDATE public.student_answers SET marks_assigned=7 WHERE submission_id=subid;
  UPDATE public.test_submissions SET obtained_marks=7,status='graded' WHERE id=subid;
  SELECT obtained_marks INTO result FROM public.test_submissions WHERE id=subid; IF result<>7 THEN RAISE EXCEPTION 'Teacher grading denied'; END IF;
  IF NOT public.can_download_assignment_file('security-regression/'||aid) THEN RAISE EXCEPTION 'Teacher access denied'; END IF;
 END IF;
 PERFORM set_config('request.jwt.claims','{}',true);
 IF public.can_download_assignment_file('security-regression/'||aid) THEN RAISE EXCEPTION 'Anonymous assignment access allowed'; END IF;
 RAISE NOTICE 'PASS: forged marks/totals, automatic grading, closed test protection, recipient/release file rules and teacher grading';
END $$;
ROLLBACK;
