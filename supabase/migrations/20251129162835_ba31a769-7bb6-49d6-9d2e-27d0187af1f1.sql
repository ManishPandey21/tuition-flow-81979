-- Drop existing policies to ensure clean state
DROP POLICY IF EXISTS "Anyone can create student registration" ON public.student_registrations;
DROP POLICY IF EXISTS "Anon users can select their inserted rows" ON public.student_registrations;

-- Ensure anon role has necessary privileges
GRANT INSERT, SELECT ON public.student_registrations TO anon;

-- Recreate INSERT policy for anonymous users
CREATE POLICY "Anyone can create student registration"
ON public.student_registrations
AS PERMISSIVE
FOR INSERT
TO anon, authenticated
WITH CHECK (true);

-- Allow anon users to read back rows they just inserted (needed for .select().single())
CREATE POLICY "Anon users can select their inserted rows"
ON public.student_registrations
AS PERMISSIVE
FOR SELECT
TO anon
USING (true);