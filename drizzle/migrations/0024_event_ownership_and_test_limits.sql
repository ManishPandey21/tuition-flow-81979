-- Teachers could change or delete every school event, including the ones an administrator made.
DROP POLICY IF EXISTS "Admins and teachers can manage events" ON public.school_events;
CREATE POLICY "Admins can manage events" ON public.school_events TO authenticated
 USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Teachers can manage their class events" ON public.school_events TO authenticated
 USING (created_by = auth.uid() AND public.has_role(auth.uid(), 'teacher'))
 WITH CHECK (created_by = auth.uid() AND public.has_role(auth.uid(), 'teacher')
  AND class_id IS NOT NULL AND public.teacher_has_access_to_class(auth.uid(), class_id));

-- Only new or changed values are checked, so an older test with a wrong passing mark can still be opened or closed.
CREATE OR REPLACE FUNCTION public.check_passing_marks() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
 IF NEW.passing_marks < 0 OR NEW.passing_marks > NEW.total_marks THEN
  RAISE EXCEPTION 'Passing marks must be between 0 and the total of %', NEW.total_marks USING ERRCODE = '23514';
 END IF;
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS check_new_passing_marks ON public.tests;
CREATE TRIGGER check_new_passing_marks BEFORE INSERT ON public.tests
 FOR EACH ROW EXECUTE FUNCTION public.check_passing_marks();
DROP TRIGGER IF EXISTS check_changed_passing_marks ON public.tests;
CREATE TRIGGER check_changed_passing_marks BEFORE UPDATE ON public.tests
 FOR EACH ROW WHEN (NEW.passing_marks IS DISTINCT FROM OLD.passing_marks OR NEW.total_marks IS DISTINCT FROM OLD.total_marks)
 EXECUTE FUNCTION public.check_passing_marks();

-- Families cannot read staff profiles, so the announcement carries its author's name. The caller never chooses it.
ALTER TABLE public.announcements ADD COLUMN IF NOT EXISTS author_name text;
CREATE OR REPLACE FUNCTION public.set_announcement_author() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
 NEW.author_name := public.person_name(NEW.created_by);
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS set_announcement_author ON public.announcements;
CREATE TRIGGER set_announcement_author BEFORE INSERT OR UPDATE ON public.announcements
 FOR EACH ROW EXECUTE FUNCTION public.set_announcement_author();
REVOKE EXECUTE ON FUNCTION public.set_announcement_author(), public.check_passing_marks() FROM PUBLIC, anon, authenticated;
ALTER TABLE public.announcements DISABLE TRIGGER update_announcements_updated_at;
UPDATE public.announcements SET author_name = public.person_name(created_by) WHERE author_name IS NULL;
ALTER TABLE public.announcements ENABLE TRIGGER update_announcements_updated_at;
