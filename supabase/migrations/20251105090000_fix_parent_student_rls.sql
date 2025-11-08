-- Break parent/student recursion in RLS policies and backfill missing parent links
BEGIN;

-- Backfill parent user links using email if the record was created before user_id existed
UPDATE public.parents p
SET user_id = u.id
FROM auth.users u
WHERE p.user_id IS NULL
  AND p.email IS NOT NULL
  AND u.email IS NOT NULL
  AND lower(u.email) = lower(p.email);

-- Ensure parents can only read their own rows without relying on student lookups
DROP POLICY IF EXISTS "Parents can view their info" ON public.parents;
DROP POLICY IF EXISTS "Parents can view their own records" ON public.parents;
CREATE POLICY "Parents can view their own records"
  ON public.parents
  FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

-- Allow parents to maintain their own contact record when permitted by business logic
DROP POLICY IF EXISTS "Parents can update their own records" ON public.parents;
CREATE POLICY "Parents can update their own records"
  ON public.parents
  FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Parents can insert their own records" ON public.parents;
CREATE POLICY "Parents can insert their own records"
  ON public.parents
  FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

COMMIT;
