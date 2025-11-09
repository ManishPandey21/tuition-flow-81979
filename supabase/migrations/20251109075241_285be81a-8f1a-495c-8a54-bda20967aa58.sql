-- Drop existing problematic policies
DROP POLICY IF EXISTS "Parents can view their children records" ON public.students;
DROP POLICY IF EXISTS "Parents can view their children's student data" ON public.students;
DROP POLICY IF EXISTS "Teachers can view parents of their class students" ON public.parents;

-- Create security definer function to check if a parent has access to a student
CREATE OR REPLACE FUNCTION public.parent_has_access_to_student(_user_id uuid, _student_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.parents
    WHERE user_id = _user_id
      AND student_id = _student_id
  );
$$;

-- Create security definer function to check if a teacher has access to a parent
CREATE OR REPLACE FUNCTION public.teacher_has_access_to_parent(_user_id uuid, _parent_student_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM student_classes sc
    JOIN classes c ON sc.class_id = c.id
    JOIN teachers t ON c.teacher_id = t.id
    WHERE sc.student_id = _parent_student_id
      AND t.user_id = _user_id
  );
$$;

-- Recreate students policies using the security definer function
CREATE POLICY "Parents can view their children records"
ON public.students
FOR SELECT
TO authenticated
USING (public.parent_has_access_to_student(auth.uid(), id));

-- Recreate parents policy using the security definer function
CREATE POLICY "Teachers can view parents of their class students"
ON public.parents
FOR SELECT
TO authenticated
USING (
  has_role(auth.uid(), 'admin'::app_role) 
  OR (has_role(auth.uid(), 'teacher'::app_role) AND public.teacher_has_access_to_parent(auth.uid(), student_id))
);