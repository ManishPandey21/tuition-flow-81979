-- 1. Parent links decide who can see a child's records, so only administrators and server functions create them.
DROP POLICY IF EXISTS "Parents can insert their own records" ON public.parents;

-- 2. Announcements: the old catch-all policy let any signed-in account publish to everyone.
CREATE OR REPLACE FUNCTION public.can_publish_announcement(p_audience public.announcement_audience, p_class_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
 SELECT public.has_role(auth.uid(), 'admin') OR (
  public.has_role(auth.uid(), 'teacher') AND (
   p_audience IN ('all', 'teachers')
   OR EXISTS (
    SELECT 1 FROM public.classes c JOIN public.teachers t ON t.id = c.teacher_id
    WHERE t.user_id = auth.uid() AND (p_class_id IS NULL OR c.id = p_class_id)
   )
  )
 );
$$;
REVOKE ALL ON FUNCTION public.can_publish_announcement(public.announcement_audience, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_publish_announcement(public.announcement_audience, uuid) TO authenticated, service_role;
DROP POLICY IF EXISTS "Teachers and admins can manage their announcements" ON public.announcements;
DROP POLICY IF EXISTS "Teachers can create announcements for their classes" ON public.announcements;
CREATE POLICY "Staff can create announcements" ON public.announcements FOR INSERT TO authenticated
WITH CHECK (created_by = auth.uid() AND public.can_publish_announcement(audience, class_id));
CREATE POLICY "Creators can view their announcements" ON public.announcements FOR SELECT TO authenticated
USING (created_by = auth.uid());
CREATE POLICY "Staff can update their announcements" ON public.announcements FOR UPDATE TO authenticated
USING (created_by = auth.uid() AND (public.has_role(auth.uid(), 'admin') OR public.has_role(auth.uid(), 'teacher')))
WITH CHECK (created_by = auth.uid() AND public.can_publish_announcement(audience, class_id));
CREATE POLICY "Staff can delete their announcements" ON public.announcements FOR DELETE TO authenticated
USING (created_by = auth.uid() AND (public.has_role(auth.uid(), 'admin') OR public.has_role(auth.uid(), 'teacher')));

-- 3. Homework: students supply the work; the server decides status and dates, and only staff grade.
CREATE OR REPLACE FUNCTION public.protect_assignment_submission() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE deadline timestamptz;
BEGIN
 IF auth.uid() IS NULL OR public.has_role(auth.uid(), 'admin') OR public.has_role(auth.uid(), 'teacher') THEN RETURN NEW; END IF;
 IF TG_OP = 'UPDATE' THEN
  IF NEW.id IS DISTINCT FROM OLD.id OR NEW.assignment_id IS DISTINCT FROM OLD.assignment_id OR NEW.student_id IS DISTINCT FROM OLD.student_id THEN
   RAISE EXCEPTION 'Submission identity cannot be changed' USING ERRCODE = '42501';
  END IF;
  IF OLD.marks_obtained IS NOT NULL OR OLD.graded_at IS NOT NULL THEN
   RAISE EXCEPTION 'Graded submissions cannot be changed' USING ERRCODE = '42501';
  END IF;
 END IF;
 SELECT a.due_date INTO deadline FROM public.assignments a
 JOIN public.student_classes sc ON sc.class_id = a.class_id AND sc.student_id = NEW.student_id
 JOIN public.students s ON s.id = sc.student_id AND s.user_id = auth.uid()
 WHERE a.id = NEW.assignment_id AND a.status = 'published' AND (a.publish_at IS NULL OR a.publish_at <= now())
  AND (a.assign_to = 'all' OR public.student_is_assigned_to_assignment(s.id, a.id));
 IF NOT FOUND THEN RAISE EXCEPTION 'This assignment is not available to you' USING ERRCODE = '42501'; END IF;
 NEW.marks_obtained := NULL; NEW.feedback := NULL; NEW.graded_by := NULL; NEW.graded_at := NULL;
 NEW.submission_date := now();
 NEW.status := CASE WHEN now() > deadline THEN 'late' ELSE 'submitted' END;
 RETURN NEW;
END; $$;
DROP TRIGGER IF EXISTS protect_assignment_submission ON public.assignment_submissions;
CREATE TRIGGER protect_assignment_submission BEFORE INSERT OR UPDATE ON public.assignment_submissions
FOR EACH ROW EXECUTE FUNCTION public.protect_assignment_submission();

-- 4. Students may edit contact details only. An allow-list keeps future columns protected by default.
CREATE OR REPLACE FUNCTION public.restrict_student_self_update() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE editable text[] := ARRAY['full_name', 'phone', 'address', 'photo_url', 'updated_at'];
BEGIN
 IF auth.uid() IS NULL OR public.has_role(auth.uid(), 'admin') THEN RETURN NEW; END IF;
 IF (to_jsonb(NEW) - editable) IS DISTINCT FROM (to_jsonb(OLD) - editable) THEN
  RAISE EXCEPTION 'Only an administrator can change enrolment details' USING ERRCODE = '42501';
 END IF;
 RETURN NEW;
END; $$;
-- BEFORE triggers run in name order: this must see the caller's values before other triggers fill in defaults.
DROP TRIGGER IF EXISTS a_restrict_student_self_update ON public.students;
CREATE TRIGGER a_restrict_student_self_update BEFORE UPDATE ON public.students
FOR EACH ROW EXECUTE FUNCTION public.restrict_student_self_update();

-- 5. Online tests: enforce availability and time, and keep correctness hidden until the attempt ends.
CREATE OR REPLACE FUNCTION public.protect_student_answer_grade() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE sub public.test_submissions%ROWTYPE; closes timestamptz;
BEGIN
 -- Depth above 1 means grade_finished_test_answers is writing the marks; clients always arrive at depth 1.
 IF pg_trigger_depth() > 1 OR auth.uid() IS NULL OR public.has_role(auth.uid(), 'admin') OR public.has_role(auth.uid(), 'teacher') THEN RETURN NEW; END IF;
 SELECT * INTO sub FROM public.test_submissions WHERE id = NEW.submission_id FOR UPDATE;
 IF NOT FOUND OR sub.status <> 'in_progress' OR NOT EXISTS (SELECT 1 FROM public.students WHERE id = sub.student_id AND user_id = auth.uid()) THEN
  RAISE EXCEPTION 'Answers can only be saved on your in-progress test';
 END IF;
 IF TG_OP = 'UPDATE' AND (NEW.id IS DISTINCT FROM OLD.id OR NEW.submission_id IS DISTINCT FROM OLD.submission_id OR NEW.question_id IS DISTINCT FROM OLD.question_id) THEN
  RAISE EXCEPTION 'Answer identity cannot be changed';
 END IF;
 IF NOT EXISTS (SELECT 1 FROM public.test_questions WHERE test_id = sub.test_id AND question_id = NEW.question_id) THEN
  RAISE EXCEPTION 'Question is not part of this test';
 END IF;
 -- LEAST ignores a null end time. Two minutes cover slow connections and the browser's automatic submission.
 SELECT least(sub.started_at + make_interval(mins => duration_minutes), ends_at) + interval '2 minutes' INTO closes FROM public.tests WHERE id = sub.test_id;
 IF now() > closes THEN RAISE EXCEPTION 'Time is up for this test' USING ERRCODE = 'LT001'; END IF;
 NEW.marks_assigned := NULL; NEW.is_correct := NULL; NEW.marks_obtained := NULL;
 RETURN NEW;
END; $$;

CREATE OR REPLACE FUNCTION public.protect_student_test_result() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE maximum integer; earned numeric;
BEGIN
 IF auth.uid() IS NULL OR public.has_role(auth.uid(), 'admin') OR public.has_role(auth.uid(), 'teacher') THEN RETURN NEW; END IF;
 IF NOT EXISTS (SELECT 1 FROM public.students WHERE id = NEW.student_id AND user_id = auth.uid()) THEN RAISE EXCEPTION 'Student access required'; END IF;
 IF TG_OP = 'INSERT' THEN
  IF NEW.status <> 'in_progress' THEN RAISE EXCEPTION 'Tests must start in progress'; END IF;
  SELECT t.total_marks INTO maximum FROM public.tests t
  JOIN public.student_classes sc ON sc.class_id = t.class_id AND sc.student_id = NEW.student_id
  WHERE t.id = NEW.test_id AND t.status = 'active'
   AND (t.starts_at IS NULL OR t.starts_at <= now()) AND (t.ends_at IS NULL OR t.ends_at > now());
  IF NOT FOUND THEN RAISE EXCEPTION 'This test is not open for you' USING ERRCODE = '42501'; END IF;
  NEW.total_marks := maximum; NEW.obtained_marks := NULL; NEW.percentage := NULL; NEW.grade := NULL; NEW.remarks := NULL; NEW.submitted_at := NULL; NEW.started_at := now();
 ELSE
  IF OLD.status <> 'in_progress' THEN RAISE EXCEPTION 'Submitted results cannot be changed by students'; END IF;
  IF NEW.id IS DISTINCT FROM OLD.id OR NEW.test_id IS DISTINCT FROM OLD.test_id OR NEW.student_id IS DISTINCT FROM OLD.student_id THEN RAISE EXCEPTION 'Test identity cannot be changed'; END IF;
  IF NEW.status NOT IN ('in_progress', 'submitted') THEN RAISE EXCEPTION 'Only trusted grading can finish grading'; END IF;
  NEW.started_at := OLD.started_at; NEW.total_marks := OLD.total_marks; NEW.grade := OLD.grade; NEW.remarks := OLD.remarks; NEW.obtained_marks := OLD.obtained_marks; NEW.percentage := OLD.percentage; NEW.submitted_at := OLD.submitted_at;
  IF NEW.status = 'submitted' THEN
   SELECT coalesce(sum(CASE WHEN q.question_type IN ('mcq', 'true_false') AND sa.selected_option = q.correct_answer THEN tq.marks ELSE 0 END), 0) INTO earned
   FROM public.test_questions tq JOIN public.questions q ON q.id = tq.question_id
   LEFT JOIN public.student_answers sa ON sa.submission_id = OLD.id AND sa.question_id = tq.question_id
   WHERE tq.test_id = OLD.test_id;
   NEW.obtained_marks := earned; NEW.percentage := CASE WHEN NEW.total_marks > 0 THEN earned / NEW.total_marks * 100 ELSE 0 END; NEW.submitted_at := now();
  END IF;
 END IF;
 RETURN NEW;
END; $$;

CREATE OR REPLACE FUNCTION public.grade_finished_test_answers() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
 UPDATE public.student_answers sa SET
  is_correct = CASE WHEN q.question_type IN ('mcq', 'true_false') THEN coalesce(sa.selected_option = q.correct_answer, false) END,
  marks_obtained = CASE WHEN q.question_type IN ('mcq', 'true_false') AND sa.selected_option = q.correct_answer THEN tq.marks ELSE 0 END
 FROM public.test_questions tq JOIN public.questions q ON q.id = tq.question_id
 WHERE sa.submission_id = NEW.id AND tq.test_id = NEW.test_id AND tq.question_id = sa.question_id;
 RETURN NULL;
END; $$;
REVOKE ALL ON FUNCTION public.grade_finished_test_answers() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS grade_finished_test_answers ON public.test_submissions;
CREATE TRIGGER grade_finished_test_answers AFTER UPDATE OF status ON public.test_submissions
FOR EACH ROW WHEN (OLD.status = 'in_progress' AND NEW.status <> 'in_progress')
EXECUTE FUNCTION public.grade_finished_test_answers();
-- Hide correctness already stored on unfinished attempts; it is recalculated when they are submitted.
UPDATE public.student_answers sa SET is_correct = NULL, marks_obtained = NULL
FROM public.test_submissions ts WHERE ts.id = sa.submission_id AND ts.status = 'in_progress' AND sa.marks_assigned IS NULL;

-- 6. Registration: verification codes are created here, never by the applicant's browser.
CREATE OR REPLACE FUNCTION public.protect_registration_verification() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
 IF TG_OP = 'INSERT' THEN
  IF auth.role() IS DISTINCT FROM 'service_role' AND NOT public.has_role(auth.uid(), 'admin') THEN
   NEW.student_verification_token := gen_random_uuid()::text;
   NEW.parent_verification_token := gen_random_uuid()::text;
   NEW.verification_sent_at := NULL;
  END IF;
 ELSE
  -- A confirmation belongs to one address. A corrected address must be confirmed again.
  IF lower(btrim(NEW.email)) IS DISTINCT FROM lower(btrim(OLD.email)) THEN
   NEW.student_email_verified := false; NEW.student_verification_token := gen_random_uuid()::text;
  END IF;
  IF lower(btrim(NEW.parent_email)) IS DISTINCT FROM lower(btrim(OLD.parent_email)) THEN
   NEW.parent_email_verified := false; NEW.parent_verification_token := gen_random_uuid()::text;
  END IF;
 END IF;
 RETURN NEW;
END; $$;
DROP TRIGGER IF EXISTS protect_registration_verification ON public.student_registrations;
CREATE TRIGGER protect_registration_verification BEFORE INSERT OR UPDATE ON public.student_registrations
FOR EACH ROW EXECUTE FUNCTION public.protect_registration_verification();
