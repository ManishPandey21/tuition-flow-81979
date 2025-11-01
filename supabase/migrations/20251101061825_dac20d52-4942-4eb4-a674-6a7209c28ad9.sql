-- Allow parents to view their children's student records
CREATE POLICY "Parents can view their children's student data"
ON public.students
FOR SELECT
USING (
  id IN (
    SELECT student_id 
    FROM public.parents 
    WHERE user_id = auth.uid()
  )
);