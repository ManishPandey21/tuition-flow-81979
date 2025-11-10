-- Add contact information fields to settings table
ALTER TABLE settings 
ADD COLUMN IF NOT EXISTS contact_person TEXT,
ADD COLUMN IF NOT EXISTS phone_number TEXT,
ADD COLUMN IF NOT EXISTS watermark_text TEXT DEFAULT 'CONFIDENTIAL';