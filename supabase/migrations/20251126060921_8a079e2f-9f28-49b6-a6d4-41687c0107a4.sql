-- Make institute-assets bucket public for logo access
UPDATE storage.buckets 
SET public = true 
WHERE name = 'institute-assets';

-- Create policy to allow public read access to institute assets
CREATE POLICY "Public read access for institute assets"
ON storage.objects FOR SELECT
USING (bucket_id = 'institute-assets');