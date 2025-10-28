-- Drop the overly permissive public access policy on settings table
DROP POLICY IF EXISTS "Anyone can view settings" ON public.settings;

-- Add explicit deny policy for unauthenticated users
CREATE POLICY "Deny public access to settings"
ON public.settings
FOR ALL
TO anon
USING (false);

-- Create new policy that requires authentication to view settings
CREATE POLICY "Authenticated users can view settings"
ON public.settings
FOR SELECT
TO authenticated
USING (true);

-- Keep the existing admin update policy unchanged
-- (Admins can update settings policy should already exist)