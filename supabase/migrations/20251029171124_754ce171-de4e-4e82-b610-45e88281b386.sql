-- Update RLS policies for teacher-class assignment

-- First, update the classes table policies to allow teachers to view only their assigned classes
DROP POLICY IF EXISTS "Teachers can view classes" ON public.classes;
CREATE POLICY "Teachers can view their assigned classes"
  ON public.classes FOR SELECT
  USING (
    has_role(auth.uid(), 'admin'::app_role) OR
    (has_role(auth.uid(), 'teacher'::app_role) AND EXISTS (
      SELECT 1 FROM teachers WHERE teachers.user_id = auth.uid() AND teachers.id = classes.teacher_id
    ))
  );

-- Update student_classes policies to allow teachers to view only their class students
DROP POLICY IF EXISTS "Teachers can view student classes" ON public.student_classes;
CREATE POLICY "Teachers can view their class students"
  ON public.student_classes FOR SELECT
  USING (
    has_role(auth.uid(), 'admin'::app_role) OR
    (has_role(auth.uid(), 'teacher'::app_role) AND EXISTS (
      SELECT 1 FROM classes 
      JOIN teachers ON classes.teacher_id = teachers.id
      WHERE classes.id = student_classes.class_id 
      AND teachers.user_id = auth.uid()
    ))
  );

-- Update students table policies to allow teachers to view only students in their classes
DROP POLICY IF EXISTS "Teachers can view students" ON public.students;
CREATE POLICY "Teachers can view their class students"
  ON public.students FOR SELECT
  USING (
    has_role(auth.uid(), 'admin'::app_role) OR
    (has_role(auth.uid(), 'teacher'::app_role) AND EXISTS (
      SELECT 1 FROM student_classes sc
      JOIN classes c ON sc.class_id = c.id
      JOIN teachers t ON c.teacher_id = t.id
      WHERE sc.student_id = students.id 
      AND t.user_id = auth.uid()
    ))
  );

-- Update parents table policies to allow teachers to view only parents of their class students
DROP POLICY IF EXISTS "Teachers can view parents" ON public.parents;
CREATE POLICY "Teachers can view parents of their class students"
  ON public.parents FOR SELECT
  USING (
    has_role(auth.uid(), 'admin'::app_role) OR
    (has_role(auth.uid(), 'teacher'::app_role) AND EXISTS (
      SELECT 1 FROM students s
      JOIN student_classes sc ON s.id = sc.student_id
      JOIN classes c ON sc.class_id = c.id
      JOIN teachers t ON c.teacher_id = t.id
      WHERE parents.student_id = s.id 
      AND t.user_id = auth.uid()
    ))
  );

-- Update announcements RLS to ensure teachers can only create announcements for their classes
DROP POLICY IF EXISTS "Teachers and admins can create announcements" ON public.announcements;
CREATE POLICY "Teachers can create announcements for their classes"
  ON public.announcements FOR INSERT
  WITH CHECK (
    has_role(auth.uid(), 'admin'::app_role) OR
    (has_role(auth.uid(), 'teacher'::app_role) AND (
      -- Can create general announcements to all teachers
      (audience IN ('all', 'teachers')) OR
      -- Can create class-specific announcements only for their classes
      (audience IN ('class', 'students', 'parents') AND EXISTS (
        SELECT 1 FROM classes 
        JOIN teachers ON classes.teacher_id = teachers.id
        WHERE teachers.user_id = auth.uid() 
        AND (announcements.class_id IS NULL OR classes.id = announcements.class_id)
      ))
    ))
  );

-- Update profiles table to allow teachers to view students and parents in their classes
DROP POLICY IF EXISTS "Users can view other profiles" ON public.profiles;
CREATE POLICY "Users can view relevant profiles"
  ON public.profiles FOR SELECT
  USING (
    auth.uid() = id OR  -- Own profile
    has_role(auth.uid(), 'admin'::app_role) OR  -- Admins see all
    -- Teachers can see profiles of students in their classes
    (has_role(auth.uid(), 'teacher'::app_role) AND EXISTS (
      SELECT 1 FROM students s
      JOIN student_classes sc ON s.id = sc.student_id
      JOIN classes c ON sc.class_id = c.id
      JOIN teachers t ON c.teacher_id = t.id
      WHERE s.user_id = profiles.id 
      AND t.user_id = auth.uid()
    )) OR
    -- Teachers can see profiles of parents of students in their classes
    (has_role(auth.uid(), 'teacher'::app_role) AND EXISTS (
      SELECT 1 FROM parents p
      JOIN students s ON p.student_id = s.id
      JOIN student_classes sc ON s.id = sc.student_id
      JOIN classes c ON sc.class_id = c.id
      JOIN teachers t ON c.teacher_id = t.id
      WHERE p.user_id = profiles.id 
      AND t.user_id = auth.uid()
    )) OR
    -- Students/parents can see teacher profiles
    EXISTS (
      SELECT 1 FROM teachers t
      JOIN classes c ON t.id = c.teacher_id
      JOIN student_classes sc ON c.id = sc.class_id
      JOIN students s ON sc.student_id = s.id
      WHERE t.user_id = profiles.id 
      AND s.user_id = auth.uid()
    )
  );