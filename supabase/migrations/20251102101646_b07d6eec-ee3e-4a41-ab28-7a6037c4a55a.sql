-- Ensure parents -> students relationship exists and parents can read their children

-- 1) Enable RLS on students (idempotent)
ALTER TABLE public.students ENABLE ROW LEVEL SECURITY;

-- 2) Create a SELECT policy so parents can view their own children
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies 
    WHERE schemaname = 'public' AND tablename = 'students' AND policyname = 'Parents can view their children records'
  ) THEN
    CREATE POLICY "Parents can view their children records"
    ON public.students
    FOR SELECT
    USING (
      EXISTS (
        SELECT 1 
        FROM public.parents p 
        WHERE p.student_id = public.students.id 
          AND p.user_id = auth.uid()
      )
    );
  END IF;
END $$;

-- 3) Add a foreign key from parents.student_id -> students.id if missing (helps with data integrity and future nested selects)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 
    FROM information_schema.table_constraints tc
    WHERE tc.constraint_type = 'FOREIGN KEY'
      AND tc.table_schema = 'public'
      AND tc.table_name = 'parents'
      AND tc.constraint_name = 'parents_student_id_fkey'
  ) THEN
    ALTER TABLE public.parents
      ADD CONSTRAINT parents_student_id_fkey
      FOREIGN KEY (student_id)
      REFERENCES public.students(id)
      ON DELETE CASCADE;
  END IF;
END $$;