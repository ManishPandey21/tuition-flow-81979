ALTER POLICY "Authorized users can view assignment files" ON storage.objects USING (
 bucket_id = 'assignment-files' AND (
 public.has_role(auth.uid(), 'admin') OR public.has_role(auth.uid(), 'teacher') OR
 EXISTS (SELECT 1 FROM public.assignment_attachments aa JOIN public.assignments a ON a.id=aa.assignment_id WHERE aa.file_path=objects.name) OR
 EXISTS (SELECT 1 FROM public.submission_attachments sa JOIN public.assignment_submissions sub ON sub.id=sa.submission_id JOIN public.students s ON s.id=sub.student_id WHERE sa.file_path=objects.name AND s.user_id=auth.uid()) OR
 EXISTS (SELECT 1 FROM public.assignment_attachments aa JOIN public.assignment_students asg ON asg.assignment_id=aa.assignment_id JOIN public.parents p ON p.student_id=asg.student_id WHERE aa.file_path=objects.name AND p.user_id=auth.uid())
 ));