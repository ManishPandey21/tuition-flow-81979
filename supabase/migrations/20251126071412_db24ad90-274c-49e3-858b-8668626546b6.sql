-- Add email verification columns to student_registrations table
ALTER TABLE student_registrations 
ADD COLUMN IF NOT EXISTS student_email_verified BOOLEAN DEFAULT false,
ADD COLUMN IF NOT EXISTS parent_email_verified BOOLEAN DEFAULT false,
ADD COLUMN IF NOT EXISTS student_verification_token TEXT,
ADD COLUMN IF NOT EXISTS parent_verification_token TEXT,
ADD COLUMN IF NOT EXISTS verification_sent_at TIMESTAMP WITH TIME ZONE;

-- Remove password-related columns that are security vulnerabilities
ALTER TABLE student_registrations 
DROP COLUMN IF EXISTS username,
DROP COLUMN IF EXISTS password,
DROP COLUMN IF EXISTS security_question,
DROP COLUMN IF EXISTS security_answer;

-- Create index for faster verification token lookups
CREATE INDEX IF NOT EXISTS idx_student_registrations_verification_tokens 
ON student_registrations(student_verification_token, parent_verification_token);