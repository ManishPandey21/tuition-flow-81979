-- Add user_id column to parents table to link auth accounts
ALTER TABLE parents ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE;

-- Create index for performance
CREATE INDEX IF NOT EXISTS idx_parents_user_id ON parents(user_id);

-- Drop the old RLS policy
DROP POLICY IF EXISTS "Parents can view their info" ON parents;

-- Create new RLS policy for parents to view their own records
CREATE POLICY "Parents can view their own records"
ON parents
FOR SELECT
TO authenticated
USING (auth.uid() = user_id);

-- Admins policy remains the same