-- Fix security warnings by setting search_path on functions
CREATE OR REPLACE FUNCTION public.generate_student_id()
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  new_id TEXT;
  max_num INTEGER;
BEGIN
  -- Get the maximum number from existing student IDs
  SELECT COALESCE(MAX(CAST(SUBSTRING(student_id FROM 4) AS INTEGER)), 0)
  INTO max_num
  FROM students
  WHERE student_id ~ '^STU[0-9]+$';
  
  -- Generate new ID
  new_id := 'STU' || LPAD((max_num + 1)::TEXT, 6, '0');
  
  RETURN new_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.set_student_id()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.student_id IS NULL THEN
    NEW.student_id := generate_student_id();
  END IF;
  RETURN NEW;
END;
$$;