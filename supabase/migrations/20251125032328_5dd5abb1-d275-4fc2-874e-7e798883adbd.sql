-- Add missing columns to settings table for PDF customization
ALTER TABLE public.settings 
ADD COLUMN IF NOT EXISTS institute_name_color TEXT DEFAULT '#000000',
ADD COLUMN IF NOT EXISTS contact_info_color TEXT DEFAULT '#666666',
ADD COLUMN IF NOT EXISTS institute_name_font_size INTEGER DEFAULT 20,
ADD COLUMN IF NOT EXISTS contact_info_font_size INTEGER DEFAULT 12,
ADD COLUMN IF NOT EXISTS use_logo_in_watermark BOOLEAN DEFAULT false;

-- Add comments for documentation
COMMENT ON COLUMN public.settings.institute_name_color IS 'Hex color code for institute name in PDFs';
COMMENT ON COLUMN public.settings.contact_info_color IS 'Hex color code for contact information in PDFs';
COMMENT ON COLUMN public.settings.institute_name_font_size IS 'Font size for institute name in PDFs';
COMMENT ON COLUMN public.settings.contact_info_font_size IS 'Font size for contact information in PDFs';
COMMENT ON COLUMN public.settings.use_logo_in_watermark IS 'Whether to use logo as watermark instead of text';