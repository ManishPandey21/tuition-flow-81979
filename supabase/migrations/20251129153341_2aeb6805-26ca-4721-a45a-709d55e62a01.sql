-- Allow anonymous/self-registration users to upload profile photos under a restricted path
DO $$
BEGIN
  -- Create or replace policy for registration profile photos
  IF EXISTS (
    SELECT 1 FROM pg_policies 
    WHERE schemaname = 'storage' 
      AND tablename = 'objects' 
      AND policyname = 'Anyone can upload registration photos'
  ) THEN
    DROP POLICY "Anyone can upload registration photos" ON storage.objects;
  END IF;
END $$;

CREATE POLICY "Anyone can upload registration photos"
ON storage.objects
AS PERMISSIVE
FOR INSERT
TO public
WITH CHECK (
  bucket_id = 'profile-photos'
  AND name LIKE 'student-self/%'
);
