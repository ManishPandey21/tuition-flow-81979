-- One place for alerts: a bell for everyone, and emails that each person can choose.
-- Emails stay off until an administrator switches them on in Settings.

ALTER TABLE public.notifications
 ADD COLUMN IF NOT EXISTS student_id uuid REFERENCES public.students(id) ON DELETE CASCADE,
 ADD COLUMN IF NOT EXISTS link text,
 ADD COLUMN IF NOT EXISTS dedupe_key text,
 ADD COLUMN IF NOT EXISTS email_status text NOT NULL DEFAULT 'none' CHECK (email_status IN ('none', 'waiting', 'sending', 'sent', 'failed')),
 ADD COLUMN IF NOT EXISTS email_after timestamptz,
 ADD COLUMN IF NOT EXISTS email_attempts integer NOT NULL DEFAULT 0;
UPDATE public.notifications SET is_read = false WHERE is_read IS NULL;
ALTER TABLE public.notifications ALTER COLUMN is_read SET NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS notifications_once ON public.notifications (user_id, dedupe_key);
CREATE INDEX IF NOT EXISTS notifications_unread ON public.notifications (user_id) WHERE NOT is_read;
CREATE INDEX IF NOT EXISTS notifications_emails ON public.notifications (email_after) WHERE email_status IN ('waiting', 'sending');

-- Alerts are written by the database only. People may only mark their own as read.
DROP POLICY IF EXISTS "Users can insert their own notifications" ON public.notifications;
DROP POLICY IF EXISTS "Admins can manage all notifications" ON public.notifications;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.notifications FROM anon, authenticated;
GRANT SELECT ON public.notifications TO authenticated;
GRANT UPDATE (is_read) ON public.notifications TO authenticated;

CREATE TABLE IF NOT EXISTS public.alert_settings (
 id boolean PRIMARY KEY DEFAULT true CHECK (id),
 emails_on boolean NOT NULL DEFAULT false
);
ALTER TABLE public.alert_settings ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.alert_settings FROM PUBLIC, anon, authenticated;
GRANT SELECT, UPDATE ON public.alert_settings TO authenticated;
GRANT ALL ON public.alert_settings TO service_role;
CREATE POLICY "Everyone can see whether alert emails are on" ON public.alert_settings FOR SELECT TO authenticated USING (true);
CREATE POLICY "Admins can switch alert emails" ON public.alert_settings FOR UPDATE TO authenticated USING (has_role(auth.uid(), 'admin')) WITH CHECK (has_role(auth.uid(), 'admin'));
INSERT INTO public.alert_settings DEFAULT VALUES ON CONFLICT DO NOTHING;

-- A row is kept only for a choice that someone made; otherwise the default below applies.
CREATE TABLE IF NOT EXISTS public.alert_choices (
 user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE DEFAULT auth.uid(),
 type text NOT NULL,
 email boolean NOT NULL,
 PRIMARY KEY (user_id, type)
);
ALTER TABLE public.alert_choices ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.alert_choices FROM PUBLIC, anon;
CREATE POLICY "People manage their own alert choices" ON public.alert_choices TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

CREATE OR REPLACE FUNCTION public.alert_types() RETURNS TABLE (type text, email_default boolean)
LANGUAGE sql IMMUTABLE SET search_path = public AS $$
 VALUES ('absence', true), ('fee', true), ('result', true), ('homework', false), ('announcement', false), ('message', false)
$$;

CREATE OR REPLACE FUNCTION public.my_alert_choices() RETURNS TABLE (type text, email boolean)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = public AS $$
 SELECT t.type, coalesce(c.email, t.email_default) FROM alert_types() t LEFT JOIN alert_choices c ON c.type = t.type AND c.user_id = auth.uid()
$$;

-- Adds one alert. The same key is never added twice for one person, unless p_again brings it back to the top.
-- An alert must never stop the attendance, payment or marks that caused it from being saved.
CREATE OR REPLACE FUNCTION public.notify_user(p_user uuid, p_type text, p_title text, p_message text, p_link text, p_key text,
 p_student uuid DEFAULT NULL, p_email boolean DEFAULT true, p_delay interval DEFAULT '0', p_again boolean DEFAULT false) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
 wants_email boolean := p_email AND (SELECT emails_on FROM alert_settings)
  AND (SELECT coalesce(c.email, t.email_default) FROM alert_types() t LEFT JOIN alert_choices c ON c.type = t.type AND c.user_id = p_user WHERE t.type = p_type);
BEGIN
 IF p_user IS NULL THEN RETURN; END IF;
 INSERT INTO notifications AS n (user_id, type, title, message, link, dedupe_key, student_id, email_status, email_after)
 VALUES (p_user, p_type, p_title, p_message, p_link, p_key, p_student, CASE WHEN wants_email THEN 'waiting' ELSE 'none' END, CASE WHEN wants_email THEN now() + p_delay END)
 ON CONFLICT (user_id, dedupe_key) DO UPDATE SET is_read = false, created_at = now(), title = excluded.title, message = excluded.message,
  -- One email until the person has looked, however many times it comes back.
  email_status = CASE WHEN n.is_read THEN excluded.email_status ELSE n.email_status END,
  email_after = CASE WHEN n.is_read THEN excluded.email_after ELSE n.email_after END,
  email_attempts = CASE WHEN n.is_read THEN 0 ELSE n.email_attempts END
  WHERE p_again;
EXCEPTION WHEN OTHERS THEN RAISE WARNING 'Alert not added: %', SQLERRM;
END $$;

-- Tells a student's parents, and the student when p_student_message is given.
CREATE OR REPLACE FUNCTION public.notify_family(p_student uuid, p_type text, p_title text, p_message text, p_link text, p_key text,
 p_student_message text DEFAULT NULL, p_student_link text DEFAULT NULL, p_email boolean DEFAULT true, p_delay interval DEFAULT '0') RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE child students; parent uuid;
BEGIN
 SELECT * INTO child FROM students WHERE id = p_student AND enrollment_status = 'active';
 IF NOT FOUND THEN RETURN; END IF;
 FOR parent IN SELECT DISTINCT user_id FROM parents WHERE student_id = p_student AND user_id IS NOT NULL LOOP
  PERFORM notify_user(parent, p_type, p_title, p_message, p_link, p_key || ':' || p_student, p_student, p_email, p_delay);
 END LOOP;
 IF p_student_message IS NOT NULL THEN
  PERFORM notify_user(child.user_id, p_type, p_title, p_student_message, p_student_link, p_key || ':' || p_student, p_student, p_email, p_delay);
 END IF;
EXCEPTION WHEN OTHERS THEN RAISE WARNING 'Alert not added: %', SQLERRM;
END $$;

CREATE OR REPLACE FUNCTION public.rupees(p_amount numeric) RETURNS text
LANGUAGE sql IMMUTABLE SET search_path = public AS $$ SELECT '₹' || to_char(p_amount, 'FM99,99,99,99,990.00') $$;
CREATE OR REPLACE FUNCTION public.short_date(p_date date) RETURNS text
LANGUAGE sql IMMUTABLE SET search_path = public AS $$ SELECT to_char(p_date, 'FMDD Mon YYYY') $$;

-- Absence. The email waits half an hour, so a slip that is corrected at once reaches nobody.
CREATE OR REPLACE FUNCTION public.alert_absence() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
 key text := 'absence:' || NEW.class_id || ':' || NEW.attendance_date;
 child text; class_name text; told boolean;
BEGIN
 IF NEW.attendance_date < (now() AT TIME ZONE 'Asia/Kolkata')::date - 1 THEN RETURN NULL; END IF;
 IF TG_OP = 'UPDATE' AND OLD.status = NEW.status THEN RETURN NULL; END IF;
 SELECT full_name INTO child FROM students WHERE id = NEW.student_id;
 SELECT name INTO class_name FROM classes WHERE id = NEW.class_id;
 IF NEW.status = 'absent' THEN
  PERFORM notify_family(NEW.student_id, 'absence', child || ' was absent', child || ' was marked absent in ' || class_name || ' on ' || short_date(NEW.attendance_date) || '.',
   '/parent/attendance', key, p_delay := '30 minutes');
 ELSIF TG_OP = 'UPDATE' AND OLD.status = 'absent' THEN
  SELECT count(*) > 0 INTO told FROM notifications WHERE dedupe_key = key || ':' || NEW.student_id AND (email_status IN ('sending', 'sent') OR is_read);
  DELETE FROM notifications WHERE dedupe_key = key || ':' || NEW.student_id;
  IF told THEN
   PERFORM notify_family(NEW.student_id, 'absence', 'Attendance corrected for ' || child, child || ' is now marked ' || NEW.status || ' in ' || class_name || ' on ' || short_date(NEW.attendance_date) || '.',
    '/parent/attendance', 'corrected:' || NEW.class_id || ':' || NEW.attendance_date);
  END IF;
 END IF;
 RETURN NULL;
EXCEPTION WHEN OTHERS THEN RAISE WARNING 'Alert not added: %', SQLERRM; RETURN NULL;
END $$;
DROP TRIGGER IF EXISTS alert_absence ON public.attendance_records;
CREATE TRIGGER alert_absence AFTER INSERT OR UPDATE OF status ON public.attendance_records FOR EACH ROW EXECUTE FUNCTION public.alert_absence();

-- A final result, online or offline.
CREATE OR REPLACE FUNCTION public.alert_result() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE child students; test_title text; score text;
BEGIN
 SELECT * INTO child FROM students WHERE id = NEW.student_id;
 SELECT title INTO test_title FROM tests WHERE id = NEW.test_id;
 score := trim_scale(NEW.obtained_marks) || ' out of ' || NEW.total_marks;
 PERFORM notify_family(NEW.student_id, 'result', 'New result: ' || test_title, child.full_name || ' got ' || score || ' in ' || test_title || '.', '/parent/performance', 'result:' || NEW.test_id,
  -- A student who has just finished a test is looking at the result already.
  CASE WHEN child.user_id IS DISTINCT FROM auth.uid() THEN 'You got ' || score || ' in ' || test_title || '.' END, '/student/performance');
 RETURN NULL;
EXCEPTION WHEN OTHERS THEN RAISE WARNING 'Alert not added: %', SQLERRM; RETURN NULL;
END $$;
DROP TRIGGER IF EXISTS alert_result ON public.test_submissions;
CREATE TRIGGER alert_result AFTER UPDATE OF status ON public.test_submissions FOR EACH ROW
 WHEN (NEW.status = 'graded' AND OLD.status IS DISTINCT FROM NEW.status AND NEW.obtained_marks IS NOT NULL) EXECUTE FUNCTION public.alert_result();
DROP TRIGGER IF EXISTS alert_offline_result ON public.offline_test_scores;
CREATE TRIGGER alert_offline_result AFTER INSERT ON public.offline_test_scores FOR EACH ROW EXECUTE FUNCTION public.alert_result();

CREATE OR REPLACE FUNCTION public.alert_marked_homework() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE child text; homework assignments; score text;
BEGIN
 SELECT full_name INTO child FROM students WHERE id = NEW.student_id;
 SELECT * INTO homework FROM assignments WHERE id = NEW.assignment_id;
 score := CASE WHEN NEW.marks_obtained IS NOT NULL THEN ': ' || trim_scale(NEW.marks_obtained) || coalesce(' out of ' || homework.total_marks, ' marks') ELSE '' END;
 PERFORM notify_family(NEW.student_id, 'homework', 'Homework marked: ' || homework.title, child || '''s ' || homework.subject || ' homework has been marked' || score || '.', '/parent/homework', 'marked:' || NEW.assignment_id,
  'Your ' || homework.subject || ' homework has been marked' || score || '.', '/student/assignments');
 RETURN NULL;
EXCEPTION WHEN OTHERS THEN RAISE WARNING 'Alert not added: %', SQLERRM; RETURN NULL;
END $$;
DROP TRIGGER IF EXISTS alert_marked_homework ON public.assignment_submissions;
CREATE TRIGGER alert_marked_homework AFTER UPDATE OF status ON public.assignment_submissions FOR EACH ROW
 WHEN (NEW.status = 'graded' AND OLD.status IS DISTINCT FROM NEW.status) EXECUTE FUNCTION public.alert_marked_homework();

-- New charges and payments show on the bell only; the emails about money are the reminders below.
CREATE OR REPLACE FUNCTION public.alert_money() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE child text;
BEGIN
 SELECT full_name INTO child FROM students WHERE id = NEW.student_id;
 IF TG_TABLE_NAME = 'student_fees' THEN
  PERFORM notify_family(NEW.student_id, 'fee', 'New fee for ' || child, rupees(NEW.final_amount) || ' is due by ' || short_date(NEW.due_date) || '.', '/parent/fees', 'charge:' || NEW.id, p_email := false);
 ELSIF NEW.amount > 0 THEN
  PERFORM notify_family(NEW.student_id, 'fee', 'Payment received for ' || child, rupees(NEW.amount + coalesce(NEW.late_fee, 0)) || ' received. Receipt ' || NEW.receipt_number || '.', '/parent/fees', 'payment:' || NEW.id, p_email := false);
 ELSE
  PERFORM notify_family(NEW.student_id, 'fee', 'Refund for ' || child, rupees(-NEW.amount) || ' has been refunded.', '/parent/fees', 'payment:' || NEW.id, p_email := false);
 END IF;
 RETURN NULL;
EXCEPTION WHEN OTHERS THEN RAISE WARNING 'Alert not added: %', SQLERRM; RETURN NULL;
END $$;
DROP TRIGGER IF EXISTS alert_new_charge ON public.student_fees;
CREATE TRIGGER alert_new_charge AFTER INSERT ON public.student_fees FOR EACH ROW WHEN (NEW.final_amount > 0) EXECUTE FUNCTION public.alert_money();
DROP TRIGGER IF EXISTS alert_payment ON public.fee_payments;
CREATE TRIGGER alert_payment AFTER INSERT ON public.fee_payments FOR EACH ROW EXECUTE FUNCTION public.alert_money();

-- The words of a private message stay out of the alert and the email.
CREATE OR REPLACE FUNCTION public.alert_message() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE sender text := (SELECT full_name FROM profiles WHERE id = NEW.sender_id); person uuid;
BEGIN
 FOR person IN SELECT user_id FROM conversation_participants WHERE conversation_id = NEW.conversation_id AND user_id <> NEW.sender_id LOOP
  PERFORM notify_user(person, 'message', 'New message', coalesce(nullif(sender, ''), 'Someone') || ' sent you a message.', '/messages', 'message:' || NEW.conversation_id, p_delay := '10 minutes', p_again := true);
 END LOOP;
 RETURN NULL;
EXCEPTION WHEN OTHERS THEN RAISE WARNING 'Alert not added: %', SQLERRM; RETURN NULL;
END $$;
DROP TRIGGER IF EXISTS alert_message ON public.messages;
CREATE TRIGGER alert_message AFTER INSERT ON public.messages FOR EACH ROW EXECUTE FUNCTION public.alert_message();

-- Homework and announcements are announced once. Everything already visible today counts as announced.
ALTER TABLE public.assignments ADD COLUMN IF NOT EXISTS alerted_at timestamptz;
ALTER TABLE public.announcements ADD COLUMN IF NOT EXISTS alerted_at timestamptz;
UPDATE public.assignments SET alerted_at = now() WHERE alerted_at IS NULL AND status = 'published' AND coalesce(publish_at, assigned_date) <= now();
UPDATE public.announcements SET alerted_at = now() WHERE alerted_at IS NULL;

-- Runs every five minutes: releases homework and announcements, and reminds families about fees during the day.
CREATE OR REPLACE FUNCTION public.run_alerts() RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
 item record; person record;
 today date := (now() AT TIME ZONE 'Asia/Kolkata')::date;
 hour integer := extract(hour FROM now() AT TIME ZONE 'Asia/Kolkata');
BEGIN
 IF NOT pg_try_advisory_xact_lock(hashtext('run_alerts')) THEN RETURN; END IF;

 FOR item IN UPDATE assignments SET alerted_at = now() WHERE alerted_at IS NULL AND status = 'published' AND coalesce(publish_at, assigned_date) <= now() RETURNING * LOOP
  CONTINUE WHEN item.due_date < now() OR item.class_id IS NULL;
  FOR person IN SELECT s.id, s.full_name FROM student_classes sc JOIN students s ON s.id = sc.student_id
   WHERE sc.class_id = item.class_id AND (item.assign_to = 'all' OR student_is_assigned_to_assignment(s.id, item.id)) LOOP
   PERFORM notify_family(person.id, 'homework', 'New homework: ' || item.title, person.full_name || ' has ' || item.subject || ' homework due on ' || short_date((item.due_date AT TIME ZONE 'Asia/Kolkata')::date) || '.', '/parent/homework', 'homework:' || item.id,
    'Your ' || item.subject || ' homework is due on ' || short_date((item.due_date AT TIME ZONE 'Asia/Kolkata')::date) || '.', '/student/assignments');
  END LOOP;
 END LOOP;

 FOR item IN UPDATE announcements SET alerted_at = now() WHERE alerted_at IS NULL RETURNING * LOOP
  CONTINUE WHEN item.expires_at <= now();
  FOR person IN SELECT DISTINCT r.user_id FROM user_roles r WHERE r.user_id <> item.created_by AND CASE item.audience
    WHEN 'all' THEN true
    WHEN 'students' THEN r.role = 'student' WHEN 'teachers' THEN r.role = 'teacher' WHEN 'parents' THEN r.role = 'parent'
    WHEN 'class' THEN EXISTS (SELECT 1 FROM student_classes sc JOIN students s ON s.id = sc.student_id LEFT JOIN parents p ON p.student_id = s.id WHERE sc.class_id = item.class_id AND r.user_id IN (s.user_id, p.user_id)) END LOOP
   PERFORM notify_user(person.user_id, 'announcement', item.title, left(item.content, 200) || CASE WHEN length(item.content) > 200 THEN '…' ELSE '' END, '/announcements', 'announcement:' || item.id);
  END LOOP;
 END LOOP;

 -- One reminder in the last three days before the due date, and one in the week after it.
 IF hour BETWEEN 9 AND 19 THEN
  FOR item IN SELECT f.id, f.student_id, f.due_date, s.full_name, fs.name AS plan, f.final_amount - coalesce((SELECT sum(p.amount) FROM fee_payments p WHERE p.student_fee_id = f.id), 0) AS owed
   FROM student_fees f JOIN students s ON s.id = f.student_id LEFT JOIN fee_structures fs ON fs.id = f.fee_structure_id WHERE f.due_date BETWEEN today - 7 AND today + 3 LOOP
   CONTINUE WHEN item.owed <= 0;
   PERFORM notify_family(item.student_id, 'fee', CASE WHEN item.due_date < today THEN 'Fee overdue for ' ELSE 'Fee due soon for ' END || item.full_name,
    rupees(item.owed) || ' for ' || coalesce(item.plan, 'fees') || CASE WHEN item.due_date < today THEN ' was due on ' ELSE ' is due on ' END || short_date(item.due_date) || '.',
    '/parent/fees', CASE WHEN item.due_date < today THEN 'late:' ELSE 'due:' END || item.id);
  END LOOP;
 END IF;

 DELETE FROM notifications WHERE created_at < now() - interval '1 year';
END $$;

-- Hands waiting emails to one sender. Someone who has already read the alert no longer needs the email.
CREATE OR REPLACE FUNCTION public.claim_alert_emails() RETURNS TABLE (id uuid, address text, person text, title text, message text, link text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
 UPDATE notifications n SET email_status = 'none' WHERE n.email_status = 'waiting' AND (n.is_read OR NOT (SELECT emails_on FROM alert_settings));
 -- A sender that stopped halfway leaves its emails here; they are tried again, three times at most.
 UPDATE notifications n SET email_status = 'failed' WHERE n.email_status = 'sending' AND n.email_attempts >= 3 AND n.email_after < now() - interval '15 minutes';
 RETURN QUERY
 WITH chosen AS (
  SELECT n.id FROM notifications n WHERE n.email_attempts < 3 AND ((n.email_status = 'waiting' AND n.email_after <= now()) OR (n.email_status = 'sending' AND n.email_after < now() - interval '15 minutes'))
  ORDER BY n.email_after LIMIT 200 FOR UPDATE SKIP LOCKED
 ), claimed AS (
  UPDATE notifications n SET email_status = 'sending', email_after = now(), email_attempts = n.email_attempts + 1 FROM chosen WHERE n.id = chosen.id RETURNING n.*
 )
 SELECT c.id, contact.address, contact.person, c.title, c.message, c.link FROM claimed c LEFT JOIN LATERAL (
  SELECT x.address, x.person FROM (
   SELECT 1 AS rank, coalesce(nullif(trim(p.notification_email), ''), nullif(trim(p.email), '')) AS address, p.full_name AS person FROM parents p WHERE p.user_id = c.user_id
   UNION ALL SELECT 2, coalesce(nullif(trim(s.notification_email), ''), nullif(trim(s.email), '')), s.full_name FROM students s WHERE s.user_id = c.user_id
   UNION ALL SELECT 3, t.email, t.full_name FROM teachers t WHERE t.user_id = c.user_id
   UNION ALL SELECT 4, u.email, NULL FROM auth.users u WHERE u.id = c.user_id AND has_role(u.id, 'admin')
  ) x -- Sign-in names made by the portal look like addresses but have no inbox.
  WHERE x.address IS NOT NULL AND (x.rank > 2 OR x.address !~* '@locuslearningcentre\.com$') ORDER BY x.rank LIMIT 1
 ) contact ON true ORDER BY contact.address, c.created_at;
END $$;

CREATE OR REPLACE FUNCTION public.finish_alert_emails(p_sent uuid[], p_retry uuid[], p_no_address uuid[]) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
 UPDATE notifications SET email_status = CASE
   WHEN id = ANY (p_sent) THEN 'sent' WHEN id = ANY (p_no_address) THEN 'none' WHEN email_attempts >= 3 THEN 'failed' ELSE 'waiting' END,
  email_after = CASE WHEN id = ANY (p_retry) THEN now() + interval '15 minutes' ELSE email_after END
 WHERE email_status = 'sending' AND id = ANY (p_sent || p_retry || p_no_address)
$$;

REVOKE ALL ON FUNCTION public.notify_user(uuid, text, text, text, text, text, uuid, boolean, interval, boolean), public.notify_family(uuid, text, text, text, text, text, text, text, boolean, interval),
 public.run_alerts(), public.claim_alert_emails(), public.finish_alert_emails(uuid[], uuid[], uuid[]),
 public.alert_absence(), public.alert_result(), public.alert_marked_homework(), public.alert_money(), public.alert_message() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_alert_emails(), public.finish_alert_emails(uuid[], uuid[], uuid[]) TO service_role;
REVOKE ALL ON FUNCTION public.my_alert_choices() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.my_alert_choices() TO authenticated;

DO $$
BEGIN
 IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
  PERFORM cron.schedule('run-alerts', '*/5 * * * *', 'SELECT public.run_alerts()');
  -- Emails go out between 07:00 and 21:00 in India.
  PERFORM cron.schedule('send-alert-emails', '2-59/5 * * * *', $job$SELECT public.call_job('send-alert-emails') WHERE extract(hour FROM now() AT TIME ZONE 'Asia/Kolkata') BETWEEN 7 AND 20
   AND EXISTS (SELECT 1 FROM public.notifications WHERE email_status IN ('waiting', 'sending') AND email_after <= now())$job$);
 END IF;
END $$;
