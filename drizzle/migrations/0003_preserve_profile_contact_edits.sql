CREATE OR REPLACE FUNCTION public.set_contact_identity() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE base text; candidate text; child_name text; n integer := 1;
BEGIN
 IF TG_OP = 'UPDATE' THEN
  IF NEW.user_id IS DISTINCT FROM OLD.user_id AND auth.role() IS DISTINCT FROM 'service_role' AND NOT public.has_role(auth.uid(),'admin') THEN RAISE EXCEPTION 'Account ownership cannot be changed'; END IF;
  IF TG_TABLE_NAME = 'parents' AND NEW.student_id IS DISTINCT FROM OLD.student_id AND auth.role() IS DISTINCT FROM 'service_role' AND NOT public.has_role(auth.uid(),'admin') THEN RAISE EXCEPTION 'Child linkage cannot be changed'; END IF;
  IF NEW.login_email IS DISTINCT FROM OLD.login_email AND auth.role() IS DISTINCT FROM 'service_role' AND NOT public.has_role(auth.uid(),'admin') THEN RAISE EXCEPTION 'Only administrators can change login IDs'; END IF;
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
CREATE POLICY "Parents can update their contact profile" ON public.parents AS PERMISSIVE FOR UPDATE TO authenticated USING (user_id=auth.uid()) WITH CHECK (user_id=auth.uid());