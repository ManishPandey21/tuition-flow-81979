-- Add logo_url field to settings table
ALTER TABLE public.settings 
ADD COLUMN logo_url TEXT;

-- Create storage bucket for institute logo if not exists
INSERT INTO storage.buckets (id, name, public)
VALUES ('institute-assets', 'institute-assets', true)
ON CONFLICT (id) DO NOTHING;

-- RLS policies for institute-assets bucket
CREATE POLICY "Admins can upload institute assets"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'institute-assets' AND
  has_role(auth.uid(), 'admin'::app_role)
);

CREATE POLICY "Anyone can view institute assets"
ON storage.objects FOR SELECT
TO public
USING (bucket_id = 'institute-assets');

CREATE POLICY "Admins can update institute assets"
ON storage.objects FOR UPDATE
TO authenticated
USING (
  bucket_id = 'institute-assets' AND
  has_role(auth.uid(), 'admin'::app_role)
);

CREATE POLICY "Admins can delete institute assets"
ON storage.objects FOR DELETE
TO authenticated
USING (
  bucket_id = 'institute-assets' AND
  has_role(auth.uid(), 'admin'::app_role)
);