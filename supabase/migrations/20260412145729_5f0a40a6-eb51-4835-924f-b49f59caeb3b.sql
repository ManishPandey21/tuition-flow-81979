
-- Add assign_to column to assignments
ALTER TABLE public.assignments ADD COLUMN assign_to TEXT NOT NULL DEFAULT 'all';

-- Create assignment_students table
CREATE TABLE public.assignment_students (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  assignment_id UUID NOT NULL REFERENCES public.assignments(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(assignment_id, student_id)
);

-- Enable RLS
ALTER TABLE public.assignment_students ENABLE ROW LEVEL SECURITY;

-- RLS: Admins can manage all
CREATE POLICY "Admins can manage assignment_students"
ON public.assignment_students
FOR ALL
USING (has_role(auth.uid(), 'admin'::app_role));

-- RLS: Teachers can manage for their own assignments
CREATE POLICY "Teachers can manage their assignment_students"
ON public.assignment_students
FOR ALL
USING (
  EXISTS (
    SELECT 1 FROM public.assignments
    WHERE assignments.id = assignment_students.assignment_id
    AND assignments.created_by = auth.uid()
  )
);

-- RLS: Students can view their own entries
CREATE POLICY "Students can view their assignment_students"
ON public.assignment_students
FOR SELECT
USING (
  EXISTS (
    SELECT 1 FROM public.students
    WHERE students.id = assignment_students.student_id
    AND students.user_id = auth.uid()
  )
);

-- Drop old student SELECT policy on assignments and recreate with assign_to logic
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
      OR EXISTS (
        SELECT 1 FROM public.assignment_students ast
        WHERE ast.assignment_id = assignments.id
        AND ast.student_id = s.id
      )
    )
  )
);
