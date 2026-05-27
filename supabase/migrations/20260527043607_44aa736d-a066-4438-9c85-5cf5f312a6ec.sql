GRANT INSERT ON public.student_registrations TO anon;
GRANT SELECT, INSERT, UPDATE ON public.student_registrations TO authenticated;
GRANT ALL ON public.student_registrations TO service_role;