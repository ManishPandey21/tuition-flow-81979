-- Parents get read-only access to their own children's records, staff access narrows to the classes they
-- teach, and messaging and online tests get the access they need to work.

-- 1. What parents may read. Every rule goes through the existing parent link; none of them can write.
CREATE POLICY "Parents can view their children's payments" ON public.fee_payments FOR SELECT TO authenticated USING (public.parent_has_access_to_student(auth.uid(), student_id));
CREATE POLICY "Parents can view their children's attendance" ON public.attendance_records FOR SELECT TO authenticated USING (public.parent_has_access_to_student(auth.uid(), student_id));
CREATE POLICY "Parents can view their children's test submissions" ON public.test_submissions FOR SELECT TO authenticated USING (public.parent_has_access_to_student(auth.uid(), student_id));
CREATE POLICY "Parents can view their children's offline scores" ON public.offline_test_scores FOR SELECT TO authenticated USING (public.parent_has_access_to_student(auth.uid(), student_id));
CREATE POLICY "Parents can view their children's academic history" ON public.academic_history FOR SELECT TO authenticated USING (public.parent_has_access_to_student(auth.uid(), student_id));
CREATE POLICY "Parents can view their children's classes" ON public.student_classes FOR SELECT TO authenticated USING (public.parent_has_access_to_student(auth.uid(), student_id));
CREATE POLICY "Parents can view their children's homework submissions" ON public.assignment_submissions FOR SELECT TO authenticated USING (public.parent_has_access_to_student(auth.uid(), student_id));

-- These run as definer because classes, tests and assignments have rules that refer to each other.
CREATE OR REPLACE FUNCTION public.parent_has_access_to_class(p_class uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
 SELECT EXISTS (SELECT 1 FROM public.parents p JOIN public.student_classes sc ON sc.student_id = p.student_id
  WHERE p.user_id = auth.uid() AND sc.class_id = p_class) $$;

CREATE OR REPLACE FUNCTION public.parent_can_read_assignment(p_assignment uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
 SELECT EXISTS (SELECT 1 FROM public.assignments a JOIN public.parents p ON p.user_id = auth.uid()
  JOIN public.student_classes sc ON sc.student_id = p.student_id AND sc.class_id = a.class_id
  WHERE a.id = p_assignment AND a.status = 'published' AND coalesce(a.publish_at, a.assigned_date) <= now()
   AND (a.assign_to = 'all' OR public.student_is_assigned_to_assignment(p.student_id, a.id))) $$;

-- Families can also read a finished test once the child has a result in it.
CREATE OR REPLACE FUNCTION public.family_can_read_test(p_test uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
 SELECT EXISTS (SELECT 1 FROM public.tests t JOIN public.students s
   ON s.user_id = auth.uid() OR public.parent_has_access_to_student(auth.uid(), s.id)
  WHERE t.id = p_test AND (
   EXISTS (SELECT 1 FROM public.test_submissions ts WHERE ts.test_id = t.id AND ts.student_id = s.id)
   OR EXISTS (SELECT 1 FROM public.offline_test_scores os WHERE os.test_id = t.id AND os.student_id = s.id)
   OR (t.status IN ('active', 'scheduled') AND EXISTS (SELECT 1 FROM public.student_classes sc WHERE sc.class_id = t.class_id AND sc.student_id = s.id)))) $$;

CREATE POLICY "Parents can view their children's class details" ON public.classes FOR SELECT TO authenticated USING (public.parent_has_access_to_class(id));
CREATE POLICY "Parents can view their children's assignments" ON public.assignments FOR SELECT TO authenticated USING (public.parent_can_read_assignment(id));
CREATE POLICY "Parents can view their children's assignment lists" ON public.assignment_students FOR SELECT TO authenticated USING (public.parent_has_access_to_student(auth.uid(), student_id) AND public.parent_can_read_assignment(assignment_id));
CREATE POLICY "Families can view their tests" ON public.tests FOR SELECT TO authenticated USING (public.family_can_read_test(id));

-- 2. Automatic payments: the rules were named for parents but only matched the student's own login.
ALTER POLICY "Parents can view their own recurring payments" ON public.recurring_payments TO authenticated
 USING (public.parent_has_access_to_student(auth.uid(), student_id) OR EXISTS (SELECT 1 FROM public.students s WHERE s.id = recurring_payments.student_id AND s.user_id = auth.uid()));
ALTER POLICY "Parents can create recurring payments for their children" ON public.recurring_payments TO authenticated
 WITH CHECK ((public.parent_has_access_to_student(auth.uid(), student_id) OR EXISTS (SELECT 1 FROM public.students s WHERE s.id = recurring_payments.student_id AND s.user_id = auth.uid()))
  AND EXISTS (SELECT 1 FROM public.student_fees f WHERE f.id = recurring_payments.student_fee_id AND f.student_id = recurring_payments.student_id));
ALTER POLICY "Parents can update their own recurring payments" ON public.recurring_payments TO authenticated
 USING (public.parent_has_access_to_student(auth.uid(), student_id) OR EXISTS (SELECT 1 FROM public.students s WHERE s.id = recurring_payments.student_id AND s.user_id = auth.uid()))
 WITH CHECK ((public.parent_has_access_to_student(auth.uid(), student_id) OR EXISTS (SELECT 1 FROM public.students s WHERE s.id = recurring_payments.student_id AND s.user_id = auth.uid()))
  AND EXISTS (SELECT 1 FROM public.student_fees f WHERE f.id = recurring_payments.student_fee_id AND f.student_id = recurring_payments.student_id));

-- 3. Announcements need a signed-in account, and class announcements reach that class's parents.
ALTER POLICY "Users can view relevant announcements" ON public.announcements TO authenticated
 USING (public.has_role(auth.uid(), 'admin') OR ((expires_at IS NULL OR expires_at > now()) AND (
  audience = 'all'
  OR (audience = 'students' AND public.has_role(auth.uid(), 'student'))
  OR (audience = 'teachers' AND public.has_role(auth.uid(), 'teacher'))
  OR (audience = 'parents' AND public.has_role(auth.uid(), 'parent'))
  OR (audience = 'class' AND (public.student_has_access_to_class(auth.uid(), class_id) OR public.parent_has_access_to_class(class_id))))));
-- The announcement's own rule decides who sees its files.
ALTER POLICY "Users can view announcement attachments" ON public.announcement_attachments TO authenticated
 USING (EXISTS (SELECT 1 FROM public.announcements a WHERE a.id = announcement_attachments.announcement_id));

-- 4. Teachers reach only tests they wrote or that belong to a class they teach, and only their own students.
CREATE OR REPLACE FUNCTION public.teacher_can_manage_test(p_test uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
 SELECT public.has_role(auth.uid(), 'teacher') AND EXISTS (SELECT 1 FROM public.tests t
  WHERE t.id = p_test AND (t.created_by = auth.uid() OR public.teacher_has_access_to_class(auth.uid(), t.class_id))) $$;

CREATE POLICY "Teachers can view tests for their classes" ON public.tests FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'teacher') AND public.teacher_has_access_to_class(auth.uid(), class_id));
CREATE POLICY "Teachers can view questions in their class tests" ON public.test_questions FOR SELECT TO authenticated USING (public.teacher_can_manage_test(test_id));
ALTER POLICY "Admins and teachers can insert tests" ON public.tests
 WITH CHECK (public.has_role(auth.uid(), 'admin') OR (public.has_role(auth.uid(), 'teacher') AND created_by = auth.uid() AND (class_id IS NULL OR public.teacher_has_access_to_class(auth.uid(), class_id))));
ALTER POLICY "Teachers can manage their tests" ON public.tests TO authenticated
 USING (created_by = auth.uid() AND public.has_role(auth.uid(), 'teacher'))
 WITH CHECK (created_by = auth.uid() AND public.has_role(auth.uid(), 'teacher') AND (class_id IS NULL OR public.teacher_has_access_to_class(auth.uid(), class_id)));
ALTER POLICY "Admins and teachers can update tests" ON public.tests
 USING (public.has_role(auth.uid(), 'admin') OR (public.has_role(auth.uid(), 'teacher') AND public.teacher_has_access_to_class(auth.uid(), class_id)))
 WITH CHECK (public.has_role(auth.uid(), 'admin') OR (public.has_role(auth.uid(), 'teacher') AND public.teacher_has_access_to_class(auth.uid(), class_id)));

ALTER POLICY "Teachers can view all submissions" ON public.test_submissions USING (public.teacher_can_manage_test(test_id));
ALTER POLICY "Teachers can update submissions for grading" ON public.test_submissions USING (public.teacher_can_manage_test(test_id)) WITH CHECK (public.teacher_can_manage_test(test_id));
ALTER POLICY "Teachers can view all answers" ON public.student_answers
 USING (EXISTS (SELECT 1 FROM public.test_submissions ts WHERE ts.id = student_answers.submission_id AND public.teacher_can_manage_test(ts.test_id)));
ALTER POLICY "Teachers can update answers for grading" ON public.student_answers
 USING (EXISTS (SELECT 1 FROM public.test_submissions ts WHERE ts.id = student_answers.submission_id AND public.teacher_can_manage_test(ts.test_id)))
 WITH CHECK (EXISTS (SELECT 1 FROM public.test_submissions ts WHERE ts.id = student_answers.submission_id AND public.teacher_can_manage_test(ts.test_id)));
ALTER POLICY "Teachers can update submissions for grading" ON public.assignment_submissions TO authenticated
 USING (public.has_role(auth.uid(), 'teacher') AND EXISTS (SELECT 1 FROM public.assignments a WHERE a.id = assignment_submissions.assignment_id AND a.created_by = auth.uid()));
-- Questions stay shared for reading; only their author or an administrator can change one.
ALTER POLICY "Admins and teachers can update questions" ON public.questions
 USING (public.has_role(auth.uid(), 'admin') OR (public.has_role(auth.uid(), 'teacher') AND created_by = auth.uid()))
 WITH CHECK (public.has_role(auth.uid(), 'admin') OR (public.has_role(auth.uid(), 'teacher') AND created_by = auth.uid()));
ALTER POLICY "Teachers can view academic history" ON public.academic_history TO authenticated
 USING (public.has_role(auth.uid(), 'teacher') AND public.teacher_has_students_in_class(auth.uid(), student_id));
ALTER POLICY "Admins and teachers can manage report cards" ON public.report_cards TO authenticated
 USING (public.has_role(auth.uid(), 'admin') OR (public.has_role(auth.uid(), 'teacher') AND public.teacher_has_students_in_class(auth.uid(), student_id)))
 WITH CHECK (public.has_role(auth.uid(), 'admin') OR (public.has_role(auth.uid(), 'teacher') AND public.teacher_has_students_in_class(auth.uid(), student_id)));

-- 5. Online tests. The question form keeps the right choice inside the options, not in correct_answer,
-- so marking must look in both places and students must never receive either.
CREATE OR REPLACE FUNCTION public.answer_is_correct(p_type public.question_type, p_options jsonb, p_correct text, p_selected text) RETURNS boolean
LANGUAGE sql IMMUTABLE SET search_path = public AS $$
 SELECT coalesce(CASE
  WHEN p_type = 'mcq' AND jsonb_typeof(p_options) = 'array' AND jsonb_path_exists(p_options, '$[*] ? (@.is_correct == true)')
   THEN EXISTS (SELECT 1 FROM jsonb_array_elements(p_options) o WHERE o ->> 'text' = p_selected AND o -> 'is_correct' = 'true'::jsonb)
  ELSE p_selected = p_correct END, false) $$;

CREATE OR REPLACE FUNCTION public.get_test_questions(p_test uuid)
RETURNS TABLE (id uuid, question_text text, question_type public.question_type, options jsonb, marks integer, image_url text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
 SELECT q.id, q.question_text, q.question_type,
  CASE WHEN q.question_type = 'mcq' AND jsonb_typeof(q.options) = 'array' THEN
   (SELECT jsonb_agg(CASE WHEN jsonb_typeof(o.value) = 'object' THEN o.value -> 'text' ELSE o.value END ORDER BY o.ordinality) FROM jsonb_array_elements(q.options) WITH ORDINALITY o) END,
  tq.marks, q.image_url
 FROM public.test_questions tq JOIN public.questions q ON q.id = tq.question_id
 WHERE tq.test_id = p_test AND EXISTS (SELECT 1 FROM public.test_submissions ts JOIN public.students s ON s.id = ts.student_id
  WHERE ts.test_id = p_test AND ts.status = 'in_progress' AND s.user_id = auth.uid())
 ORDER BY tq.question_order $$;
COMMENT ON FUNCTION public.get_test_questions(uuid) IS 'Questions for a test the caller has started. Never returns answers.';

CREATE OR REPLACE FUNCTION public.protect_student_test_result()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
   SELECT coalesce(sum(CASE WHEN q.question_type IN ('mcq', 'true_false') AND public.answer_is_correct(q.question_type, q.options, q.correct_answer, sa.selected_option) THEN tq.marks ELSE 0 END), 0) INTO earned
   FROM public.test_questions tq JOIN public.questions q ON q.id = tq.question_id
   LEFT JOIN public.student_answers sa ON sa.submission_id = OLD.id AND sa.question_id = tq.question_id
   WHERE tq.test_id = OLD.test_id;
   NEW.obtained_marks := earned; NEW.percentage := CASE WHEN NEW.total_marks > 0 THEN earned / NEW.total_marks * 100 ELSE 0 END; NEW.submitted_at := now();
  END IF;
 END IF;
 RETURN NEW;
END; $function$;

CREATE OR REPLACE FUNCTION public.grade_finished_test_answers()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
 UPDATE public.student_answers sa SET
  is_correct = CASE WHEN q.question_type IN ('mcq', 'true_false') THEN public.answer_is_correct(q.question_type, q.options, q.correct_answer, sa.selected_option) END,
  marks_obtained = CASE WHEN q.question_type IN ('mcq', 'true_false') AND public.answer_is_correct(q.question_type, q.options, q.correct_answer, sa.selected_option) THEN tq.marks ELSE 0 END
 FROM public.test_questions tq JOIN public.questions q ON q.id = tq.question_id
 WHERE sa.submission_id = NEW.id AND tq.test_id = NEW.test_id AND tq.question_id = sa.question_id;
 RETURN NULL;
END; $function$;

-- 6. Messaging. People could not see whom to write to, nor read back the conversation they had just made.
CREATE OR REPLACE FUNCTION public.person_name(p_user uuid) RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
 SELECT coalesce((SELECT nullif(full_name, '') FROM public.teachers WHERE user_id = p_user LIMIT 1),
  (SELECT nullif(full_name, '') FROM public.students WHERE user_id = p_user LIMIT 1),
  (SELECT nullif(full_name, '') FROM public.parents WHERE user_id = p_user LIMIT 1),
  (SELECT nullif(full_name, '') FROM public.profiles WHERE id = p_user), 'Locus Learning Centre') $$;

CREATE OR REPLACE FUNCTION public.messaging_contacts() RETURNS TABLE (user_id uuid, full_name text, role public.app_role, detail text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
 WITH me AS (SELECT auth.uid() AS id, public.has_role(auth.uid(), 'admin') AS is_admin),
 -- Classes that connect the caller to someone else: taught, attended, or attended by a child.
 my_classes AS (
  SELECT c.id FROM public.classes c JOIN public.teachers t ON t.id = c.teacher_id, me WHERE t.user_id = me.id
 ), family_classes AS (
  SELECT sc.class_id AS id FROM public.student_classes sc JOIN public.students s ON s.id = sc.student_id, me
  WHERE s.user_id = me.id OR public.parent_has_access_to_student(me.id, s.id)
 ), people AS (
  SELECT ur.user_id, ur.role, NULL::text AS detail FROM public.user_roles ur, me WHERE me.id IS NOT NULL AND ur.role = 'admin'
   AND (me.is_admin OR EXISTS (SELECT 1 FROM public.user_roles mine WHERE mine.user_id = me.id))
  UNION ALL
  SELECT t.user_id, 'teacher', string_agg(DISTINCT c.name, ', ') FROM public.teachers t LEFT JOIN public.classes c ON c.teacher_id = t.id, me
  WHERE me.is_admin OR c.id IN (SELECT id FROM family_classes) GROUP BY t.user_id
  UNION ALL
  SELECT s.user_id, 'student', string_agg(DISTINCT c.name, ', ') FROM public.students s
   LEFT JOIN public.student_classes sc ON sc.student_id = s.id LEFT JOIN public.classes c ON c.id = sc.class_id, me
  WHERE me.is_admin OR c.id IN (SELECT id FROM my_classes) GROUP BY s.user_id
  UNION ALL
  SELECT p.user_id, 'parent', string_agg(DISTINCT s.full_name, ', ') FROM public.parents p JOIN public.students s ON s.id = p.student_id, me
  WHERE me.is_admin OR EXISTS (SELECT 1 FROM public.student_classes sc WHERE sc.student_id = s.id AND sc.class_id IN (SELECT id FROM my_classes)) GROUP BY p.user_id
 )
 SELECT DISTINCT ON (people.user_id) people.user_id, public.person_name(people.user_id), people.role::public.app_role, people.detail
 FROM people, me WHERE people.user_id IS NOT NULL AND people.user_id <> me.id ORDER BY people.user_id, people.role DESC $$;
COMMENT ON FUNCTION public.messaging_contacts() IS 'Administrators can write to everyone; teachers to their classes and those families; families to their teachers. Everyone can write to an administrator.';

CREATE OR REPLACE FUNCTION public.conversation_people(p_conversation uuid) RETURNS TABLE (user_id uuid, full_name text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
 SELECT cp.user_id, public.person_name(cp.user_id) FROM public.conversation_participants cp
 WHERE cp.conversation_id = p_conversation AND public.user_is_conversation_participant(auth.uid(), p_conversation) $$;

ALTER POLICY "Users can view conversations they participate in" ON public.conversations TO authenticated
 USING (created_by = auth.uid() OR public.user_is_conversation_participant(auth.uid(), id));
ALTER POLICY "Conversation creators can add participants" ON public.conversation_participants TO authenticated
 WITH CHECK (EXISTS (SELECT 1 FROM public.conversations c WHERE c.id = conversation_participants.conversation_id AND c.created_by = auth.uid())
  AND (user_id = auth.uid() OR user_id IN (SELECT mc.user_id FROM public.messaging_contacts() mc)));

CREATE OR REPLACE FUNCTION public.touch_conversation() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN UPDATE public.conversations SET updated_at = now() WHERE id = NEW.conversation_id; RETURN NULL; END $$;
CREATE TRIGGER touch_conversation AFTER INSERT ON public.messages FOR EACH ROW EXECUTE FUNCTION public.touch_conversation();

REVOKE EXECUTE ON FUNCTION public.parent_has_access_to_class(uuid), public.parent_can_read_assignment(uuid), public.family_can_read_test(uuid),
 public.teacher_can_manage_test(uuid), public.answer_is_correct(public.question_type, jsonb, text, text), public.get_test_questions(uuid),
 public.person_name(uuid), public.messaging_contacts(), public.conversation_people(uuid), public.touch_conversation() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.parent_has_access_to_class(uuid), public.parent_can_read_assignment(uuid), public.family_can_read_test(uuid),
 public.teacher_can_manage_test(uuid), public.get_test_questions(uuid), public.messaging_contacts(), public.conversation_people(uuid) TO authenticated, service_role;
