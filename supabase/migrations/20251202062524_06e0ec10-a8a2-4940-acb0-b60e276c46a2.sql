-- Drop existing SELECT policies on student_registrations
DROP POLICY IF EXISTS "Admins can view all registrations" ON public.student_registrations;
DROP POLICY IF EXISTS "Anon users can select their inserted rows" ON public.student_registrations;
DROP POLICY IF EXISTS "Users can view their own registration" ON public.student_registrations;

-- Recreate as PERMISSIVE policies (only one needs to pass)
CREATE POLICY "Admins can view all registrations" 
ON public.student_registrations 
FOR SELECT 
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM user_roles 
    WHERE user_roles.user_id = auth.uid() 
    AND user_roles.role = 'admin'::app_role
  )
);

CREATE POLICY "Users can view their own registration" 
ON public.student_registrations 
FOR SELECT 
TO authenticated
USING (email = (SELECT email FROM auth.users WHERE id = auth.uid())::text);

CREATE POLICY "Anon users can select their inserted rows" 
ON public.student_registrations 
FOR SELECT 
TO anon
USING (true);