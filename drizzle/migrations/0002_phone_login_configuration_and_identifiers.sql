CREATE TABLE public.phone_login_settings (id boolean PRIMARY KEY DEFAULT true CHECK (id), enabled boolean NOT NULL DEFAULT false, account_sid text, verify_service_sid text, encrypted_auth_token text, updated_at timestamptz NOT NULL DEFAULT now());
GRANT ALL ON public.phone_login_settings TO service_role;
ALTER TABLE public.phone_login_settings ENABLE ROW LEVEL SECURITY;
CREATE TABLE public.phone_login_challenges (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), phone text NOT NULL, purpose text NOT NULL, owner_id uuid, ip_hash text NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), expires_at timestamptz NOT NULL DEFAULT (now() + interval '10 minutes'), attempts integer NOT NULL DEFAULT 0, verified boolean NOT NULL DEFAULT false, consumed boolean NOT NULL DEFAULT false);
GRANT ALL ON public.phone_login_challenges TO service_role;
ALTER TABLE public.phone_login_challenges ENABLE ROW LEVEL SECURITY;
CREATE INDEX phone_challenge_rate_idx ON public.phone_login_challenges(phone, created_at);
CREATE INDEX phone_challenge_ip_idx ON public.phone_login_challenges(ip_hash, created_at);
ALTER TABLE public.students ADD COLUMN login_email text, ADD COLUMN notification_email text;
ALTER TABLE public.parents ADD COLUMN login_email text, ADD COLUMN notification_email text;
CREATE UNIQUE INDEX students_login_email_unique ON public.students(lower(login_email));
CREATE UNIQUE INDEX parents_login_email_unique ON public.parents(lower(login_email));
CREATE OR REPLACE FUNCTION public.normalize_contact_phone(p text) RETURNS text LANGUAGE sql IMMUTABLE SET search_path = public AS $$ SELECT CASE WHEN length(regexp_replace(coalesce(p,''),'[^0-9]','','g')) = 10 THEN '+91' || regexp_replace(p,'[^0-9]','','g') WHEN p LIKE '+%' OR length(regexp_replace(coalesce(p,''),'[^0-9]','','g')) = 12 THEN '+' || regexp_replace(p,'[^0-9]','','g') ELSE '' END $$;
CREATE OR REPLACE FUNCTION public.set_contact_identity() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE base text; candidate text; child_name text; n integer := 1;
BEGIN
 IF TG_OP = 'UPDATE' THEN
  IF NEW.login_email IS DISTINCT FROM OLD.login_email AND auth.role() IS DISTINCT FROM 'service_role' AND NOT public.has_role(auth.uid(),'admin') THEN RAISE EXCEPTION 'Only administrators can change login IDs'; END IF;
  IF NEW.phone IS DISTINCT FROM OLD.phone AND auth.role() IS DISTINCT FROM 'service_role' AND NOT public.has_role(auth.uid(),'admin') THEN RAISE EXCEPTION 'Verify the new phone number before saving'; END IF;
  IF btrim(coalesce(NEW.email,'')) = '' AND btrim(coalesce(OLD.email,'')) <> '' THEN NEW.email := OLD.email; END IF;
 END IF;
 IF NEW.phone IS NOT NULL AND btrim(NEW.phone) <> '' AND (TG_OP = 'INSERT' OR NEW.phone IS DISTINCT FROM OLD.phone) THEN
  NEW.phone := public.normalize_contact_phone(NEW.phone);
  IF NEW.phone !~ '^\+[1-9][0-9]{9,14}$' THEN RAISE EXCEPTION 'Invalid phone number'; END IF;
 END IF;
 IF NEW.notification_email IS NULL AND NEW.email NOT LIKE '%@locuslearningcentre.com' THEN NEW.notification_email := nullif(btrim(NEW.email),''); END IF;
 IF btrim(coalesce(NEW.login_email,'')) = '' THEN
  PERFORM pg_advisory_xact_lock(hashtext('locus-login-identifiers'));
  IF TG_TABLE_NAME = 'students' THEN
   base := lower(regexp_replace(btrim(NEW.full_name),'\s+','_','g')) || '_' || lower(regexp_replace(btrim(coalesce(NEW.board,'')),'\s+','_','g'));
   IF coalesce(NEW.board,'') = '' THEN RETURN NEW; END IF;
  ELSE
   SELECT full_name INTO child_name FROM public.students WHERE id = NEW.student_id;
   base := lower(regexp_replace(btrim(coalesce(child_name,'')),'\s+','_','g')) || '_parent_1';
  END IF;
  base := left(regexp_replace(base,'[^a-z0-9_]','','g'),54);
  IF base = '' THEN RAISE EXCEPTION 'Name is required for login ID'; END IF;
  candidate := base || '@locuslearningcentre.com';
  WHILE EXISTS (SELECT 1 FROM public.students WHERE lower(login_email) = candidate OR lower(email) = candidate) OR EXISTS (SELECT 1 FROM public.parents WHERE lower(login_email) = candidate OR lower(email) = candidate) LOOP
   n := n + 1; candidate := base || '_' || n::text || '@locuslearningcentre.com';
  END LOOP;
  NEW.login_email := candidate;
 END IF;
 IF btrim(coalesce(NEW.email,'')) = '' THEN NEW.email := NEW.login_email; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER student_contact_identity BEFORE INSERT OR UPDATE ON public.students FOR EACH ROW EXECUTE FUNCTION public.set_contact_identity();
CREATE TRIGGER parent_contact_identity BEFORE INSERT OR UPDATE ON public.parents FOR EACH ROW EXECUTE FUNCTION public.set_contact_identity();
CREATE OR REPLACE FUNCTION public.phone_login_accounts(p_phone text) RETURNS TABLE(record_id uuid, user_id uuid, role text, label text) LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
 SELECT s.id,s.user_id,'student'::text,s.full_name FROM public.students s WHERE public.normalize_contact_phone(s.phone)=p_phone AND s.user_id IS NOT NULL AND s.enrollment_status='active' AND public.has_role(s.user_id,'student') AND NOT public.has_role(s.user_id,'admin') AND NOT public.has_role(s.user_id,'teacher')
 UNION ALL SELECT p.id,p.user_id,'parent'::text,p.full_name || ' · ' || s.full_name FROM public.parents p JOIN public.students s ON s.id=p.student_id WHERE public.normalize_contact_phone(p.phone)=p_phone AND p.user_id IS NOT NULL AND s.enrollment_status='active' AND public.has_role(p.user_id,'parent') AND NOT public.has_role(p.user_id,'admin') AND NOT public.has_role(p.user_id,'teacher');
$$;
REVOKE ALL ON FUNCTION public.phone_login_accounts(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.phone_login_accounts(text) TO service_role;
CREATE OR REPLACE FUNCTION public.claim_phone_challenge(p_id uuid, p_consume boolean DEFAULT false) RETURNS SETOF public.phone_login_challenges LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ BEGIN
 RETURN QUERY UPDATE public.phone_login_challenges SET attempts=attempts+1, consumed=CASE WHEN p_consume THEN true ELSE consumed END WHERE id=p_id AND NOT consumed AND expires_at>now() AND attempts<5 AND (NOT p_consume OR verified) RETURNING *;
END $$;
REVOKE ALL ON FUNCTION public.claim_phone_challenge(uuid,boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_phone_challenge(uuid,boolean) TO service_role;