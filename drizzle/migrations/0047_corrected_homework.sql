-- Corrected copies of homework, work handed in on paper, and the files parents may open.

-- 1. Corrected copies. Kept apart from submission_attachments, because students may change their own rows there.
CREATE TABLE IF NOT EXISTS public.submission_corrections (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 submission_id uuid NOT NULL REFERENCES public.assignment_submissions(id) ON DELETE CASCADE,
 student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
 file_name text NOT NULL CHECK (length(file_name) BETWEEN 1 AND 255),
 file_path text NOT NULL UNIQUE,
 file_size integer,
 file_type text,
 uploaded_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS submission_corrections_submission ON public.submission_corrections (submission_id);
CREATE INDEX IF NOT EXISTS submission_corrections_student ON public.submission_corrections (student_id);
ALTER TABLE public.submission_corrections ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.submission_corrections FROM PUBLIC, anon, authenticated;
GRANT SELECT, DELETE, INSERT (submission_id, file_name, file_path, file_size, file_type) ON public.submission_corrections TO authenticated;
GRANT ALL ON public.submission_corrections TO service_role;

-- The same people who may save the marks.
CREATE OR REPLACE FUNCTION public.can_correct_homework(p_submission uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
 SELECT has_role(auth.uid(), 'admin') OR (has_role(auth.uid(), 'teacher') AND EXISTS (
  SELECT 1 FROM assignment_submissions sub JOIN assignments a ON a.id = sub.assignment_id WHERE sub.id = p_submission AND a.created_by = auth.uid())) $$;

-- Families see a corrected copy once the marks are saved, so they never meet a half-finished one.
CREATE OR REPLACE FUNCTION public.family_can_read_correction(p_submission uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
 SELECT EXISTS (SELECT 1 FROM assignment_submissions sub JOIN students s ON s.id = sub.student_id
  WHERE sub.id = p_submission AND sub.marks_obtained IS NOT NULL
   AND ((s.user_id = auth.uid() AND s.enrollment_status = 'active') OR parent_has_access_to_student(auth.uid(), s.id))) $$;

CREATE POLICY "Staff read corrected copies they may mark" ON public.submission_corrections FOR SELECT TO authenticated USING (public.can_correct_homework(submission_id));
CREATE POLICY "Staff add corrected copies" ON public.submission_corrections FOR INSERT TO authenticated WITH CHECK (public.can_correct_homework(submission_id));
CREATE POLICY "Staff take back corrected copies" ON public.submission_corrections FOR DELETE TO authenticated USING (public.can_correct_homework(submission_id));
CREATE POLICY "Families read their corrected copies" ON public.submission_corrections FOR SELECT TO authenticated USING (public.family_can_read_correction(submission_id));

-- The file must sit in this student's own folder, or the row would open someone else's file.
CREATE OR REPLACE FUNCTION public.protect_correction() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE work assignment_submissions;
BEGIN
 SELECT * INTO work FROM assignment_submissions WHERE id = NEW.submission_id;
 IF work.id IS NULL OR NOT starts_with(NEW.file_path, work.assignment_id || '/corrected/' || work.id || '/') OR NEW.file_path ~ '(^|/)\.\.(/|$)' THEN
  RAISE EXCEPTION 'File must belong to this homework' USING ERRCODE = '42501';
 END IF;
 NEW.student_id := work.student_id; NEW.uploaded_by := auth.uid(); NEW.created_at := now();
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS protect_correction ON public.submission_corrections;
CREATE TRIGGER protect_correction BEFORE INSERT ON public.submission_corrections FOR EACH ROW EXECUTE FUNCTION public.protect_correction();

CREATE TRIGGER record_added AFTER INSERT ON public.submission_corrections REFERENCING NEW TABLE AS new_rows FOR EACH STATEMENT EXECUTE FUNCTION public.record_activity('', '');
CREATE TRIGGER record_removed AFTER DELETE ON public.submission_corrections REFERENCING OLD TABLE AS old_rows FOR EACH STATEMENT EXECUTE FUNCTION public.record_activity('', '');

-- 2. Files students hand in: only from their own folder, and fixed once the work is marked.
CREATE OR REPLACE FUNCTION public.protect_submission_attachment() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE submission uuid := CASE WHEN TG_OP = 'DELETE' THEN OLD.submission_id ELSE NEW.submission_id END;
BEGIN
 IF TG_OP <> 'DELETE' AND (TG_OP = 'INSERT' OR NEW.file_path IS DISTINCT FROM OLD.file_path OR NEW.submission_id IS DISTINCT FROM OLD.submission_id)
  AND (split_part(NEW.file_path, '/', 1) <> NEW.submission_id::text OR NEW.file_path ~ '(^|/)\.\.(/|$)') THEN
  RAISE EXCEPTION 'File must belong to this submission' USING ERRCODE = '42501';
 END IF;
 IF auth.uid() IS NOT NULL AND NOT has_role(auth.uid(), 'admin') AND NOT has_role(auth.uid(), 'teacher')
  AND EXISTS (SELECT 1 FROM assignment_submissions WHERE id IN (submission, CASE WHEN TG_OP = 'UPDATE' THEN OLD.submission_id END) AND marks_obtained IS NOT NULL) THEN
  RAISE EXCEPTION 'Graded submissions cannot be changed' USING ERRCODE = '42501';
 END IF;
 RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
END $$;
DROP TRIGGER IF EXISTS protect_submission_attachment ON public.submission_attachments;
CREATE TRIGGER protect_submission_attachment BEFORE INSERT OR UPDATE OR DELETE ON public.submission_attachments FOR EACH ROW EXECUTE FUNCTION public.protect_submission_attachment();

-- 3. Homework given before a student joined the class is not theirs, unless the teacher chose them for it or they handed it in.
-- The day homework was really given: a draft can be written weeks before it is published.
ALTER TABLE public.assignments ADD COLUMN IF NOT EXISTS published_at timestamptz;
CREATE OR REPLACE FUNCTION public.stamp_homework_published() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
 NEW.published_at := CASE WHEN TG_OP = 'INSERT' THEN NULL WHEN NEW.status = 'published' AND OLD.status = 'draft' THEN now() ELSE OLD.published_at END;
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS stamp_homework_published ON public.assignments;
CREATE TRIGGER stamp_homework_published BEFORE INSERT OR UPDATE ON public.assignments FOR EACH ROW EXECUTE FUNCTION public.stamp_homework_published();

-- Moving a student to another class edits the same row, so that is the day they joined the new class.
CREATE OR REPLACE FUNCTION public.stamp_class_joined() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$ BEGIN NEW.enrolled_at := now(); RETURN NEW; END $$;
DROP TRIGGER IF EXISTS stamp_class_joined ON public.student_classes;
CREATE TRIGGER stamp_class_joined BEFORE UPDATE ON public.student_classes FOR EACH ROW WHEN (NEW.class_id IS DISTINCT FROM OLD.class_id) EXECUTE FUNCTION public.stamp_class_joined();

CREATE OR REPLACE FUNCTION public.homework_is_for_student(p_assignment uuid, p_student uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
 SELECT EXISTS (SELECT 1 FROM assignments a WHERE a.id = p_assignment AND (
  student_is_assigned_to_assignment(p_student, a.id)
  OR (a.assign_to = 'all' AND (a.class_id IS NULL
   OR EXISTS (SELECT 1 FROM assignment_submissions h WHERE h.assignment_id = a.id AND h.student_id = p_student)
   OR EXISTS (SELECT 1 FROM student_classes sc WHERE sc.class_id = a.class_id AND sc.student_id = p_student
    AND (sc.enrolled_at IS NULL OR (sc.enrolled_at AT TIME ZONE 'Asia/Kolkata')::date <= (greatest(coalesce(a.publish_at, a.assigned_date), a.published_at) AT TIME ZONE 'Asia/Kolkata')::date)))))) $$;

ALTER POLICY "Students can view published assignments for their class" ON public.assignments USING (
 status = 'published'::public.assignment_status AND (publish_at IS NULL OR publish_at <= now())
 AND EXISTS (SELECT 1 FROM public.student_classes sc JOIN public.students s ON s.id = sc.student_id
  WHERE sc.class_id = assignments.class_id AND s.user_id = auth.uid() AND public.homework_is_for_student(assignments.id, s.id)));

CREATE OR REPLACE FUNCTION public.parent_can_read_assignment(p_assignment uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
 SELECT EXISTS (SELECT 1 FROM public.assignments a JOIN public.parents p ON p.user_id = auth.uid()
  JOIN public.student_classes sc ON sc.student_id = p.student_id AND sc.class_id = a.class_id
  WHERE a.id = p_assignment AND a.status = 'published' AND coalesce(a.publish_at, a.assigned_date) <= now()
   AND public.homework_is_for_student(a.id, p.student_id)) $$;

-- One child's homework. A parent of two in the same class may read both children's, so the page needs to know whose is whose.
CREATE OR REPLACE FUNCTION public.child_homework(p_student uuid) RETURNS SETOF uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
 SELECT a.id FROM assignments a JOIN student_classes sc ON sc.class_id = a.class_id AND sc.student_id = p_student
 WHERE parent_has_access_to_student(auth.uid(), p_student) AND a.status = 'published' AND coalesce(a.publish_at, a.assigned_date) <= now() AND homework_is_for_student(a.id, p_student) $$;

-- Everyone a piece of homework is for, for the teacher who set it.
CREATE OR REPLACE FUNCTION public.homework_students(p_assignment uuid) RETURNS TABLE (id uuid, full_name text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
 SELECT s.id, s.full_name FROM assignments a JOIN student_classes sc ON sc.class_id = a.class_id JOIN students s ON s.id = sc.student_id AND s.enrollment_status = 'active'
 WHERE a.id = p_assignment AND (has_role(auth.uid(), 'admin') OR (has_role(auth.uid(), 'teacher') AND a.created_by = auth.uid())) AND homework_is_for_student(a.id, s.id) $$;

-- The same three functions as before, with homework from before the student joined left out.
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
  AND public.homework_is_for_student(a.id, s.id);
 IF NOT FOUND THEN RAISE EXCEPTION 'This assignment is not available to you' USING ERRCODE = '42501'; END IF;
 NEW.marks_obtained := NULL; NEW.feedback := NULL; NEW.graded_by := NULL; NEW.graded_at := NULL;
 NEW.submission_date := now();
 NEW.status := CASE WHEN now() > deadline THEN 'late' ELSE 'submitted' END;
 RETURN NEW;
END; $$;

CREATE OR REPLACE FUNCTION public.warning_signs(p_students uuid[]) RETURNS TABLE (student_id uuid, sign text, detail text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
 WITH clock AS (SELECT (now() AT TIME ZONE 'Asia/Kolkata')::date AS today),
 -- The same rule as everywhere: late counts as attended, excused days are left out.
 days AS (
  SELECT a.student_id, a.attendance_date, a.status <> 'absent' AS came, a.attendance_date > c.today - 30 AS recent,
   row_number() OVER (PARTITION BY a.student_id ORDER BY a.attendance_date DESC, a.id) AS back
  FROM attendance_records a, clock c WHERE a.student_id = ANY (p_students) AND a.status <> 'excused' AND a.attendance_date > c.today - 90
 ), attendance AS (
  SELECT d.student_id, count(*) FILTER (WHERE recent) AS held, count(*) FILTER (WHERE recent AND came) AS came,
   round(100.0 * count(*) FILTER (WHERE recent AND came) / nullif(count(*) FILTER (WHERE recent), 0)) AS now_pct,
   count(*) FILTER (WHERE NOT recent) AS held_before, round(100.0 * count(*) FILTER (WHERE NOT recent AND came) / nullif(count(*) FILTER (WHERE NOT recent), 0)) AS before_pct,
   count(*) FILTER (WHERE back <= 3 AND recent AND NOT came) = 3 AS away
  FROM days d GROUP BY d.student_id
 ), marks AS (
  SELECT x.*, row_number() OVER (PARTITION BY x.student_id ORDER BY x.taken DESC, x.id) AS back FROM (
   SELECT r.student_id, r.id, r.percentage, coalesce(r.submitted_at, r.created_at) AS taken FROM test_submissions r WHERE r.student_id = ANY (p_students) AND r.status = 'graded' AND r.obtained_marks IS NOT NULL
   UNION ALL SELECT r.student_id, r.id, r.percentage, r.created_at FROM offline_test_scores r WHERE r.student_id = ANY (p_students)) x
  WHERE x.taken > now() - interval '180 days' AND x.percentage IS NOT NULL
 ), results AS (
  SELECT m.student_id, count(*) FILTER (WHERE back <= 3) AS latest, round(avg(percentage) FILTER (WHERE back <= 3)) AS now_pct,
   count(*) FILTER (WHERE back BETWEEN 4 AND 8) AS earlier, round(avg(percentage) FILTER (WHERE back BETWEEN 4 AND 8)) AS before_pct, max(taken) AS last_taken
  FROM marks m GROUP BY m.student_id
 ), homework AS (
  SELECT s.id AS student_id, count(*) AS due, count(*) FILTER (WHERE NOT EXISTS (SELECT 1 FROM assignment_submissions h WHERE h.assignment_id = a.id AND h.student_id = s.id)) AS missed
  FROM students s JOIN assignments a ON a.status = 'published' AND a.due_date < now() AND a.due_date > now() - interval '30 days' AND coalesce(a.publish_at, a.assigned_date) <= now()
   AND (a.class_id IS NULL OR EXISTS (SELECT 1 FROM student_classes sc WHERE sc.student_id = s.id AND sc.class_id = a.class_id))
   AND homework_is_for_student(a.id, s.id)
   -- Homework that nobody handed in here was probably collected on paper.
   AND EXISTS (SELECT 1 FROM assignment_submissions h WHERE h.assignment_id = a.id)
  WHERE s.id = ANY (p_students) GROUP BY s.id
 )
 SELECT a.student_id, 'attendance', concat_ws('. ', CASE WHEN a.away THEN 'Absent from the last 3 classes' END,
   CASE WHEN a.held >= 5 AND a.now_pct < 75 THEN 'Came to ' || a.came || ' of ' || a.held || ' classes in 30 days (' || a.now_pct || '%)'
    WHEN a.held >= 5 AND a.held_before >= 5 AND a.before_pct - a.now_pct >= 20 THEN 'Fell from ' || a.before_pct || '% to ' || a.now_pct || '%' END)
 FROM attendance a WHERE a.away OR (a.held >= 5 AND (a.now_pct < 75 OR (a.held_before >= 5 AND a.before_pct - a.now_pct >= 20)))
 UNION ALL
 SELECT r.student_id, 'marks', CASE WHEN r.latest = 3 AND r.earlier >= 2 AND r.before_pct - r.now_pct >= 15 THEN 'Test average fell from ' || r.before_pct || '% to ' || r.now_pct || '%'
   ELSE 'Average of ' || r.now_pct || '% in the last ' || r.latest || ' tests' END
 FROM results r WHERE r.last_taken > now() - interval '60 days' AND r.latest >= 2 AND (r.now_pct < 50 OR (r.latest = 3 AND r.earlier >= 2 AND r.before_pct - r.now_pct >= 15))
 UNION ALL
 SELECT h.student_id, 'homework', 'Missed ' || h.missed || ' of ' || h.due || ' homework tasks in 30 days' FROM homework h WHERE h.due >= 3 AND h.missed * 2 >= h.due
$$;

CREATE OR REPLACE FUNCTION public.progress_facts(p_student uuid, p_from date, p_to date) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE marks jsonb; days jsonb; homework jsonb; days_long integer := p_to - p_from + 1;
BEGIN
 IF NOT can_write_about_student(p_student) THEN RAISE EXCEPTION 'You can write only about students you teach' USING ERRCODE = '42501'; END IF;
 IF p_from IS NULL OR p_to IS NULL OR p_from > p_to OR days_long > 366 THEN RAISE EXCEPTION 'Choose a first and last day, at most a year apart'; END IF;

 WITH results AS (
  SELECT t.subject, r.percentage, (r.taken AT TIME ZONE 'Asia/Kolkata')::date AS day FROM (
   SELECT test_id, percentage, coalesce(submitted_at, created_at) AS taken FROM test_submissions WHERE student_id = p_student AND status = 'graded' AND obtained_marks IS NOT NULL
   UNION ALL SELECT test_id, percentage, created_at FROM offline_test_scores WHERE student_id = p_student) r
  JOIN tests t ON t.id = r.test_id
 ), subjects AS (
  SELECT subject, count(*) FILTER (WHERE day >= p_from) AS tests,
   round(avg(percentage) FILTER (WHERE day >= p_from), 1) AS percentage,
   round(avg(percentage) FILTER (WHERE day < p_from), 1) AS before
  FROM results WHERE day BETWEEN p_from - days_long AND p_to GROUP BY subject
 )
 SELECT coalesce(jsonb_agg(jsonb_build_object('subject', subject, 'tests', tests, 'percentage', percentage, 'before', before) ORDER BY subject), '[]') INTO marks FROM subjects WHERE tests > 0;

 SELECT jsonb_build_object('attended', count(*) FILTER (WHERE status IN ('present', 'late')), 'late', count(*) FILTER (WHERE status = 'late'), 'counted', count(*) FILTER (WHERE status <> 'excused')) INTO days
 FROM attendance_records WHERE student_id = p_student AND attendance_date BETWEEN p_from AND p_to;

 SELECT jsonb_build_object('due', count(*), 'handed_in', count(s.id), 'late', count(*) FILTER (WHERE s.submission_date > a.due_date)) INTO homework
 FROM assignments a JOIN student_classes sc ON sc.class_id = a.class_id AND sc.student_id = p_student
 LEFT JOIN LATERAL (SELECT x.id, x.submission_date FROM assignment_submissions x WHERE x.assignment_id = a.id AND x.student_id = p_student ORDER BY x.submission_date LIMIT 1) s ON true
 WHERE a.status <> 'draft' AND (a.publish_at IS NULL OR a.publish_at <= now()) AND a.due_date <= now()
  AND (a.due_date AT TIME ZONE 'Asia/Kolkata')::date BETWEEN p_from AND p_to
  AND homework_is_for_student(a.id, p_student);

 RETURN jsonb_build_object('subjects', marks, 'attendance', days, 'homework', homework);
END $$;

-- 4. Parents open the question files and what their own child handed in.
CREATE POLICY "Parents can view files of their children's assignments" ON public.assignment_attachments FOR SELECT TO authenticated USING (public.parent_can_read_assignment(assignment_id));
CREATE POLICY "Parents can view files their children handed in" ON public.submission_attachments FOR SELECT TO authenticated
 USING (EXISTS (SELECT 1 FROM public.assignment_submissions sub WHERE sub.id = submission_attachments.submission_id AND public.parent_has_access_to_student(auth.uid(), sub.student_id)));

CREATE OR REPLACE FUNCTION public.can_download_assignment_file(p_path text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
SELECT auth.uid() IS NOT NULL AND (
 public.has_role(auth.uid(),'admin') OR public.has_role(auth.uid(),'teacher') OR
 EXISTS(
  SELECT 1 FROM public.submission_attachments sa
  JOIN public.assignment_submissions sub ON sub.id=sa.submission_id
  JOIN public.students s ON s.id=sub.student_id
  WHERE sa.file_path=p_path AND ((s.user_id=auth.uid() AND s.enrollment_status='active') OR public.parent_has_access_to_student(auth.uid(),s.id))
 ) OR
 EXISTS(SELECT 1 FROM public.submission_corrections c WHERE c.file_path=p_path AND public.family_can_read_correction(c.submission_id)) OR
 EXISTS(
  SELECT 1 FROM public.assignment_attachments aa
  JOIN public.assignments a ON a.id=aa.assignment_id
  JOIN public.students s ON ((s.user_id=auth.uid() AND s.enrollment_status='active') OR public.parent_has_access_to_student(auth.uid(),s.id))
  WHERE aa.file_path=p_path AND a.status='published' AND coalesce(a.publish_at,a.assigned_date)<=now()
   AND (a.class_id IS NULL OR EXISTS(SELECT 1 FROM public.student_classes sc WHERE sc.student_id=s.id AND sc.class_id=a.class_id))
   AND public.homework_is_for_student(a.id,s.id)
 )
); $$;

-- 5. Work handed in on paper: the teacher records it, for students the homework was set for, and can then mark it.
CREATE OR REPLACE FUNCTION public.can_record_homework(p_assignment uuid, p_student uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
 SELECT has_role(auth.uid(), 'teacher') AND EXISTS (SELECT 1 FROM assignments a JOIN student_classes sc ON sc.class_id = a.class_id AND sc.student_id = p_student
  WHERE a.id = p_assignment AND a.created_by = auth.uid() AND a.status = 'published' AND coalesce(a.publish_at, a.assigned_date) <= now()
   AND (a.assign_to = 'all' OR student_is_assigned_to_assignment(p_student, a.id))) $$;
CREATE POLICY "Teachers can record homework handed in on paper" ON public.assignment_submissions FOR INSERT TO authenticated WITH CHECK (public.can_record_homework(assignment_id, student_id));

REVOKE ALL ON FUNCTION public.can_correct_homework(uuid), public.family_can_read_correction(uuid), public.can_record_homework(uuid, uuid), public.protect_correction(), public.protect_submission_attachment(),
 public.homework_is_for_student(uuid, uuid), public.child_homework(uuid), public.homework_students(uuid), public.stamp_homework_published(), public.stamp_class_joined() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.can_correct_homework(uuid), public.family_can_read_correction(uuid), public.can_record_homework(uuid, uuid),
 public.homework_is_for_student(uuid, uuid), public.child_homework(uuid), public.homework_students(uuid) TO authenticated, service_role;
