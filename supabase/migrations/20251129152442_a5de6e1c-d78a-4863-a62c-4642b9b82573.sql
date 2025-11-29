-- Drop existing insert policy for student_registrations
DROP POLICY IF EXISTS "Anyone can create student registration" ON public.student_registrations;

-- Recreate the policy to allow anonymous users to insert student registrations
CREATE POLICY "Anyone can create student registration"
ON public.student_registrations
FOR INSERT
TO anon, authenticated
WITH CHECK (true);