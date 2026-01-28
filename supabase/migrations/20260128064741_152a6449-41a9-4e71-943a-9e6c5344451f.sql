-- Add columns for light logo, dark logo, and favicon URLs
ALTER TABLE public.settings 
ADD COLUMN IF NOT EXISTS logo_light_url text,
ADD COLUMN IF NOT EXISTS logo_dark_url text,
ADD COLUMN IF NOT EXISTS favicon_url text;

-- Migrate existing logo_url to logo_light_url if it exists
UPDATE public.settings 
SET logo_light_url = logo_url 
WHERE logo_url IS NOT NULL AND logo_light_url IS NULL;