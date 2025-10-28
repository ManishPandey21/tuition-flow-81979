-- Drop the existing policy for viewing announcements
DROP POLICY IF EXISTS "Users can view relevant announcements" ON announcements;

-- Create updated policy that includes admins
CREATE POLICY "Users can view relevant announcements" 
ON announcements 
FOR SELECT 
USING (
  -- Admins can see all announcements
  has_role(auth.uid(), 'admin'::app_role)
  OR
  -- Regular users can see non-expired announcements based on audience
  (
    ((expires_at IS NULL) OR (expires_at > now())) 
    AND (
      (audience = 'all'::announcement_audience) 
      OR ((audience = 'students'::announcement_audience) AND has_role(auth.uid(), 'student'::app_role)) 
      OR ((audience = 'teachers'::announcement_audience) AND has_role(auth.uid(), 'teacher'::app_role)) 
      OR ((audience = 'parents'::announcement_audience) AND has_role(auth.uid(), 'parent'::app_role))
      OR ((audience = 'class'::announcement_audience) AND (EXISTS ( 
        SELECT 1
        FROM student_classes sc
        JOIN students s ON s.id = sc.student_id
        WHERE sc.class_id = announcements.class_id AND s.user_id = auth.uid()
      )))
    )
  )
);