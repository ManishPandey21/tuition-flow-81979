-- Create a SECURITY DEFINER helper to avoid RLS recursion
CREATE OR REPLACE FUNCTION public.teacher_has_access_to_class(_user_id uuid, _class_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.classes c
    JOIN public.teachers t ON c.teacher_id = t.id
    WHERE c.id = _class_id
      AND t.user_id = _user_id
  );
$$;

-- Update classes policy to use the helper (prevents mutual recursion)
DROP POLICY IF EXISTS "Teachers can view their assigned classes" ON public.classes;
CREATE POLICY "Teachers can view their assigned classes"
  ON public.classes FOR SELECT
  USING (
    public.has_role(auth.uid(), 'admin'::app_role) OR
    (public.has_role(auth.uid(), 'teacher'::app_role) AND public.teacher_has_access_to_class(auth.uid(), id))
  );

-- Update student_classes policy to use the helper and break the cycle
DROP POLICY IF EXISTS "Teachers can view their class students" ON public.student_classes;
CREATE POLICY "Teachers can view their class students"
  ON public.student_classes FOR SELECT
  USING (
    public.has_role(auth.uid(), 'admin'::app_role) OR
    (public.has_role(auth.uid(), 'teacher'::app_role) AND public.teacher_has_access_to_class(auth.uid(), class_id))
  );