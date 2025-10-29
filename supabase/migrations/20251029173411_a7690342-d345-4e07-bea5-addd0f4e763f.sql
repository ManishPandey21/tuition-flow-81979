-- Fix 1: Make storage buckets private
UPDATE storage.buckets 
SET public = false 
WHERE name IN ('profile-photos', 'institute-assets');

-- Drop existing storage policies if they exist
DROP POLICY IF EXISTS "Users can view their own profile photo" ON storage.objects;
DROP POLICY IF EXISTS "Users can upload their own profile photo" ON storage.objects;
DROP POLICY IF EXISTS "Users can update their own profile photo" ON storage.objects;
DROP POLICY IF EXISTS "Users can delete their own profile photo" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users can view institute assets" ON storage.objects;
DROP POLICY IF EXISTS "Admins can upload institute assets" ON storage.objects;
DROP POLICY IF EXISTS "Admins can update institute assets" ON storage.objects;
DROP POLICY IF EXISTS "Admins can delete institute assets" ON storage.objects;

-- Create storage policies for profile-photos
CREATE POLICY "Users can view their own profile photo"
ON storage.objects FOR SELECT
USING (
  bucket_id = 'profile-photos' 
  AND auth.uid()::text = (storage.foldername(name))[1]
);

CREATE POLICY "Users can upload their own profile photo"
ON storage.objects FOR INSERT
WITH CHECK (
  bucket_id = 'profile-photos' 
  AND auth.uid()::text = (storage.foldername(name))[1]
);

CREATE POLICY "Users can update their own profile photo"
ON storage.objects FOR UPDATE
USING (
  bucket_id = 'profile-photos' 
  AND auth.uid()::text = (storage.foldername(name))[1]
);

CREATE POLICY "Users can delete their own profile photo"
ON storage.objects FOR DELETE
USING (
  bucket_id = 'profile-photos' 
  AND auth.uid()::text = (storage.foldername(name))[1]
);

-- Create storage policies for institute-assets
CREATE POLICY "Authenticated users can view institute assets"
ON storage.objects FOR SELECT
USING (
  bucket_id = 'institute-assets' 
  AND auth.role() = 'authenticated'
);

CREATE POLICY "Admins can upload institute assets"
ON storage.objects FOR INSERT
WITH CHECK (
  bucket_id = 'institute-assets' 
  AND has_role(auth.uid(), 'admin')
);

CREATE POLICY "Admins can update institute assets"
ON storage.objects FOR UPDATE
USING (
  bucket_id = 'institute-assets' 
  AND has_role(auth.uid(), 'admin')
);

CREATE POLICY "Admins can delete institute assets"
ON storage.objects FOR DELETE
USING (
  bucket_id = 'institute-assets' 
  AND has_role(auth.uid(), 'admin')
);