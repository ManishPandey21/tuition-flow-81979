ALTER TABLE public.students ADD COLUMN IF NOT EXISTS monthly_fee numeric;
ALTER TABLE public.parents ADD COLUMN IF NOT EXISTS relationship text;
ALTER TABLE public.phone_login_challenges ADD COLUMN IF NOT EXISTS client_secret_hash text;
CREATE INDEX IF NOT EXISTS phone_login_challenges_phone_created_idx ON public.phone_login_challenges(phone,created_at DESC);
DO $migration$
DECLARE definition text;
BEGIN
 SELECT pg_get_functiondef('public.set_contact_identity()'::regprocedure) INTO definition;
 definition := replace(definition, ' || ''_parent_1''', ' || ''_'' || lower(regexp_replace(btrim(NEW.full_name),''\s+'',''_'',''g''))');
 EXECUTE definition;
END;
$migration$;