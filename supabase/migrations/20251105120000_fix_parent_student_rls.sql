-- Break recursive RLS checks between students and parents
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
    WHERE p.user_id = _user_id
      AND p.student_id = _student_id
  );
$$;

CREATE OR REPLACE FUNCTION public.teacher_has_parent_in_class(_user_id uuid, _parent_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.parents p
    JOIN public.students s ON s.id = p.student_id
    JOIN public.student_classes sc ON sc.student_id = s.id
    JOIN public.classes c ON c.id = sc.class_id
    JOIN public.teachers t ON t.id = c.teacher_id
    WHERE p.id = _parent_id
      AND t.user_id = _user_id
  );
$$;

DROP POLICY IF EXISTS "Parents can view their children's student data" ON public.students;
CREATE POLICY "Parents can view their children's student data"
ON public.students
FOR SELECT
USING (
  public.has_role(auth.uid(), 'admin'::app_role)
  OR public.parent_has_student(auth.uid(), id)
);

DROP POLICY IF EXISTS "Parents can view their own records" ON public.parents;
CREATE POLICY "Parents can view their own records"
ON public.parents
FOR SELECT
USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Teachers can view parents of their class students" ON public.parents;
CREATE POLICY "Teachers can view parents of their class students"
ON public.parents
FOR SELECT
USING (
  public.has_role(auth.uid(), 'admin'::app_role)
  OR (
    public.has_role(auth.uid(), 'teacher'::app_role)
    AND public.teacher_has_parent_in_class(auth.uid(), id)
  )
);
