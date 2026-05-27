
-- 1. Drop self-read on student_registrations (exposes verification tokens)
DROP POLICY IF EXISTS "Users can view their own registration" ON public.student_registrations;

-- 2. Tighten notifications INSERT: user can only insert notifications for themselves.
--    Admin/system notifications must go through service-role edge functions.
DROP POLICY IF EXISTS "Users can insert their own notifications" ON public.notifications;
CREATE POLICY "Users can insert their own notifications"
ON public.notifications
FOR INSERT
TO authenticated
WITH CHECK (auth.uid() = user_id);

-- 3. message-files storage: restrict INSERT to uploader's own folder ({uid}/...)
DROP POLICY IF EXISTS "Users can upload message files" ON storage.objects;
CREATE POLICY "Users can upload message files"
ON storage.objects
FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'message-files'
  AND (auth.uid())::text = (storage.foldername(name))[1]
);

-- 4. message-files storage: DELETE only if the user is the sender of the message that owns the attachment
DROP POLICY IF EXISTS "Users can delete their own message files" ON storage.objects;
CREATE POLICY "Users can delete their own message files"
ON storage.objects
FOR DELETE
TO authenticated
USING (
  bucket_id = 'message-files'
  AND (
    has_role(auth.uid(), 'admin'::app_role)
    OR EXISTS (
      SELECT 1
      FROM public.message_attachments ma
      JOIN public.messages m ON m.id = ma.message_id
      WHERE ma.file_path = storage.objects.name
        AND m.sender_id = auth.uid()
    )
  )
);

-- 5. Realtime channel policy for announcements: only intended audience may subscribe
CREATE POLICY "Audience can subscribe to announcement channels"
ON realtime.messages
FOR SELECT
TO authenticated
USING (
  has_role(auth.uid(), 'admin'::app_role)
  OR EXISTS (
    SELECT 1
    FROM public.announcements a
    WHERE (a.id)::text = realtime.topic()
      AND ((a.expires_at IS NULL) OR (a.expires_at > now()))
      AND (
        a.audience = 'all'::announcement_audience
        OR (a.audience = 'students'::announcement_audience AND has_role(auth.uid(), 'student'::app_role))
        OR (a.audience = 'teachers'::announcement_audience AND has_role(auth.uid(), 'teacher'::app_role))
        OR (a.audience = 'parents'::announcement_audience AND has_role(auth.uid(), 'parent'::app_role))
        OR (
          a.audience = 'class'::announcement_audience
          AND EXISTS (
            SELECT 1
            FROM public.student_classes sc
            JOIN public.students s ON s.id = sc.student_id
            WHERE sc.class_id = a.class_id AND s.user_id = auth.uid()
          )
        )
      )
  )
);
