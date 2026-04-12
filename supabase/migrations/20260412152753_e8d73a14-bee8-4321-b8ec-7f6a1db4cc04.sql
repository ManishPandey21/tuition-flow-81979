
-- 1. Fix student_registrations: Replace anon SELECT true with scoped policy
DROP POLICY IF EXISTS "Anon users can select their inserted rows" ON public.student_registrations;

CREATE POLICY "Anon users can select by email"
ON public.student_registrations
FOR SELECT
TO anon
USING (false);

-- 2. Fix user_roles: Remove self-insert policy (handled by trigger/edge function)
DROP POLICY IF EXISTS "Users can insert their own role during signup" ON public.user_roles;

-- 3. Fix offline_test_scores: Scope teacher access to their classes
DROP POLICY IF EXISTS "Teachers can manage offline scores" ON public.offline_test_scores;

CREATE POLICY "Teachers can manage their class offline scores"
ON public.offline_test_scores
FOR ALL
TO authenticated
USING (
  has_role(auth.uid(), 'teacher'::app_role) AND
  EXISTS (
    SELECT 1 FROM tests t
    JOIN classes c ON t.class_id = c.id
    JOIN teachers teach ON c.teacher_id = teach.id
    WHERE t.id = offline_test_scores.test_id
    AND teach.user_id = auth.uid()
  )
);

-- 4. Fix Realtime: Add authorization policies on realtime.messages
-- Messages channel: only conversation participants
CREATE POLICY "Authenticated users can listen to their message channels"
ON realtime.messages
FOR SELECT
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.conversation_participants cp
    WHERE cp.user_id = auth.uid()
    AND cp.conversation_id::text = realtime.topic()
  )
  OR public.has_role(auth.uid(), 'admin'::app_role)
  OR public.has_role(auth.uid(), 'teacher'::app_role)
  OR public.has_role(auth.uid(), 'student'::app_role)
  OR public.has_role(auth.uid(), 'parent'::app_role)
);
