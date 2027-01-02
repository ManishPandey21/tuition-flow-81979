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

-- 3. Parents open the question files and what their own child handed in.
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
   AND (a.assign_to='all' OR public.student_is_assigned_to_assignment(s.id,a.id))
 )
); $$;

-- 4. Work handed in on paper: the teacher records it, for students the homework was set for, and can then mark it.
CREATE OR REPLACE FUNCTION public.can_record_homework(p_assignment uuid, p_student uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
 SELECT has_role(auth.uid(), 'teacher') AND EXISTS (SELECT 1 FROM assignments a JOIN student_classes sc ON sc.class_id = a.class_id AND sc.student_id = p_student
  WHERE a.id = p_assignment AND a.created_by = auth.uid() AND a.status = 'published' AND coalesce(a.publish_at, a.assigned_date) <= now()
   AND (a.assign_to = 'all' OR student_is_assigned_to_assignment(p_student, a.id))) $$;
CREATE POLICY "Teachers can record homework handed in on paper" ON public.assignment_submissions FOR INSERT TO authenticated WITH CHECK (public.can_record_homework(assignment_id, student_id));

REVOKE ALL ON FUNCTION public.can_correct_homework(uuid), public.family_can_read_correction(uuid), public.can_record_homework(uuid, uuid), public.protect_correction(), public.protect_submission_attachment() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.can_correct_homework(uuid), public.family_can_read_correction(uuid), public.can_record_homework(uuid, uuid) TO authenticated, service_role;
