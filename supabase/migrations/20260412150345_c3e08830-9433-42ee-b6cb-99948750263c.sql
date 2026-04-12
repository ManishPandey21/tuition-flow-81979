
-- Create security definer function to check assignment_students without RLS
CREATE OR REPLACE FUNCTION public.student_is_assigned_to_assignment(_student_id uuid, _assignment_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.assignment_students
    WHERE assignment_id = _assignment_id
    AND student_id = _student_id
  );
$$;

-- Drop and recreate the student SELECT policy on assignments
DROP POLICY IF EXISTS "Students can view published assignments for their class" ON public.assignments;

CREATE POLICY "Students can view published assignments for their class"
ON public.assignments
FOR SELECT
USING (
  status = 'published'::assignment_status
  AND EXISTS (
    SELECT 1
    FROM student_classes sc
    JOIN students s ON s.id = sc.student_id
    WHERE sc.class_id = assignments.class_id
    AND s.user_id = auth.uid()
    AND (
      assignments.assign_to = 'all'
      OR student_is_assigned_to_assignment(s.id, assignments.id)
    )
  )
);
