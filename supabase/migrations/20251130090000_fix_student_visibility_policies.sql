-- Ensure parents and teachers can access student records tied to them

-- Helper to check whether a parent is linked to a student
CREATE OR REPLACE FUNCTION public.parent_has_student(_user_id uuid, _student_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.parents p
    WHERE p.student_id = _student_id
      AND p.user_id = _user_id
  );
$$;

-- Refresh the teacher policy so it continues to allow admins and leverages the existing helper
DROP POLICY IF EXISTS "Teachers can view their class students" ON public.students;
CREATE POLICY "Teachers can view their class students"
  ON public.students FOR SELECT
  USING (
    public.has_role(auth.uid(), 'admin'::app_role)
    OR public.teacher_has_students_in_class(auth.uid(), id)
  );

-- Allow parents to read only the students that are linked to them
DROP POLICY IF EXISTS "Parents can view their children" ON public.students;
CREATE POLICY "Parents can view their children"
  ON public.students FOR SELECT
  USING (public.parent_has_student(auth.uid(), id));
