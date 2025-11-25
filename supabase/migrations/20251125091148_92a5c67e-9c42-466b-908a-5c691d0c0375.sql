-- Remove password-related columns from student_registrations table
-- These are security risks and passwords should be generated on approval, not stored

ALTER TABLE public.student_registrations
DROP COLUMN IF EXISTS username,
DROP COLUMN IF EXISTS password,
DROP COLUMN IF EXISTS security_question,
DROP COLUMN IF EXISTS security_answer;

-- Add comment explaining the change
COMMENT ON TABLE public.student_registrations IS 'Student self-registration submissions pending admin approval. Passwords are generated upon approval for security.';