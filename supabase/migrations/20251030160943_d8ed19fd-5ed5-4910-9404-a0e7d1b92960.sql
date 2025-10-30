-- Add time columns to classes table
ALTER TABLE classes 
  ADD COLUMN start_time TIME,
  ADD COLUMN end_time TIME;

-- Create function to check for class time overlaps
CREATE OR REPLACE FUNCTION check_class_time_overlap(
  p_teacher_id UUID,
  p_start_time TIME,
  p_end_time TIME,
  p_weekdays TEXT[],
  p_class_id UUID DEFAULT NULL
) RETURNS TABLE(
  has_overlap BOOLEAN,
  conflicting_class_id UUID,
  conflicting_class_name TEXT,
  conflicting_start_time TIME,
  conflicting_end_time TIME,
  conflicting_weekdays TEXT[]
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    TRUE as has_overlap,
    c.id as conflicting_class_id,
    c.name as conflicting_class_name,
    c.start_time as conflicting_start_time,
    c.end_time as conflicting_end_time,
    c.weekdays as conflicting_weekdays
  FROM classes c
  WHERE c.teacher_id = p_teacher_id
    AND c.id != COALESCE(p_class_id, '00000000-0000-0000-0000-000000000000'::UUID)
    AND c.start_time IS NOT NULL
    AND c.end_time IS NOT NULL
    AND c.weekdays && p_weekdays  -- Array overlap operator
    AND (
      -- New class starts during existing class
      (p_start_time >= c.start_time AND p_start_time < c.end_time)
      OR
      -- New class ends during existing class
      (p_end_time > c.start_time AND p_end_time <= c.end_time)
      OR
      -- New class completely encompasses existing class
      (p_start_time <= c.start_time AND p_end_time >= c.end_time)
    )
  LIMIT 1;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;