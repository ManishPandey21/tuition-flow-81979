-- WhatsApp alerts for parents, beside the bell and the alert emails.
-- Nothing is sent until an administrator switches them on and a parent agrees for their own number.

ALTER TABLE public.alert_settings ADD COLUMN IF NOT EXISTS phone_on boolean NOT NULL DEFAULT false;
-- The phone switch is turned only by the whatsapp-settings function, which checks the connection first.
REVOKE UPDATE ON public.alert_settings FROM authenticated;
GRANT UPDATE (emails_on) ON public.alert_settings TO authenticated;

ALTER TABLE public.notifications
 ADD COLUMN IF NOT EXISTS phone_status text NOT NULL DEFAULT 'none' CHECK (phone_status IN ('none', 'waiting', 'sending', 'sent', 'delivered', 'failed')),
 ADD COLUMN IF NOT EXISTS phone_after timestamptz,
 ADD COLUMN IF NOT EXISTS phone_attempts integer NOT NULL DEFAULT 0,
 ADD COLUMN IF NOT EXISTS phone_message_id text,
 ADD COLUMN IF NOT EXISTS phone_error text;
CREATE INDEX IF NOT EXISTS notifications_phone ON public.notifications (phone_after) WHERE phone_status IN ('waiting', 'sending');
CREATE UNIQUE INDEX IF NOT EXISTS notifications_phone_message ON public.notifications (phone_message_id) WHERE phone_message_id IS NOT NULL;

-- The provider's keys. Only the server can read this table.
CREATE TABLE IF NOT EXISTS public.whatsapp_settings (
 id boolean PRIMARY KEY DEFAULT true CHECK (id),
 phone_number_id text NOT NULL,
 business_account_id text NOT NULL,
 encrypted_access_token text NOT NULL,
 encrypted_app_secret text NOT NULL,
 verify_token text NOT NULL,
 webhook_confirmed_at timestamptz,
 last_error text,
 last_error_at timestamptz,
 updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.whatsapp_settings ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.whatsapp_settings FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.whatsapp_settings TO service_role;

ALTER TABLE public.messaging_settings_test_limits DROP CONSTRAINT IF EXISTS messaging_settings_test_limits_kind_check;
ALTER TABLE public.messaging_settings_test_limits ADD CONSTRAINT messaging_settings_test_limits_kind_check CHECK (kind IN ('email', 'sms', 'whatsapp'));

-- A parent agrees for one number. If the number on their record changes, they are asked again.
CREATE TABLE IF NOT EXISTS public.phone_alert_consents (
 user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
 number text NOT NULL CHECK (number ~ '^\+[1-9][0-9]{9,14}$'),
 agreed_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.phone_alert_consents ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.phone_alert_consents FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.phone_alert_consents TO service_role;

-- An empty value means that the person has not chosen, so the default applies.
ALTER TABLE public.alert_choices ALTER COLUMN email DROP NOT NULL;
ALTER TABLE public.alert_choices ADD COLUMN IF NOT EXISTS phone boolean;

-- An empty phone default means that this type never goes to a phone.
DROP FUNCTION IF EXISTS public.my_alert_choices();
DROP FUNCTION IF EXISTS public.alert_types();
CREATE FUNCTION public.alert_types() RETURNS TABLE (type text, email_default boolean, phone_default boolean)
LANGUAGE sql IMMUTABLE SET search_path = public AS $$
 VALUES ('absence', true, true), ('fee', true, true), ('timetable', true, true), ('result', true, false),
  ('homework', false, NULL), ('event', false, NULL), ('announcement', false, NULL), ('message', false, NULL), ('library', false, NULL), ('doubt', false, NULL)
$$;
CREATE FUNCTION public.my_alert_choices() RETURNS TABLE (type text, email boolean, phone boolean)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = public AS $$
 SELECT t.type, coalesce(c.email, t.email_default), CASE WHEN t.phone_default IS NOT NULL THEN coalesce(c.phone, t.phone_default) END
 FROM alert_types() t LEFT JOIN alert_choices c ON c.type = t.type AND c.user_id = auth.uid()
$$;

-- The number on a parent's own record: the WhatsApp number, or else the phone number.
CREATE OR REPLACE FUNCTION public.parent_phone(p_user uuid) RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
 SELECT n.number FROM parents p CROSS JOIN LATERAL (VALUES (1, normalize_contact_phone(p.whatsapp_number)), (2, normalize_contact_phone(p.phone))) n(rank, number)
 WHERE p.user_id = p_user AND n.number ~ '^\+[1-9][0-9]{9,14}$' ORDER BY n.rank, p.created_at, p.id LIMIT 1
$$;

-- The number this person agreed to, while it is still the one on their record.
CREATE OR REPLACE FUNCTION public.agreed_phone(p_user uuid) RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
 SELECT number FROM phone_alert_consents WHERE user_id = p_user AND number = parent_phone(p_user)
$$;

CREATE OR REPLACE FUNCTION public.my_phone_alerts() RETURNS TABLE (available boolean, number text, agreed boolean)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
 SELECT (SELECT phone_on FROM alert_settings) AND has_role(auth.uid(), 'parent'), parent_phone(auth.uid()), agreed_phone(auth.uid()) IS NOT NULL
$$;

-- The parent sends back the number they were shown, so they never agree to one that changed meanwhile.
CREATE OR REPLACE FUNCTION public.set_phone_alerts(p_on boolean, p_number text DEFAULT NULL) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
 IF auth.uid() IS NULL OR NOT has_role(auth.uid(), 'parent') THEN RAISE EXCEPTION 'Only parents can choose WhatsApp alerts' USING ERRCODE = '42501'; END IF;
 IF NOT p_on THEN DELETE FROM phone_alert_consents WHERE user_id = auth.uid(); RETURN; END IF;
 IF p_number IS NULL OR p_number IS DISTINCT FROM parent_phone(auth.uid()) THEN RAISE EXCEPTION 'Your number has changed. Reload the page and check it.'; END IF;
 INSERT INTO phone_alert_consents (user_id, number) VALUES (auth.uid(), p_number)
 ON CONFLICT (user_id) DO UPDATE SET number = excluded.number, agreed_at = now();
END $$;

-- As before, with a phone message beside the email. p_email = false keeps an alert on the bell only.
CREATE OR REPLACE FUNCTION public.notify_user(p_user uuid, p_type text, p_title text, p_message text, p_link text, p_key text,
 p_student uuid DEFAULT NULL, p_email boolean DEFAULT true, p_delay interval DEFAULT '0', p_again boolean DEFAULT false) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
 wants_email boolean := p_email AND (SELECT emails_on FROM alert_settings)
  AND (SELECT coalesce(c.email, t.email_default) FROM alert_types() t LEFT JOIN alert_choices c ON c.type = t.type AND c.user_id = p_user WHERE t.type = p_type);
 wants_phone boolean := p_email AND (SELECT phone_on FROM alert_settings)
  AND (SELECT t.phone_default IS NOT NULL AND coalesce(c.phone, t.phone_default) FROM alert_types() t LEFT JOIN alert_choices c ON c.type = t.type AND c.user_id = p_user WHERE t.type = p_type)
  AND agreed_phone(p_user) IS NOT NULL;
BEGIN
 IF p_user IS NULL THEN RETURN; END IF;
 INSERT INTO notifications AS n (user_id, type, title, message, link, dedupe_key, student_id, email_status, email_after, phone_status, phone_after)
 VALUES (p_user, p_type, p_title, p_message, p_link, p_key, p_student, CASE WHEN wants_email THEN 'waiting' ELSE 'none' END, CASE WHEN wants_email THEN now() + p_delay END,
  CASE WHEN wants_phone THEN 'waiting' ELSE 'none' END, CASE WHEN wants_phone THEN now() + p_delay END)
 -- The types that come back (messages and doubts) never go to a phone, so only the email starts over.
 ON CONFLICT (user_id, dedupe_key) DO UPDATE SET is_read = false, created_at = now(), title = excluded.title, message = excluded.message,
  -- One email until the person has looked, however many times it comes back.
  email_status = CASE WHEN n.is_read THEN excluded.email_status ELSE n.email_status END,
  email_after = CASE WHEN n.is_read THEN excluded.email_after ELSE n.email_after END,
  email_attempts = CASE WHEN n.is_read THEN 0 ELSE n.email_attempts END
  WHERE p_again;
EXCEPTION WHEN OTHERS THEN RAISE WARNING 'Alert not added: %', SQLERRM;
END $$;

-- As before, but a parent told by WhatsApp also gets the correction.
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
  SELECT count(*) > 0 INTO told FROM notifications WHERE dedupe_key = key || ':' || NEW.student_id
   AND (email_status IN ('sending', 'sent') OR phone_status IN ('sending', 'sent', 'delivered') OR is_read);
  DELETE FROM notifications WHERE dedupe_key = key || ':' || NEW.student_id;
  IF told THEN
   PERFORM notify_family(NEW.student_id, 'absence', 'Attendance corrected for ' || child, child || ' is now marked ' || NEW.status || ' in ' || class_name || ' on ' || short_date(NEW.attendance_date) || '.',
    '/parent/attendance', 'corrected:' || NEW.class_id || ':' || NEW.attendance_date);
  END IF;
 END IF;
 RETURN NULL;
EXCEPTION WHEN OTHERS THEN RAISE WARNING 'Alert not added: %', SQLERRM; RETURN NULL;
END $$;

-- Hands waiting messages to one sender. The switch, the agreement and the choice are checked again here.
CREATE OR REPLACE FUNCTION public.claim_phone_alerts() RETURNS TABLE (id uuid, number text, type text, body text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
 UPDATE notifications n SET phone_status = 'none' WHERE n.phone_status = 'waiting' AND (n.is_read OR NOT (SELECT phone_on FROM alert_settings)
  -- Old news is not worth a message.
  OR n.created_at < now() - interval '1 day' OR agreed_phone(n.user_id) IS NULL
  OR EXISTS (SELECT 1 FROM alert_choices c WHERE c.user_id = n.user_id AND c.type = n.type AND c.phone = false));
 UPDATE notifications n SET phone_status = 'failed' WHERE n.phone_status = 'sending' AND n.phone_attempts >= 3 AND n.phone_after < now() - interval '15 minutes';
 RETURN QUERY
 WITH chosen AS (
  SELECT n.id FROM notifications n WHERE n.phone_attempts < 3 AND (SELECT phone_on FROM alert_settings) AND agreed_phone(n.user_id) IS NOT NULL
   AND ((n.phone_status = 'waiting' AND n.phone_after <= now()) OR (n.phone_status = 'sending' AND n.phone_after < now() - interval '15 minutes'))
  -- One run must fit in the time a function may take.
  ORDER BY n.phone_after LIMIT 50 FOR UPDATE SKIP LOCKED
 ), claimed AS (
  UPDATE notifications n SET phone_status = 'sending', phone_after = now(), phone_attempts = n.phone_attempts + 1 FROM chosen WHERE n.id = chosen.id RETURNING n.*
 )
 SELECT c.id, agreed_phone(c.user_id), c.type, CASE WHEN c.type IN ('fee', 'timetable') THEN c.title || '. ' || c.message ELSE c.message END
 FROM claimed c ORDER BY c.created_at;
END $$;

-- What became of one message: sent, retry (this message), hold (the account cannot send at all, so no attempt is used up) or failed.
CREATE OR REPLACE FUNCTION public.finish_phone_alert(p_id uuid, p_outcome text, p_message_id text DEFAULT NULL, p_error text DEFAULT NULL) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
 UPDATE notifications SET
  phone_status = CASE p_outcome WHEN 'sent' THEN 'sent' WHEN 'hold' THEN 'waiting' WHEN 'retry' THEN CASE WHEN phone_attempts >= 3 THEN 'failed' ELSE 'waiting' END ELSE 'failed' END,
  phone_after = CASE WHEN p_outcome IN ('hold', 'retry') THEN now() + interval '15 minutes' ELSE phone_after END,
  phone_attempts = phone_attempts - CASE WHEN p_outcome = 'hold' THEN 1 ELSE 0 END,
  phone_message_id = coalesce(p_message_id, phone_message_id), phone_error = p_error
 WHERE id = p_id AND phone_status = 'sending';
 IF p_outcome <> 'sent' AND p_error IS NOT NULL THEN UPDATE whatsapp_settings SET last_error = p_error, last_error_at = now(); END IF;
END $$;

-- Delivery news can repeat and arrive out of order; delivered is final.
CREATE OR REPLACE FUNCTION public.record_phone_delivery(p_message_id text, p_delivered boolean, p_error text DEFAULT NULL) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
 UPDATE notifications SET phone_status = CASE WHEN p_delivered THEN 'delivered' ELSE 'failed' END, phone_error = CASE WHEN p_delivered THEN NULL ELSE p_error END
 WHERE phone_message_id = p_message_id AND phone_status <> 'delivered'
$$;

CREATE OR REPLACE FUNCTION public.stop_phone_alerts(p_number text) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$ DELETE FROM phone_alert_consents WHERE number = p_number $$;

CREATE OR REPLACE FUNCTION public.phone_alert_counts() RETURNS TABLE (agreed bigint, sent bigint, delivered bigint, failed bigint)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
 SELECT (SELECT count(*) FROM phone_alert_consents c WHERE agreed_phone(c.user_id) IS NOT NULL),
  count(*) FILTER (WHERE phone_status IN ('sent', 'delivered')), count(*) FILTER (WHERE phone_status = 'delivered'), count(*) FILTER (WHERE phone_status = 'failed')
 FROM notifications WHERE created_at > now() - interval '30 days' AND phone_status <> 'none'
$$;

REVOKE ALL ON FUNCTION public.parent_phone(uuid), public.agreed_phone(uuid), public.claim_phone_alerts(), public.finish_phone_alert(uuid, text, text, text),
 public.record_phone_delivery(text, boolean, text), public.stop_phone_alerts(text), public.phone_alert_counts(), public.my_alert_choices(), public.my_phone_alerts(), public.set_phone_alerts(boolean, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_phone_alerts(), public.finish_phone_alert(uuid, text, text, text), public.record_phone_delivery(text, boolean, text),
 public.stop_phone_alerts(text), public.phone_alert_counts() TO service_role;
GRANT EXECUTE ON FUNCTION public.my_alert_choices(), public.my_phone_alerts(), public.set_phone_alerts(boolean, text) TO authenticated;

DO $$
BEGIN
 IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
  -- Messages go out between 07:00 and 21:00 in India, like the emails.
  PERFORM cron.schedule('send-phone-alerts', '3-59/5 * * * *', $job$SELECT public.call_job('send-phone-alerts') WHERE extract(hour FROM now() AT TIME ZONE 'Asia/Kolkata') BETWEEN 7 AND 20
   AND EXISTS (SELECT 1 FROM public.notifications WHERE phone_status IN ('waiting', 'sending') AND phone_after <= now())$job$);
 END IF;
END $$;
