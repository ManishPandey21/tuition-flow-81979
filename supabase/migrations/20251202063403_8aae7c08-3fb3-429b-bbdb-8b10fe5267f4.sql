-- Drop the problematic policy that queries auth.users directly
DROP POLICY IF EXISTS "Users can view their own registration" ON public.student_registrations;

-- Recreate using auth.email() function which doesn't require direct table access
CREATE POLICY "Users can view their own registration" 
ON public.student_registrations 
FOR SELECT 
TO authenticated
USING (email = auth.email());