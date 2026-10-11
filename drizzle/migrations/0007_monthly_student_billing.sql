CREATE EXTENSION IF NOT EXISTS pg_cron;
ALTER TABLE public.students ADD COLUMN IF NOT EXISTS monthly_billing_start date DEFAULT ((date_trunc('month', now() AT TIME ZONE 'Asia/Kolkata') + interval '1 month')::date);
ALTER TABLE public.students ADD COLUMN IF NOT EXISTS monthly_fee_structure_id uuid REFERENCES public.fee_structures(id);
ALTER TABLE public.student_fees ADD COLUMN IF NOT EXISTS billing_month date;
CREATE UNIQUE INDEX IF NOT EXISTS student_fees_monthly_unique ON public.student_fees(student_id, billing_month) WHERE billing_month IS NOT NULL;
COMMENT ON COLUMN public.student_fees.billing_month IS 'First day of the billed month; one monthly tuition charge per student. Null denotes legacy or nonmonthly charges.';
CREATE OR REPLACE FUNCTION public.sync_monthly_fee_assignment() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.billing_month IS NOT NULL THEN RETURN NEW; END IF;
  IF EXISTS (SELECT 1 FROM public.fee_structure_items WHERE fee_structure_id=NEW.fee_structure_id)
     AND NOT EXISTS (SELECT 1 FROM public.fee_structure_items WHERE fee_structure_id=NEW.fee_structure_id AND (frequency <> 'monthly' OR fee_type <> 'tuition')) THEN
    NEW.billing_month := date_trunc('month', NEW.assigned_date AT TIME ZONE 'Asia/Kolkata')::date;
    UPDATE public.students SET monthly_fee=NEW.final_amount, monthly_fee_structure_id=NEW.fee_structure_id WHERE id=NEW.student_id;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER sync_monthly_fee_assignment BEFORE INSERT OR UPDATE OF total_amount, final_amount, fee_structure_id ON public.student_fees FOR EACH ROW EXECUTE FUNCTION public.sync_monthly_fee_assignment();
CREATE OR REPLACE FUNCTION public.protect_monthly_fee_settings() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.has_role(auth.uid(), 'admin') AND (NEW.monthly_fee IS DISTINCT FROM OLD.monthly_fee OR NEW.monthly_billing_start IS DISTINCT FROM OLD.monthly_billing_start OR NEW.monthly_fee_structure_id IS DISTINCT FROM OLD.monthly_fee_structure_id) THEN
    RAISE EXCEPTION 'Administrator access required to change monthly billing';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER protect_monthly_fee_settings BEFORE UPDATE ON public.students FOR EACH ROW EXECUTE FUNCTION public.protect_monthly_fee_settings();
CREATE OR REPLACE FUNCTION public.generate_monthly_student_charges() RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE
  period date := date_trunc('month', now() AT TIME ZONE 'Asia/Kolkata')::date;
  fallback_id uuid;
  inserted integer;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext('monthly_student_billing'));
  IF NOT EXISTS (SELECT 1 FROM public.students WHERE enrollment_status='active' AND monthly_fee>0 AND monthly_billing_start<=period) THEN RETURN 0; END IF;
  SELECT id INTO fallback_id FROM public.fee_structures WHERE name='Monthly Tuition' AND academic_year=extract(year FROM period)::text ORDER BY created_at LIMIT 1;
  IF fallback_id IS NULL THEN
    INSERT INTO public.fee_structures(name,description,academic_year,is_active) VALUES ('Monthly Tuition','Individual student monthly tuition',extract(year FROM period)::text,true) RETURNING id INTO fallback_id;
    INSERT INTO public.fee_structure_items(fee_structure_id,fee_type,fee_name,amount,frequency) VALUES(fallback_id,'tuition','Monthly Tuition',0,'monthly');
  END IF;
  INSERT INTO public.student_fees(student_id,fee_structure_id,total_amount,discount_amount,final_amount,academic_year,assigned_date,billing_month)
  SELECT s.id,COALESCE(s.monthly_fee_structure_id,fallback_id),s.monthly_fee,0,s.monthly_fee,extract(year FROM period)::text,period::timestamp AT TIME ZONE 'Asia/Kolkata',period
  FROM public.students s WHERE s.enrollment_status='active' AND s.monthly_fee>0 AND s.monthly_billing_start<=period
  ON CONFLICT (student_id,billing_month) WHERE billing_month IS NOT NULL DO NOTHING;
  GET DIAGNOSTICS inserted=ROW_COUNT;
  RETURN inserted;
END $$;
REVOKE ALL ON FUNCTION public.generate_monthly_student_charges() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.generate_monthly_student_charges() TO service_role;
CREATE OR REPLACE FUNCTION public.record_student_fee_payment(p_student_fee_id uuid,p_amount numeric,p_payment_method text,p_transaction_id text DEFAULT NULL,p_notes text DEFAULT NULL) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE fee public.student_fees%ROWTYPE; paid numeric; payment_id uuid;
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(),'admin') THEN RAISE EXCEPTION 'Administrator access required'; END IF;
  IF p_amount IS NULL OR p_amount<=0 OR p_amount::text IN ('NaN','Infinity','-Infinity') OR round(p_amount,2)<>p_amount THEN RAISE EXCEPTION 'Enter a positive payment amount with at most two decimal places'; END IF;
  IF p_payment_method IS NULL OR p_payment_method NOT IN ('cash','check','bank_transfer','upi','card') THEN RAISE EXCEPTION 'Invalid payment method'; END IF;
  SELECT * INTO fee FROM public.student_fees WHERE id=p_student_fee_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Charge not found'; END IF;
  SELECT COALESCE(sum(amount),0) INTO paid FROM public.fee_payments WHERE student_fee_id=fee.id;
  IF p_amount>fee.final_amount-paid THEN RAISE EXCEPTION 'Payment exceeds the outstanding balance'; END IF;
  INSERT INTO public.fee_payments(student_id,student_fee_id,amount,payment_method,transaction_id,notes,payment_date) VALUES(fee.student_id,fee.id,p_amount,p_payment_method,nullif(p_transaction_id,''),nullif(p_notes,''),now()) RETURNING id INTO payment_id;
  RETURN payment_id;
END $$;
REVOKE ALL ON FUNCTION public.record_student_fee_payment(uuid,numeric,text,text,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.record_student_fee_payment(uuid,numeric,text,text,text) TO authenticated,service_role;