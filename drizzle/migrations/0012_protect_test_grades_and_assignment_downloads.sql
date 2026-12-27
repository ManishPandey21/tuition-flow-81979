CREATE OR REPLACE FUNCTION public.protect_student_answer_grade() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE sub public.test_submissions%ROWTYPE; kind public.question_type; correct text; maximum integer;
BEGIN
 IF auth.role() = 'service_role' OR public.has_role(auth.uid(),'admin') OR public.has_role(auth.uid(),'teacher') THEN RETURN NEW; END IF;
 SELECT * INTO sub FROM public.test_submissions WHERE id=NEW.submission_id FOR UPDATE;
 IF NOT FOUND OR sub.status <> 'in_progress' OR NOT EXISTS(SELECT 1 FROM public.students WHERE id=sub.student_id AND user_id=auth.uid()) THEN RAISE EXCEPTION 'Answers can only be saved on your in-progress test'; END IF;
 IF TG_OP='UPDATE' AND (NEW.id IS DISTINCT FROM OLD.id OR NEW.submission_id IS DISTINCT FROM OLD.submission_id OR NEW.question_id IS DISTINCT FROM OLD.question_id) THEN RAISE EXCEPTION 'Answer identity cannot be changed'; END IF;
 SELECT q.question_type,q.correct_answer,tq.marks INTO kind,correct,maximum FROM public.test_questions tq JOIN public.questions q ON q.id=tq.question_id WHERE tq.test_id=sub.test_id AND tq.question_id=NEW.question_id;
 IF NOT FOUND THEN RAISE EXCEPTION 'Question is not part of this test'; END IF;
 NEW.marks_assigned := NULL;
 IF kind IN ('mcq','true_false') THEN NEW.is_correct := coalesce(NEW.selected_option=correct,false); NEW.marks_obtained := CASE WHEN NEW.is_correct THEN maximum ELSE 0 END;
 ELSE NEW.is_correct:=NULL; NEW.marks_obtained:=0; END IF;
 RETURN NEW;
END; $$;
CREATE TRIGGER protect_student_answer_grade BEFORE INSERT OR UPDATE ON public.student_answers FOR EACH ROW EXECUTE FUNCTION public.protect_student_answer_grade();
CREATE OR REPLACE FUNCTION public.protect_student_test_result() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE maximum integer; earned numeric;
BEGIN
 IF auth.role()='service_role' OR public.has_role(auth.uid(),'admin') OR public.has_role(auth.uid(),'teacher') THEN RETURN NEW; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.students WHERE id=NEW.student_id AND user_id=auth.uid()) THEN RAISE EXCEPTION 'Student access required'; END IF;
 IF TG_OP='INSERT' THEN
  IF NEW.status <> 'in_progress' THEN RAISE EXCEPTION 'Tests must start in progress'; END IF;
  SELECT total_marks INTO maximum FROM public.tests WHERE id=NEW.test_id;
  NEW.total_marks:=maximum; NEW.obtained_marks:=NULL; NEW.percentage:=NULL; NEW.grade:=NULL; NEW.remarks:=NULL; NEW.submitted_at:=NULL; NEW.started_at:=now();
 ELSE
  IF OLD.status <> 'in_progress' THEN RAISE EXCEPTION 'Submitted results cannot be changed by students'; END IF;
  IF NEW.id IS DISTINCT FROM OLD.id OR NEW.test_id IS DISTINCT FROM OLD.test_id OR NEW.student_id IS DISTINCT FROM OLD.student_id THEN RAISE EXCEPTION 'Test identity cannot be changed'; END IF;
  IF NEW.status NOT IN ('in_progress','submitted') THEN RAISE EXCEPTION 'Only trusted grading can finish grading'; END IF;
  NEW.started_at:=OLD.started_at; NEW.total_marks:=OLD.total_marks; NEW.grade:=OLD.grade; NEW.remarks:=OLD.remarks; NEW.obtained_marks:=OLD.obtained_marks; NEW.percentage:=OLD.percentage; NEW.submitted_at:=OLD.submitted_at;
  IF NEW.status='submitted' THEN
   SELECT coalesce(sum(CASE WHEN q.question_type IN ('mcq','true_false') AND sa.selected_option=q.correct_answer THEN tq.marks ELSE 0 END),0) INTO earned FROM public.test_questions tq JOIN public.questions q ON q.id=tq.question_id LEFT JOIN public.student_answers sa ON sa.submission_id=OLD.id AND sa.question_id=tq.question_id WHERE tq.test_id=OLD.test_id;
   NEW.obtained_marks:=earned; NEW.percentage:=CASE WHEN NEW.total_marks>0 THEN earned/NEW.total_marks*100 ELSE 0 END; NEW.submitted_at:=now();
  END IF;
 END IF;
 RETURN NEW;
END; $$;
CREATE TRIGGER protect_student_test_result BEFORE INSERT OR UPDATE ON public.test_submissions FOR EACH ROW EXECUTE FUNCTION public.protect_student_test_result();
CREATE OR REPLACE FUNCTION public.can_download_assignment_file(p_path text) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
SELECT auth.uid() IS NOT NULL AND (
 public.has_role(auth.uid(),'admin') OR public.has_role(auth.uid(),'teacher') OR
 EXISTS(SELECT 1 FROM public.submission_attachments sa JOIN public.assignment_submissions sub ON sub.id=sa.submission_id JOIN public.students s ON s.id=sub.student_id WHERE sa.file_path=p_path AND s.user_id=auth.uid()) OR
 EXISTS(SELECT 1 FROM public.assignment_attachments aa JOIN public.assignments a ON a.id=aa.assignment_id JOIN public.students s ON (s.user_id=auth.uid() OR public.parent_has_access_to_student(auth.uid(),s.id)) WHERE aa.file_path=p_path AND a.status='published' AND coalesce(a.publish_at,a.assigned_date)<=now() AND (a.class_id IS NULL OR EXISTS(SELECT 1 FROM public.student_classes sc WHERE sc.student_id=s.id AND sc.class_id=a.class_id)) AND (a.assign_to='all' OR public.student_is_assigned_to_assignment(s.id,a.id)))
); $$;
REVOKE ALL ON FUNCTION public.can_download_assignment_file(text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.can_download_assignment_file(text) TO authenticated,service_role;
DROP POLICY "Authorized users can view assignment files" ON storage.objects;
CREATE POLICY "Authorized users can view assignment files" ON storage.objects AS PERMISSIVE FOR SELECT TO authenticated USING (bucket_id='assignment-files' AND public.can_download_assignment_file(name));