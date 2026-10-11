CREATE TABLE public.messaging_settings_test_limits (kind text PRIMARY KEY CHECK (kind IN ('email','sms')), last_test_at timestamptz NOT NULL DEFAULT now());
GRANT ALL ON public.messaging_settings_test_limits TO service_role;
REVOKE ALL ON public.messaging_settings_test_limits FROM anon, authenticated;
ALTER TABLE public.messaging_settings_test_limits ENABLE ROW LEVEL SECURITY;
CREATE FUNCTION public.claim_messaging_settings_test(p_kind text) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE claimed text;
BEGIN
 INSERT INTO public.messaging_settings_test_limits(kind,last_test_at) VALUES(p_kind,now()) ON CONFLICT(kind) DO UPDATE SET last_test_at=now() WHERE messaging_settings_test_limits.last_test_at < now() - interval '1 minute' RETURNING kind INTO claimed;
 RETURN claimed IS NOT NULL;
END; $$;
REVOKE ALL ON FUNCTION public.claim_messaging_settings_test(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_messaging_settings_test(text) TO service_role;