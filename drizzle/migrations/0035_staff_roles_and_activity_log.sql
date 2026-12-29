-- Staff accounts with chosen areas of work, and a log of who changed what.

-- 1. Staff accounts. The new value must not be used as an app_role in this file: Postgres refuses that until the change is committed.
ALTER TYPE public.app_role ADD VALUE IF NOT EXISTS 'staff';

CREATE TABLE IF NOT EXISTS public.staff_members (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 user_id uuid NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
 full_name text NOT NULL CHECK (btrim(full_name) <> ''),
 email text NOT NULL,
 phone text,
 job_title text NOT NULL DEFAULT 'Front desk' CHECK (btrim(job_title) <> ''),
 permissions text[] NOT NULL DEFAULT '{}' CHECK (permissions <@ ARRAY['fees', 'students', 'registrations', 'attendance']),
 is_active boolean NOT NULL DEFAULT true,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.staff_members ENABLE ROW LEVEL SECURITY;
DROP TRIGGER IF EXISTS update_staff_members_updated_at ON public.staff_members;
CREATE TRIGGER update_staff_members_updated_at BEFORE UPDATE ON public.staff_members FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- Accounts are made by the register-staff function. Administrators change them here, except whose account it is.
REVOKE ALL ON public.staff_members FROM anon, authenticated;
GRANT SELECT ON public.staff_members TO authenticated;
GRANT UPDATE (full_name, phone, job_title, permissions, is_active) ON public.staff_members TO authenticated;
DROP POLICY IF EXISTS "Admins can view staff" ON public.staff_members;
CREATE POLICY "Admins can view staff" ON public.staff_members FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));
DROP POLICY IF EXISTS "Admins can change staff" ON public.staff_members;
CREATE POLICY "Admins can change staff" ON public.staff_members FOR UPDATE TO authenticated USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));
DROP POLICY IF EXISTS "Staff can view their own account" ON public.staff_members;
CREATE POLICY "Staff can view their own account" ON public.staff_members FOR SELECT TO authenticated USING (user_id = auth.uid());

-- True for administrators, and for staff who are switched on and have the area. Without an area: any switched-on staff account.
CREATE OR REPLACE FUNCTION public.staff_member_can(p_user uuid, p_area text DEFAULT NULL) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
 SELECT coalesce(public.has_role(p_user, 'admin'), false) OR EXISTS (
  SELECT 1 FROM public.staff_members m WHERE m.user_id = p_user AND m.is_active AND (p_area IS NULL OR p_area = ANY (m.permissions))) $$;
CREATE OR REPLACE FUNCTION public.staff_can(p_area text DEFAULT NULL) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$ SELECT public.staff_member_can(auth.uid(), p_area) $$;
REVOKE ALL ON FUNCTION public.staff_member_can(uuid, text), public.staff_can(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.staff_member_can(uuid, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.staff_can(text) TO authenticated, service_role;

-- 2. What staff can read. Names, classes and family contacts are shared by every area.
DO $$
DECLARE rule record;
BEGIN
 FOR rule IN SELECT * FROM (VALUES
  ('students', NULL), ('parents', NULL), ('classes', NULL), ('student_classes', NULL), ('class_changes', NULL),
  ('student_fees', 'fees'), ('fee_payments', 'fees'), ('fee_structures', 'fees'), ('fee_structure_items', 'fees'),
  ('emergency_contacts', 'students'), ('attendance_records', 'attendance')) t(name, area) LOOP
  EXECUTE format('DROP POLICY IF EXISTS "Staff can view for their work" ON public.%I', rule.name);
  EXECUTE format('CREATE POLICY "Staff can view for their work" ON public.%I FOR SELECT TO authenticated USING ((SELECT public.staff_can(%L)))', rule.name, rule.area);
 END LOOP;
END $$;

-- 3. What staff can change. Nothing here lets staff delete a student, a charge or a payment.
DROP POLICY IF EXISTS "Staff can correct contact details" ON public.students;
CREATE POLICY "Staff can correct contact details" ON public.students FOR UPDATE TO authenticated USING ((SELECT public.staff_can('students'))) WITH CHECK ((SELECT public.staff_can('students')));
DROP POLICY IF EXISTS "Staff can correct contact details" ON public.parents;
CREATE POLICY "Staff can correct contact details" ON public.parents FOR UPDATE TO authenticated USING ((SELECT public.staff_can('students'))) WITH CHECK ((SELECT public.staff_can('students')));
DROP POLICY IF EXISTS "Staff can manage emergency contacts" ON public.emergency_contacts;
CREATE POLICY "Staff can manage emergency contacts" ON public.emergency_contacts FOR ALL TO authenticated USING ((SELECT public.staff_can('students'))) WITH CHECK ((SELECT public.staff_can('students')));
DROP POLICY IF EXISTS "Staff can mark attendance" ON public.attendance_records;
CREATE POLICY "Staff can mark attendance" ON public.attendance_records FOR INSERT TO authenticated WITH CHECK ((SELECT public.staff_can('attendance')) AND marked_by = auth.uid());
DROP POLICY IF EXISTS "Staff can correct attendance" ON public.attendance_records;
CREATE POLICY "Staff can correct attendance" ON public.attendance_records FOR UPDATE TO authenticated USING ((SELECT public.staff_can('attendance'))) WITH CHECK ((SELECT public.staff_can('attendance')) AND marked_by = auth.uid());

CREATE OR REPLACE FUNCTION public.record_student_fee_payment(p_student_fee_id uuid, p_amount numeric, p_payment_method text, p_transaction_id text DEFAULT NULL::text, p_notes text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE fee public.student_fees%ROWTYPE; paid numeric; payment_id uuid;
BEGIN
  IF NOT public.staff_can('fees') THEN RAISE EXCEPTION 'You do not have permission to record payments' USING ERRCODE = '42501'; END IF;
  IF p_amount IS NULL OR p_amount<=0 OR p_amount::text IN ('NaN','Infinity','-Infinity') OR round(p_amount,2)<>p_amount THEN RAISE EXCEPTION 'Enter a positive payment amount with at most two decimal places'; END IF;
  IF p_payment_method IS NULL OR p_payment_method NOT IN ('cash','check','bank_transfer','upi','card') THEN RAISE EXCEPTION 'Invalid payment method'; END IF;
  SELECT * INTO fee FROM public.student_fees WHERE id=p_student_fee_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Charge not found'; END IF;
  SELECT COALESCE(sum(amount),0) INTO paid FROM public.fee_payments WHERE student_fee_id=fee.id;
  IF p_amount>fee.final_amount-paid THEN RAISE EXCEPTION 'Payment exceeds the outstanding balance'; END IF;
  INSERT INTO public.fee_payments(student_id,student_fee_id,amount,payment_method,transaction_id,notes,payment_date) VALUES(fee.student_id,fee.id,p_amount,p_payment_method,nullif(p_transaction_id,''),nullif(p_notes,''),now()) RETURNING id INTO payment_id;
  RETURN payment_id;
END $function$;

-- Staff correct contact details only: not grade, board, fees, enrolment or sign-in addresses.
CREATE OR REPLACE FUNCTION public.restrict_student_self_update()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE editable text[] := ARRAY['full_name', 'phone', 'address', 'photo_url', 'updated_at'];
BEGIN
 IF auth.uid() IS NULL OR public.has_role(auth.uid(), 'admin') THEN RETURN NEW; END IF;
 IF OLD.user_id IS DISTINCT FROM auth.uid() AND public.staff_can('students') THEN
  editable := ARRAY['full_name', 'phone', 'notification_email', 'date_of_birth', 'address', 'updated_at'];
 END IF;
 IF (to_jsonb(NEW) - editable) IS DISTINCT FROM (to_jsonb(OLD) - editable) THEN
  RAISE EXCEPTION 'Only an administrator can change enrolment details' USING ERRCODE = '42501';
 END IF;
 RETURN NEW;
END; $function$;

CREATE OR REPLACE FUNCTION public.restrict_staff_parent_update() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE editable text[] := ARRAY['full_name', 'phone', 'whatsapp_number', 'notification_email', 'updated_at'];
BEGIN
 IF auth.uid() IS NULL OR OLD.user_id = auth.uid() OR public.has_role(auth.uid(), 'admin') THEN RETURN NEW; END IF;
 IF (to_jsonb(NEW) - editable) IS DISTINCT FROM (to_jsonb(OLD) - editable) THEN
  RAISE EXCEPTION 'Only an administrator can change this' USING ERRCODE = '42501';
 END IF;
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS a_restrict_staff_parent_update ON public.parents;
CREATE TRIGGER a_restrict_staff_parent_update BEFORE UPDATE ON public.parents FOR EACH ROW EXECUTE FUNCTION public.restrict_staff_parent_update();

-- Staff can correct or reject a waiting registration. Approval and email confirmation stay with the server functions.
CREATE OR REPLACE FUNCTION public.restrict_staff_registration_update() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE locked text[] := ARRAY['id', 'student_email_verified', 'parent_email_verified', 'student_verification_token', 'parent_verification_token', 'verification_sent_at',
 'registration_access_token', 'registration_source', 'registration_date', 'created_at', 'admin_notified_at', 'approved_by', 'approval_date', 'profile_photo_url'];
 field text;
BEGIN
 IF auth.uid() IS NULL OR public.has_role(auth.uid(), 'admin') THEN RETURN NEW; END IF;
 IF OLD.approval_status IS DISTINCT FROM 'pending' OR NEW.approval_status IS NULL OR NEW.approval_status NOT IN ('pending', 'rejected') THEN
  RAISE EXCEPTION 'Only a waiting registration can be changed, and only the approval step can approve it' USING ERRCODE = '42501';
 END IF;
 FOREACH field IN ARRAY locked LOOP
  IF to_jsonb(NEW) -> field IS DISTINCT FROM to_jsonb(OLD) -> field THEN RAISE EXCEPTION 'Only an administrator can change this' USING ERRCODE = '42501'; END IF;
 END LOOP;
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS a_restrict_staff_registration_update ON public.student_registrations;
CREATE TRIGGER a_restrict_staff_registration_update BEFORE UPDATE ON public.student_registrations FOR EACH ROW EXECUTE FUNCTION public.restrict_staff_registration_update();
REVOKE ALL ON FUNCTION public.restrict_staff_parent_update(), public.restrict_staff_registration_update() FROM PUBLIC, anon, authenticated;

-- Staff never read the registrations table itself, because it holds health notes and the codes that confirm an email address.
-- This gives them the rest. Administrators also get the health notes; nobody gets the codes.
CREATE OR REPLACE FUNCTION public.registrations_for_review(p_status text DEFAULT 'pending') RETURNS SETOF public.student_registrations
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE r public.student_registrations; is_admin boolean := has_role(auth.uid(), 'admin');
BEGIN
 IF NOT staff_can('registrations') THEN RAISE EXCEPTION 'You do not have permission to see registrations' USING ERRCODE = '42501'; END IF;
 FOR r IN SELECT * FROM student_registrations WHERE approval_status = p_status ORDER BY registration_date DESC, id LOOP
  r.student_verification_token := NULL; r.parent_verification_token := NULL; r.registration_access_token := NULL;
  IF NOT is_admin THEN r.blood_group := NULL; r.medical_conditions := NULL; r.special_requirements := NULL; END IF;
  RETURN NEXT r;
 END LOOP;
END $$;

-- Correct or reject a waiting registration. The trigger above still decides what staff may change.
CREATE OR REPLACE FUNCTION public.review_registration(p_id uuid, p_changes jsonb) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r public.student_registrations;
 allowed text[] := ARRAY['first_name', 'middle_name', 'last_name', 'date_of_birth', 'gender', 'email', 'phone_number', 'address_line1', 'city', 'state', 'postal_code', 'grade', 'board', 'academic_year',
  'parent_name', 'parent_email', 'parent_phone', 'emergency_contact_name', 'emergency_contact_number', 'approval_status', 'rejection_reason'];
BEGIN
 IF NOT staff_can('registrations') THEN RAISE EXCEPTION 'You do not have permission to review registrations' USING ERRCODE = '42501'; END IF;
 IF p_changes - allowed <> '{}' THEN RAISE EXCEPTION 'Only an administrator can change this' USING ERRCODE = '42501'; END IF;
 SELECT * INTO r FROM student_registrations WHERE id = p_id FOR UPDATE;
 IF NOT FOUND OR r.approval_status IS DISTINCT FROM 'pending' THEN RAISE EXCEPTION 'This registration has already been reviewed'; END IF;
 IF p_changes ->> 'approval_status' NOT IN ('pending', 'rejected') THEN RAISE EXCEPTION 'Only the approval step can approve a registration' USING ERRCODE = '42501'; END IF;
 r := jsonb_populate_record(r, p_changes);
 UPDATE student_registrations SET (first_name, middle_name, last_name, date_of_birth, gender, email, phone_number, address_line1, city, state, postal_code, grade, board, academic_year,
   parent_name, parent_email, parent_phone, emergency_contact_name, emergency_contact_number, approval_status, rejection_reason)
  = (r.first_name, r.middle_name, r.last_name, r.date_of_birth, r.gender, r.email, r.phone_number, r.address_line1, r.city, r.state, r.postal_code, r.grade, r.board, r.academic_year,
   r.parent_name, r.parent_email, r.parent_phone, r.emergency_contact_name, r.emergency_contact_number, r.approval_status, r.rejection_reason)
  WHERE id = p_id;
END $$;
REVOKE ALL ON FUNCTION public.registrations_for_review(text), public.review_registration(uuid, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.registrations_for_review(text), public.review_registration(uuid, jsonb) TO authenticated;

-- Health details live apart from the student record, because staff read that record and a rule cannot hide one column.
CREATE TABLE IF NOT EXISTS public.student_health (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 student_id uuid NOT NULL UNIQUE REFERENCES public.students(id) ON DELETE CASCADE DEFERRABLE INITIALLY DEFERRED,
 blood_group text,
 medical_conditions text,
 special_requirements text,
 updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.student_health ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.student_health FROM anon, authenticated;
GRANT SELECT ON public.student_health TO authenticated;
GRANT ALL ON public.student_health TO service_role;
-- Whoever could read these on the student record still can: administrators, the family and the child's teachers. Staff accounts cannot.
DROP POLICY IF EXISTS "Health details follow the student record, never staff" ON public.student_health;
CREATE POLICY "Health details follow the student record, never staff" ON public.student_health FOR SELECT TO authenticated USING (
 (SELECT public.has_role(auth.uid(), 'admin'))
 OR (NOT EXISTS (SELECT 1 FROM public.staff_members m WHERE m.user_id = auth.uid()) AND EXISTS (SELECT 1 FROM public.students s WHERE s.id = student_health.student_id)));

-- Anything written to the old columns is moved, so approvals and imports keep working as they are.
CREATE OR REPLACE FUNCTION public.move_health_details() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
 INSERT INTO student_health AS h (student_id, blood_group, medical_conditions, special_requirements)
  VALUES (NEW.id, NEW.blood_group, NEW.medical_conditions, NEW.special_requirements)
  ON CONFLICT (student_id) DO UPDATE SET blood_group = coalesce(excluded.blood_group, h.blood_group), medical_conditions = coalesce(excluded.medical_conditions, h.medical_conditions),
   special_requirements = coalesce(excluded.special_requirements, h.special_requirements), updated_at = now();
 NEW.blood_group := NULL; NEW.medical_conditions := NULL; NEW.special_requirements := NULL;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.move_health_details() FROM PUBLIC, anon, authenticated;
-- Named to run last, after the triggers that refuse changes.
DROP TRIGGER IF EXISTS zz_move_health_details ON public.students;
CREATE TRIGGER zz_move_health_details BEFORE INSERT OR UPDATE ON public.students FOR EACH ROW
 WHEN (NEW.blood_group IS NOT NULL OR NEW.medical_conditions IS NOT NULL OR NEW.special_requirements IS NOT NULL) EXECUTE FUNCTION public.move_health_details();
UPDATE public.students SET medical_conditions = medical_conditions WHERE blood_group IS NOT NULL OR medical_conditions IS NOT NULL OR special_requirements IS NOT NULL;
SET CONSTRAINTS ALL IMMEDIATE;

CREATE OR REPLACE FUNCTION public.can_view_profile_photo(p_path text, p_owner text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
 SELECT auth.uid() IS NOT NULL AND (
   public.has_role(auth.uid(), 'admin') OR
   (public.staff_can('students') AND EXISTS (SELECT 1 FROM public.students s WHERE public.profile_photo_path(s.photo_url) = p_path)) OR
   (public.staff_can('registrations') AND EXISTS (SELECT 1 FROM public.student_registrations r WHERE public.profile_photo_path(r.profile_photo_url) = p_path)) OR
   p_owner = auth.uid()::text OR
   split_part(p_path, '/', 1) = auth.uid()::text OR
   EXISTS (SELECT 1 FROM public.students s
     WHERE public.profile_photo_path(s.photo_url) = p_path AND (
       s.user_id = auth.uid() OR public.parent_has_access_to_student(auth.uid(), s.id) OR
       (public.has_role(auth.uid(), 'teacher') AND public.teacher_has_students_in_class(auth.uid(), s.id))
     )) OR
   EXISTS (SELECT 1 FROM public.teachers t
     WHERE t.user_id = auth.uid() AND public.profile_photo_path(t.photo_url) = p_path) OR
   EXISTS (SELECT 1 FROM public.profiles p
     WHERE p.id = auth.uid() AND public.profile_photo_path(p.avatar_url) = p_path)
 );
$function$;

CREATE OR REPLACE FUNCTION public.can_view_school_event(p_audience text, p_class_id uuid, p_grade text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
 SELECT auth.uid() IS NOT NULL AND (
   public.has_role(auth.uid(), 'admin') OR public.has_role(auth.uid(), 'teacher') OR public.staff_can() OR
   EXISTS (
     SELECT 1 FROM public.students s
     WHERE ((s.user_id = auth.uid() AND coalesce(p_audience, 'all') IN ('all', 'students', 'class'))
       OR (coalesce(p_audience, 'all') IN ('all', 'parents', 'class') AND EXISTS (
         SELECT 1 FROM public.parents p WHERE p.student_id = s.id AND p.user_id = auth.uid()
       )))
       AND (p_grade IS NULL OR p_grade = '' OR s.grade = p_grade)
       AND (p_class_id IS NULL OR EXISTS (
         SELECT 1 FROM public.student_classes sc WHERE sc.student_id = s.id AND sc.class_id = p_class_id
       ))
       AND (coalesce(p_audience, 'all') <> 'class' OR p_class_id IS NOT NULL)
   )
 );
$function$;

CREATE OR REPLACE FUNCTION public.person_name(p_user uuid)
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
 SELECT coalesce((SELECT nullif(full_name, '') FROM public.staff_members WHERE user_id = p_user),
  (SELECT nullif(full_name, '') FROM public.teachers WHERE user_id = p_user LIMIT 1),
  (SELECT nullif(full_name, '') FROM public.students WHERE user_id = p_user LIMIT 1),
  (SELECT nullif(full_name, '') FROM public.parents WHERE user_id = p_user LIMIT 1),
  (SELECT nullif(full_name, '') FROM public.profiles WHERE id = p_user), 'Locus Learning Centre') $function$;

-- 4. The activity log. Entries can be added but never changed or removed from the site.
ALTER TABLE public.audit_logs
 ADD COLUMN IF NOT EXISTS actor_name text,
 ADD COLUMN IF NOT EXISTS actor_role text,
 ADD COLUMN IF NOT EXISTS subject text,
 ADD COLUMN IF NOT EXISTS changes jsonb,
 ADD COLUMN IF NOT EXISTS row_count integer NOT NULL DEFAULT 1,
 ADD COLUMN IF NOT EXISTS batch text;
-- Removing an account must keep what it did; the name stays in actor_name.
ALTER TABLE public.audit_logs DROP CONSTRAINT IF EXISTS audit_logs_performed_by_fkey;
ALTER TABLE public.audit_logs ADD CONSTRAINT audit_logs_performed_by_fkey FOREIGN KEY (performed_by) REFERENCES auth.users(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_audit_logs_batch ON public.audit_logs (batch) WHERE batch IS NOT NULL;
REVOKE UPDATE, DELETE, TRUNCATE ON public.audit_logs FROM anon, authenticated, service_role;

-- Who is acting: the signed-in person, or the one a server function says it is working for.
CREATE OR REPLACE FUNCTION public.acting_user() RETURNS uuid
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
 IF auth.uid() IS NOT NULL THEN RETURN auth.uid(); END IF;
 IF auth.role() IS DISTINCT FROM 'service_role' THEN RETURN NULL; END IF;
 RETURN (SELECT id FROM auth.users WHERE id = nullif(nullif(current_setting('request.headers', true), '')::json ->> 'x-acting-user', '')::uuid);
EXCEPTION WHEN OTHERS THEN RETURN NULL;
END $$;

-- Every entry carries the real time and the real person, whatever the caller sent.
CREATE OR REPLACE FUNCTION public.stamp_activity() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
 NEW.created_at := now();
 NEW.performed_by := coalesce(acting_user(), CASE WHEN auth.role() IS NOT DISTINCT FROM 'service_role' THEN NEW.performed_by END);
 IF NEW.performed_by IS NULL THEN NEW.actor_name := NULL; NEW.actor_role := NULL; RETURN NEW; END IF;
 NEW.actor_name := coalesce(nullif(person_name(NEW.performed_by), 'Locus Learning Centre'), (SELECT email FROM auth.users WHERE id = NEW.performed_by));
 NEW.actor_role := coalesce((SELECT job_title FROM staff_members WHERE user_id = NEW.performed_by),
  (SELECT CASE role::text WHEN 'admin' THEN 'Administrator' ELSE initcap(role::text) END FROM user_roles WHERE user_id = NEW.performed_by
   ORDER BY array_position(ARRAY['admin', 'teacher', 'parent', 'student'], role::text) LIMIT 1));
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS stamp_activity ON public.audit_logs;
CREATE TRIGGER stamp_activity BEFORE INSERT ON public.audit_logs FOR EACH ROW EXECUTE FUNCTION public.stamp_activity();

-- A name for the record, such as the student a payment belongs to.
CREATE OR REPLACE FUNCTION public.activity_subject(r jsonb) RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
 SELECT coalesce(
  CASE WHEN r ? 'student_id' AND r ? 'class_id' THEN (SELECT s.full_name || coalesce(' (' || c.name || ')', '') FROM students s LEFT JOIN classes c ON c.id = (r ->> 'class_id')::uuid WHERE s.id = CASE WHEN r ->> 'student_id' ~ '^[0-9a-f-]{36}$' THEN (r ->> 'student_id')::uuid END) END,
  nullif(btrim(r ->> 'full_name'), ''), nullif(btrim(r ->> 'title'), ''),
  nullif(btrim(concat_ws(' ', r ->> 'first_name', r ->> 'last_name')), ''),
  -- students.student_id is a printed number, so look up only real references.
  (SELECT full_name FROM students WHERE id = CASE WHEN r ->> 'student_id' ~ '^[0-9a-f-]{36}$' THEN (r ->> 'student_id')::uuid END),
  nullif(btrim(coalesce(r ->> 'name', r ->> 'fee_name')), ''),
  (SELECT s.full_name FROM payment_transactions t JOIN students s ON s.id = t.student_id WHERE t.id = (r ->> 'payment_transaction_id')::uuid),
  (SELECT name FROM classes WHERE id = (r ->> 'class_id')::uuid),
  (SELECT full_name FROM profiles WHERE id = (r ->> 'user_id')::uuid)) $$;

-- One entry for each record changed, or one for the whole request when it touches many.
-- Trigger arguments: the columns worth recording ('' for all), then 'values' to keep the figures of added and removed records.
CREATE OR REPLACE FUNCTION public.record_activity() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
 only_columns text[] := string_to_array(nullif(TG_ARGV[0], ''), ',');
 keep_values boolean := coalesce(TG_ARGV[1], '') = 'values';
 -- Private keys and bookkeeping never reach the log. Health notes are named, never quoted.
 skipped text[] := ARRAY['id', 'created_at', 'updated_at', 'user_id', 'login_email', 'marked_by', 'entered_by', 'graded_by', 'graded_at', 'created_by', 'created_via', 'processed_by', 'processed_at', 'photo_url',
  'student_verification_token', 'parent_verification_token', 'registration_access_token', 'verification_sent_at', 'admin_notified_at', 'student_email_verified', 'parent_email_verified', 'alerted_at'];
 private text[] := ARRAY['medical_conditions', 'special_requirements', 'blood_group'];
 did text := CASE TG_OP WHEN 'INSERT' THEN 'added' WHEN 'UPDATE' THEN 'changed' ELSE 'removed' END;
 this_batch text := pg_current_xact_id()::text;
 item record; before jsonb[]; after jsonb[]; diffs jsonb[] := '{}'; records jsonb[] := '{}';
 diff jsonb; earlier audit_logs; total integer; names text;
BEGIN
 -- Students changing their own work while they sit a test or hand in homework is not staff activity.
 IF TG_TABLE_NAME IN ('test_submissions', 'assignment_submissions') AND NOT (has_role(acting_user(), 'admin') OR has_role(acting_user(), 'teacher')) THEN RETURN NULL; END IF;
 IF TG_OP = 'INSERT' THEN SELECT array_agg(to_jsonb(n)) INTO after FROM new_rows n;
 ELSIF TG_OP = 'DELETE' THEN SELECT array_agg(to_jsonb(o)) INTO before FROM old_rows o;
 ELSE SELECT array_agg(to_jsonb(o) ORDER BY o.id), array_agg(to_jsonb(n) ORDER BY o.id) INTO before, after FROM old_rows o JOIN new_rows n ON n.id = o.id; END IF;

 FOR i IN 1 .. coalesce(cardinality(coalesce(after, before)), 0) LOOP
  SELECT jsonb_object_agg(key, CASE WHEN key = ANY (private) THEN '{"hidden": true}'::jsonb
    ELSE jsonb_strip_nulls(jsonb_build_object('from', before[i] -> key, 'to', after[i] -> key)) END) INTO diff
   FROM jsonb_object_keys(coalesce(after[i], before[i])) key
   WHERE key <> ALL (skipped) AND (only_columns IS NULL OR key = ANY (only_columns))
    AND coalesce(before[i] -> key, 'null') IS DISTINCT FROM coalesce(after[i] -> key, 'null');
  CONTINUE WHEN TG_OP = 'UPDATE' AND diff IS NULL;
  records := records || coalesce(after[i], before[i]);
  diffs := diffs || CASE WHEN TG_OP = 'UPDATE' OR keep_values THEN coalesce(diff, 'null') ELSE 'null'::jsonb END;
 END LOOP;
 total := cardinality(records);
 IF total = 0 THEN RETURN NULL; END IF;

 SELECT * INTO earlier FROM audit_logs WHERE batch = this_batch AND entity_type = TG_TABLE_NAME AND action = did ORDER BY row_count DESC, id LIMIT 1;
 IF earlier.id IS NOT NULL AND total = 1 AND earlier.row_count = 1 AND earlier.entity_id = (records[1] ->> 'id')::uuid THEN
  -- The same record again within one request. Keep the first "from" and the last "to".
  UPDATE audit_logs SET changes = (SELECT jsonb_object_agg(coalesce(a.key, b.key), coalesce(b.value, '{}') || coalesce(a.value, '{}') || CASE WHEN b.value ? 'to' THEN jsonb_build_object('to', b.value -> 'to') ELSE '{}' END)
   FROM jsonb_each(nullif(earlier.changes, 'null')) a FULL JOIN jsonb_each(nullif(diffs[1], 'null')) b ON a.key = b.key) WHERE id = earlier.id;
 ELSIF earlier.id IS NOT NULL OR total > 20 OR (TG_OP = 'INSERT' AND total > 1) THEN
  SELECT string_agg(name, ', ') INTO names FROM (SELECT DISTINCT activity_subject(r) AS name FROM unnest(records[1:5]) r) n WHERE name IS NOT NULL;
  IF earlier.id IS NULL THEN
   INSERT INTO audit_logs (action, entity_type, subject, row_count, batch) VALUES (did, TG_TABLE_NAME, names, total, this_batch);
  ELSE
   UPDATE audit_logs SET row_count = row_count + total, entity_id = NULL, changes = NULL,
    subject = CASE WHEN row_count < 5 THEN concat_ws(', ', subject, names) ELSE subject END WHERE id = earlier.id;
  END IF;
 ELSE
  FOR i IN 1 .. total LOOP
   INSERT INTO audit_logs (action, entity_type, entity_id, subject, changes, batch)
   VALUES (did, TG_TABLE_NAME, (records[i] ->> 'id')::uuid, activity_subject(records[i]), nullif(diffs[i], 'null'), this_batch);
  END LOOP;
 END IF;
 RETURN NULL;
-- The log must never stop the work it describes.
EXCEPTION WHEN OTHERS THEN RAISE WARNING 'Activity not logged for %: %', TG_TABLE_NAME, SQLERRM; RETURN NULL;
END $$;
REVOKE ALL ON FUNCTION public.acting_user(), public.stamp_activity(), public.activity_subject(jsonb), public.record_activity() FROM PUBLIC, anon, authenticated;

DO $$
DECLARE item record;
BEGIN
 FOR item IN SELECT * FROM (VALUES
  ('staff_members', '', 'values', 'IUD'), ('user_roles', '', 'values', 'IUD'), ('teachers', '', '', 'IUD'),
  ('students', '', '', 'IUD'), ('parents', '', '', 'IUD'), ('emergency_contacts', '', '', 'IUD'),
  ('student_registrations', '', '', 'UD'), ('student_health', '', '', 'U'),
  ('classes', '', '', 'IUD'), ('student_classes', '', '', 'IUD'), ('class_changes', '', 'values', 'IUD'),
  ('fee_structures', '', 'values', 'IUD'), ('fee_structure_items', '', 'values', 'IUD'), ('student_fees', '', 'values', 'IUD'),
  ('fee_payments', '', 'values', 'IUD'), ('payment_refunds', '', 'values', 'IUD'),
  ('fee_discounts', '', 'values', 'IUD'), ('student_discounts', '', 'values', 'IUD'), ('late_fee_config', '', 'values', 'IUD'),
  ('attendance_records', '', '', 'IUD'),
  ('tests', '', '', 'IUD'), ('test_submissions', 'obtained_marks,grade,remarks,status', '', 'UD'), ('offline_test_scores', '', 'values', 'IUD'),
  ('assignments', '', '', 'IUD'), ('assignment_submissions', 'marks_obtained,feedback,status', '', 'UD'),
  ('report_cards', 'published_at,teacher_remarks,principal_remarks', '', 'UD'),
  ('announcements', '', '', 'IUD'), ('school_events', '', '', 'IUD'), ('settings', '', '', 'U')) t(name, columns, keep, events) LOOP
  EXECUTE format('DROP TRIGGER IF EXISTS record_added ON public.%I', item.name);
  EXECUTE format('DROP TRIGGER IF EXISTS record_changed ON public.%I', item.name);
  EXECUTE format('DROP TRIGGER IF EXISTS record_removed ON public.%I', item.name);
  IF item.events LIKE '%I%' THEN EXECUTE format('CREATE TRIGGER record_added AFTER INSERT ON public.%I REFERENCING NEW TABLE AS new_rows FOR EACH STATEMENT EXECUTE FUNCTION public.record_activity(%L, %L)', item.name, item.columns, item.keep); END IF;
  IF item.events LIKE '%U%' THEN EXECUTE format('CREATE TRIGGER record_changed AFTER UPDATE ON public.%I REFERENCING OLD TABLE AS old_rows NEW TABLE AS new_rows FOR EACH STATEMENT EXECUTE FUNCTION public.record_activity(%L, %L)', item.name, item.columns, item.keep); END IF;
  IF item.events LIKE '%D%' THEN EXECUTE format('CREATE TRIGGER record_removed AFTER DELETE ON public.%I REFERENCING OLD TABLE AS old_rows FOR EACH STATEMENT EXECUTE FUNCTION public.record_activity(%L, %L)', item.name, item.columns, item.keep); END IF;
 END LOOP;
END $$;
