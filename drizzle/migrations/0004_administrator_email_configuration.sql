CREATE TABLE public.email_delivery_settings (id boolean PRIMARY KEY DEFAULT true CHECK (id), sender_email text NOT NULL DEFAULT 'admin@locuslearningcentre.com', sender_name text NOT NULL DEFAULT 'Locus Learning Centre', encrypted_api_key text, updated_at timestamptz NOT NULL DEFAULT now());
GRANT ALL ON public.email_delivery_settings TO service_role;
REVOKE ALL ON public.email_delivery_settings FROM anon, authenticated;
ALTER TABLE public.email_delivery_settings ENABLE ROW LEVEL SECURITY;
COMMENT ON TABLE public.email_delivery_settings IS 'Service-role-only encrypted Maileroo configuration; administrator access via validated edge function.';