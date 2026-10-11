ALTER TABLE public.assignments ADD COLUMN IF NOT EXISTS publish_at timestamptz;
COMMENT ON COLUMN public.assignments.publish_at IS 'Earliest student visibility for a published assignment; absolute timestamp, presented in Asia/Kolkata. NULL means immediate publication.';
ALTER POLICY "Students can view published assignments for their class" ON public.assignments USING (
 status = 'published'::public.assignment_status
 AND (publish_at IS NULL OR publish_at <= now())
 AND EXISTS (
 SELECT 1 FROM public.student_classes sc JOIN public.students s ON s.id = sc.student_id
 WHERE sc.class_id = assignments.class_id AND s.user_id = auth.uid()
 AND (assignments.assign_to = 'all' OR public.student_is_assigned_to_assignment(s.id, assignments.id))
 )
);