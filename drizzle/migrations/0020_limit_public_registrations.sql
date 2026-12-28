-- Public registration accepts anonymous requests and sends email, so the database caps how often it can be used.
-- Administrators and server functions are not limited.
CREATE TABLE public.registration_attempts (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 kind text NOT NULL CHECK (kind IN ('registration', 'photo')),
 network inet,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX registration_attempts_recent ON public.registration_attempts (kind, created_at);
ALTER TABLE public.registration_attempts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.registration_attempts FROM PUBLIC, anon, authenticated;
COMMENT ON TABLE public.registration_attempts IS 'Network addresses of recent public registrations, kept for one day to limit abuse.';

-- Counts one public attempt, or refuses it. Returns false when a limit is reached.
CREATE FUNCTION public.claim_registration_attempt(p_kind text, p_address text) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE source inet;
BEGIN
 BEGIN source := nullif(btrim(p_address), '')::inet; EXCEPTION WHEN invalid_text_representation THEN source := NULL; END;
 -- One IPv6 customer controls a whole /64.
 IF family(source) = 6 THEN source := network(set_masklen(source, 64)); END IF;
 PERFORM pg_advisory_xact_lock(hashtext('registration_attempts'));
 DELETE FROM public.registration_attempts WHERE created_at < now() - interval '1 day';
 IF (SELECT count(*) FROM public.registration_attempts WHERE kind = p_kind AND created_at > now() - interval '1 hour') >= 100
  OR (source IS NOT NULL AND (SELECT count(*) FROM public.registration_attempts
   WHERE kind = p_kind AND network = source AND created_at > now() - interval '1 hour') >= 10)
 THEN RETURN false; END IF;
 INSERT INTO public.registration_attempts (kind, network) VALUES (p_kind, source);
 RETURN true;
END; $$;
REVOKE ALL ON FUNCTION public.claim_registration_attempt(text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_registration_attempt(text, text) TO service_role;

-- Lets the new-registration alert to administrators be sent once per registration.
ALTER TABLE public.student_registrations ADD COLUMN admin_notified_at timestamptz;

CREATE FUNCTION public.limit_public_registrations() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE mail_address text;
BEGIN
 IF auth.role() IS NOT DISTINCT FROM 'service_role' OR coalesce(public.has_role(auth.uid(), 'admin'), false) THEN RETURN NEW; END IF;
 NEW.created_at := now(); NEW.admin_notified_at := NULL;
 -- Cloudflare sets cf-connecting-ip. The first x-forwarded-for entry can be chosen by the caller, so it is not used.
 IF NOT public.claim_registration_attempt('registration', nullif(current_setting('request.headers', true), '')::json ->> 'cf-connecting-ip') THEN
  RAISE EXCEPTION 'Too many registrations have been sent. Please try again in an hour, or contact the centre.' USING ERRCODE = 'PT429';
 END IF;
 -- Each registration emails both addresses. Four a day leaves room for siblings who share a parent.
 FOR mail_address IN SELECT DISTINCT lower(btrim(a)) FROM unnest(ARRAY[NEW.email, NEW.parent_email]) a WHERE btrim(a) <> '' LOOP
  IF (SELECT count(*) FROM public.student_registrations r WHERE r.created_at > now() - interval '1 day'
   AND (lower(btrim(r.email)) = mail_address OR lower(btrim(r.parent_email)) = mail_address)) >= 4 THEN
   RAISE EXCEPTION 'Too many registrations use the same email address. Please try again tomorrow, or contact the centre.' USING ERRCODE = 'PT429';
  END IF;
 END LOOP;
 RETURN NEW;
END; $$;
REVOKE ALL ON FUNCTION public.limit_public_registrations() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER limit_public_registrations BEFORE INSERT ON public.student_registrations
FOR EACH ROW EXECUTE FUNCTION public.limit_public_registrations();
CREATE INDEX IF NOT EXISTS student_registrations_created_at_idx ON public.student_registrations (created_at);
