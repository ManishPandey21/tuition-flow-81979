-- Add explicit deny policy for unauthenticated users on students table
-- This prevents any public/anonymous access to sensitive student data

CREATE POLICY "Deny public access to students"
ON public.students
FOR ALL
TO anon
USING (false);

-- Add the same protection to parents table
CREATE POLICY "Deny public access to parents"
ON public.parents
FOR ALL
TO anon
USING (false);

-- Add protection to profiles table
CREATE POLICY "Deny public access to profiles"
ON public.profiles
FOR ALL
TO anon
USING (false);