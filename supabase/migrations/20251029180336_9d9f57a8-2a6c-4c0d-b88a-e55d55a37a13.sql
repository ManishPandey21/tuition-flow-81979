
-- Drop existing problematic policies
DROP POLICY IF EXISTS "Students can view their classes" ON public.classes;
DROP POLICY IF EXISTS "Students can view their own classes" ON public.student_classes;
DROP POLICY IF EXISTS "Teachers can view their class students" ON public.students;
DROP POLICY IF EXISTS "Teachers can view their class students" ON public.student_classes;

-- Create security definer functions to avoid RLS recursion
CREATE OR REPLACE FUNCTION public.student_has_access_to_class(user_id_param UUID, class_id_param UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1
    FROM student_classes sc
    JOIN students s ON s.id = sc.student_id
    WHERE sc.class_id = class_id_param
    AND s.user_id = user_id_param
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.teacher_has_students_in_class(user_id_param UUID, student_id_param UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1
    FROM student_classes sc
    JOIN classes c ON sc.class_id = c.id
    JOIN teachers t ON c.teacher_id = t.id
    WHERE sc.student_id = student_id_param
    AND t.user_id = user_id_param
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.student_assigned_to_class(user_id_param UUID, student_class_id UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1
    FROM student_classes sc
    JOIN students s ON s.id = sc.student_id
    WHERE sc.id = student_class_id
    AND s.user_id = user_id_param
  );
END;
$$;

-- Recreate policies using security definer functions
CREATE POLICY "Students can view their classes"
ON public.classes
FOR SELECT
USING (
  student_has_access_to_class(auth.uid(), id)
);

CREATE POLICY "Students can view their own classes"
ON public.student_classes
FOR SELECT
USING (
  student_assigned_to_class(auth.uid(), id)
);

CREATE POLICY "Teachers can view their class students"
ON public.students
FOR SELECT
USING (
  has_role(auth.uid(), 'admin'::app_role) OR 
  (has_role(auth.uid(), 'teacher'::app_role) AND teacher_has_students_in_class(auth.uid(), id))
);

CREATE POLICY "Teachers can view their class students"
ON public.student_classes
FOR SELECT
USING (
  has_role(auth.uid(), 'admin'::app_role) OR 
  (has_role(auth.uid(), 'teacher'::app_role) AND teacher_has_access_to_class(auth.uid(), class_id))
);
