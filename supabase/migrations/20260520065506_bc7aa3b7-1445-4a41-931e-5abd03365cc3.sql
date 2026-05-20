
-- ===== Storage: assignment-files =====
DROP POLICY IF EXISTS "Users can view assignment files" ON storage.objects;
CREATE POLICY "Authorized users can view assignment files"
ON storage.objects FOR SELECT TO authenticated
USING (
  bucket_id = 'assignment-files' AND (
    public.has_role(auth.uid(), 'admin') OR
    public.has_role(auth.uid(), 'teacher') OR
    EXISTS (
      SELECT 1 FROM public.assignment_attachments aa
      JOIN public.assignment_students asg ON asg.assignment_id = aa.assignment_id
      JOIN public.students s ON s.id = asg.student_id
      WHERE aa.file_path = storage.objects.name AND s.user_id = auth.uid()
    ) OR
    EXISTS (
      SELECT 1 FROM public.assignment_attachments aa
      JOIN public.assignment_students asg ON asg.assignment_id = aa.assignment_id
      JOIN public.parents p ON p.student_id = asg.student_id
      WHERE aa.file_path = storage.objects.name AND p.user_id = auth.uid()
    ) OR
    EXISTS (
      SELECT 1 FROM public.assignment_submissions sub
      JOIN public.students s ON s.id = sub.student_id
      WHERE sub.submission_text = storage.objects.name AND s.user_id = auth.uid()
    )
  )
);

-- ===== Storage: message-files =====
DROP POLICY IF EXISTS "Users can view message files in their conversations" ON storage.objects;
CREATE POLICY "Conversation participants can view message files"
ON storage.objects FOR SELECT TO authenticated
USING (
  bucket_id = 'message-files' AND (
    public.has_role(auth.uid(), 'admin') OR
    EXISTS (
      SELECT 1
      FROM public.message_attachments ma
      JOIN public.messages m ON m.id = ma.message_id
      JOIN public.conversation_participants cp ON cp.conversation_id = m.conversation_id
      WHERE ma.file_path = storage.objects.name AND cp.user_id = auth.uid()
    )
  )
);

-- ===== Storage: report-cards =====
DROP POLICY IF EXISTS "Authenticated users can view report cards" ON storage.objects;
CREATE POLICY "Authorized users can view report cards"
ON storage.objects FOR SELECT TO authenticated
USING (
  bucket_id = 'report-cards' AND (
    public.has_role(auth.uid(), 'admin') OR
    EXISTS (
      SELECT 1 FROM public.report_cards rc
      JOIN public.students s ON s.id = rc.student_id
      WHERE rc.file_path = storage.objects.name AND s.user_id = auth.uid()
    ) OR
    EXISTS (
      SELECT 1 FROM public.report_cards rc
      JOIN public.parents p ON p.student_id = rc.student_id
      WHERE rc.file_path = storage.objects.name AND p.user_id = auth.uid()
    ) OR
    EXISTS (
      SELECT 1 FROM public.report_cards rc
      WHERE rc.file_path = storage.objects.name
        AND public.teacher_has_students_in_class(auth.uid(), rc.student_id)
    )
  )
);

-- ===== Storage: profile-photos =====
DROP POLICY IF EXISTS "Anyone can view profile photos" ON storage.objects;
CREATE POLICY "Authenticated users can view profile photos"
ON storage.objects FOR SELECT TO authenticated
USING (bucket_id = 'profile-photos');

-- ===== notifications: restrict INSERT =====
DROP POLICY IF EXISTS "System can insert notifications" ON public.notifications;
CREATE POLICY "Users can insert their own notifications"
ON public.notifications FOR INSERT TO authenticated
WITH CHECK (
  auth.uid() = user_id OR public.has_role(auth.uid(), 'admin')
);

-- ===== email_tracking_events: restrict INSERT =====
DROP POLICY IF EXISTS "System can insert tracking events" ON public.email_tracking_events;
CREATE POLICY "Admins can insert tracking events"
ON public.email_tracking_events FOR INSERT TO authenticated
WITH CHECK (public.has_role(auth.uid(), 'admin'));

-- ===== Realtime messages: tighten to participants only =====
DROP POLICY IF EXISTS "Authenticated users can listen to their message channels" ON realtime.messages;
CREATE POLICY "Conversation participants can listen to message channels"
ON realtime.messages FOR SELECT TO authenticated
USING (
  public.has_role(auth.uid(), 'admin') OR
  EXISTS (
    SELECT 1 FROM public.conversation_participants cp
    WHERE cp.user_id = auth.uid()
      AND cp.conversation_id::text = realtime.topic()
  )
);
