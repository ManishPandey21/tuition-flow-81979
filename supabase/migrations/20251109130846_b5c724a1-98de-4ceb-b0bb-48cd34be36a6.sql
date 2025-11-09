-- Fix RLS policies for tests table
-- Drop existing policies if any
DROP POLICY IF EXISTS "Admins can insert tests" ON public.tests;
DROP POLICY IF EXISTS "Teachers can insert tests" ON public.tests;
DROP POLICY IF EXISTS "Authenticated users can insert tests" ON public.tests;

-- Create comprehensive INSERT policy for tests
CREATE POLICY "Admins and teachers can insert tests"
ON public.tests
FOR INSERT
TO authenticated
WITH CHECK (
  has_role(auth.uid(), 'admin'::app_role) 
  OR has_role(auth.uid(), 'teacher'::app_role)
);

-- Fix RLS policies for questions table
-- Drop existing policies if any
DROP POLICY IF EXISTS "Admins can insert questions" ON public.questions;
DROP POLICY IF EXISTS "Teachers can insert questions" ON public.questions;
DROP POLICY IF EXISTS "Authenticated users can insert questions" ON public.questions;

-- Create comprehensive INSERT policy for questions
CREATE POLICY "Admins and teachers can insert questions"
ON public.questions
FOR INSERT
TO authenticated
WITH CHECK (
  has_role(auth.uid(), 'admin'::app_role) 
  OR has_role(auth.uid(), 'teacher'::app_role)
);

-- Also ensure UPDATE policies exist for both tables
DROP POLICY IF EXISTS "Admins and teachers can update tests" ON public.tests;
CREATE POLICY "Admins and teachers can update tests"
ON public.tests
FOR UPDATE
TO authenticated
USING (
  has_role(auth.uid(), 'admin'::app_role) 
  OR has_role(auth.uid(), 'teacher'::app_role)
);

DROP POLICY IF EXISTS "Admins and teachers can update questions" ON public.questions;
CREATE POLICY "Admins and teachers can update questions"
ON public.questions
FOR UPDATE
TO authenticated
USING (
  has_role(auth.uid(), 'admin'::app_role) 
  OR has_role(auth.uid(), 'teacher'::app_role)
);