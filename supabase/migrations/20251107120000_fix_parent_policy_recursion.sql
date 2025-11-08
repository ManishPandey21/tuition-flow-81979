-- Break remaining recursion when parent policies resolve teacher access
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
    JOIN public.student_classes sc ON sc.student_id = p.student_id
    JOIN public.classes c ON c.id = sc.class_id
    JOIN public.teachers t ON t.id = c.teacher_id
    WHERE p.id = _parent_id
      AND t.user_id = _user_id
  );
$$;
