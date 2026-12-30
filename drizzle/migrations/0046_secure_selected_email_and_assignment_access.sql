ALTER TABLE public.student_registrations
  ADD COLUMN IF NOT EXISTS rejection_email_sent_at timestamptz;

COMMENT ON COLUMN public.student_registrations.rejection_email_sent_at IS 'Set once by the rejection notification function after claiming delivery; prevents repeated rejection emails.';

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
  -- Only the server-side verification flow may mark an address as confirmed.
  IF auth.role() IS DISTINCT FROM 'service_role' THEN
   IF NEW.student_email_verified IS TRUE AND OLD.student_email_verified IS NOT TRUE THEN
    NEW.student_email_verified := false;
   END IF;
   IF NEW.parent_email_verified IS TRUE AND OLD.parent_email_verified IS NOT TRUE THEN
    NEW.parent_email_verified := false;
   END IF;
  END IF;
 END IF;
 RETURN NEW;
END; $$;

CREATE OR REPLACE FUNCTION public.can_download_assignment_file(p_path text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
SELECT auth.uid() IS NOT NULL AND (
 public.has_role(auth.uid(),'admin') OR public.has_role(auth.uid(),'teacher') OR
 EXISTS(
  SELECT 1 FROM public.submission_attachments sa
  JOIN public.assignment_submissions sub ON sub.id=sa.submission_id
  JOIN public.students s ON s.id=sub.student_id
  WHERE sa.file_path=p_path AND s.user_id=auth.uid() AND s.enrollment_status='active'
 ) OR
 EXISTS(
  SELECT 1 FROM public.assignment_attachments aa
  JOIN public.assignments a ON a.id=aa.assignment_id
  JOIN public.students s ON ((s.user_id=auth.uid() AND s.enrollment_status='active') OR public.parent_has_access_to_student(auth.uid(),s.id))
  WHERE aa.file_path=p_path AND a.status='published' AND coalesce(a.publish_at,a.assigned_date)<=now()
   AND (a.class_id IS NULL OR EXISTS(SELECT 1 FROM public.student_classes sc WHERE sc.student_id=s.id AND sc.class_id=a.class_id))
   AND (a.assign_to='all' OR public.student_is_assigned_to_assignment(s.id,a.id))
 )
); $$;

REVOKE ALL ON FUNCTION public.can_download_assignment_file(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_download_assignment_file(text) TO authenticated, service_role;