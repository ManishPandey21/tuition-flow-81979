-- Preserve open registration while preventing applicants from pre-approving or verifying themselves.
ALTER POLICY "Anyone can create student registration" ON public.student_registrations
WITH CHECK (
  public.has_role(auth.uid(), 'admin'::public.app_role)
  OR (
    approval_status = 'pending'
    AND approved_by IS NULL
    AND approval_date IS NULL
    AND rejection_reason IS NULL
    AND student_email_verified IS FALSE
    AND parent_email_verified IS FALSE
    AND registration_source = 'self_signup'
  )
);

-- Keep existing personal and admin upload workflows; prevent uploads impersonating another owner.
ALTER POLICY "Authenticated users can upload profile photos" ON storage.objects TO authenticated
WITH CHECK (
  bucket_id = 'profile-photos'
  AND (owner_id = auth.uid()::text OR public.has_role(auth.uid(), 'admin'::public.app_role))
);

-- Direct links stay public; file enumeration and upsert lookup are for asset managers only.
ALTER POLICY "Authenticated users can view institute assets" ON storage.objects TO authenticated
USING (bucket_id = 'institute-assets' AND public.has_role(auth.uid(), 'admin'::public.app_role));
ALTER POLICY "Anyone can view institute assets" ON storage.objects TO authenticated
USING (bucket_id = 'institute-assets' AND public.has_role(auth.uid(), 'admin'::public.app_role));
ALTER POLICY "Public read access for institute assets" ON storage.objects TO authenticated
USING (bucket_id = 'institute-assets' AND public.has_role(auth.uid(), 'admin'::public.app_role));
ALTER POLICY "Anyone can view question images" ON storage.objects TO authenticated
USING (bucket_id = 'question-images' AND (
  public.has_role(auth.uid(), 'admin'::public.app_role)
  OR public.has_role(auth.uid(), 'teacher'::public.app_role)
));