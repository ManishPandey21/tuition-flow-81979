-- Due dates, separate charges per frequency, automatic discounts and late fees, and numbered receipts.
-- Nothing here changes the amount of a charge that already exists.

ALTER TABLE public.fee_structures ADD COLUMN IF NOT EXISTS due_days integer NOT NULL DEFAULT 30 CHECK (due_days BETWEEN 0 AND 365);
COMMENT ON COLUMN public.fee_structures.due_days IS 'Days from assignment to the due date of a new charge.';
ALTER TABLE public.student_fees ADD COLUMN IF NOT EXISTS due_date date;
ALTER TABLE public.student_fees ADD COLUMN IF NOT EXISTS billing_frequency public.fee_frequency;
ALTER TABLE public.student_fees ADD COLUMN IF NOT EXISTS late_fee_amount numeric(10,2) NOT NULL DEFAULT 0 CHECK (late_fee_amount >= 0);
ALTER TABLE public.student_fees ADD COLUMN IF NOT EXISTS late_fee_applied_on date;
COMMENT ON COLUMN public.student_fees.late_fee_amount IS 'Already included in final_amount, which is total_amount - discount_amount + late_fee_amount.';
COMMENT ON COLUMN public.student_fees.late_fee_applied_on IS 'Set once. A late fee that staff waive (amount 0) is not added again.';

-- Parents have always been shown a due date 30 days after assignment; staff now see the same one.
UPDATE public.student_fees SET due_date = (assigned_date AT TIME ZONE 'Asia/Kolkata')::date + 30 WHERE due_date IS NULL;
UPDATE public.student_fees SET billing_frequency = 'monthly' WHERE billing_month IS NOT NULL AND billing_frequency IS NULL;
ALTER TABLE public.student_fees ALTER COLUMN due_date SET NOT NULL;

-- The saved monthly fee is the amount before discounts, otherwise each month's discount would shrink the next month's fee.
CREATE OR REPLACE FUNCTION public.sync_monthly_fee_assignment() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
 IF NEW.billing_month IS NOT NULL THEN
  NEW.billing_frequency := 'monthly';
  RETURN NEW;
 END IF;
 IF EXISTS (SELECT 1 FROM public.fee_structure_items WHERE fee_structure_id = NEW.fee_structure_id)
  AND NOT EXISTS (SELECT 1 FROM public.fee_structure_items WHERE fee_structure_id = NEW.fee_structure_id AND (frequency <> 'monthly' OR fee_type <> 'tuition')) THEN
  NEW.billing_month := date_trunc('month', NEW.assigned_date AT TIME ZONE 'Asia/Kolkata')::date;
  NEW.billing_frequency := 'monthly';
  UPDATE public.students SET monthly_fee = NEW.total_amount, monthly_fee_structure_id = NEW.fee_structure_id WHERE id = NEW.student_id;
 END IF;
 RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION public.prepare_student_fee() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE reduction numeric;
BEGIN
 IF NEW.due_date IS NULL THEN
  NEW.due_date := (NEW.assigned_date AT TIME ZONE 'Asia/Kolkata')::date
   + coalesce((SELECT due_days FROM public.fee_structures WHERE id = NEW.fee_structure_id), 30);
 END IF;
 -- A charge that arrives with its own discount or final amount keeps it.
 IF coalesce(NEW.discount_amount, 0) = 0 AND NEW.late_fee_amount = 0 AND NEW.final_amount = NEW.total_amount AND NEW.total_amount > 0 THEN
  WITH items AS (
   SELECT fee_type, amount FROM public.fee_structure_items
   WHERE fee_structure_id = NEW.fee_structure_id
    AND (coalesce(NEW.billing_frequency, CASE WHEN NEW.billing_month IS NOT NULL THEN 'monthly'::public.fee_frequency END) IS NULL
     OR frequency = coalesce(NEW.billing_frequency, 'monthly'))
  ), eligible AS (
   -- The part of the charge each discount applies to. Individual amounts are shared out in the plan's own proportions.
   SELECT d.discount_type, d.discount_value, NEW.total_amount * CASE
     WHEN coalesce(cardinality(d.applicable_fee_types), 0) = 0 THEN 1
     WHEN (SELECT coalesce(sum(amount), 0) FROM items) = 0
      THEN (EXISTS (SELECT 1 FROM items WHERE fee_type = ANY (d.applicable_fee_types)))::int
     ELSE (SELECT coalesce(sum(amount) FILTER (WHERE fee_type = ANY (d.applicable_fee_types)), 0) / sum(amount) FROM items)
    END AS base
   FROM public.student_discounts sd JOIN public.fee_discounts d ON d.id = sd.discount_id
   WHERE sd.student_id = NEW.student_id AND d.is_active AND (sd.expiry_date IS NULL OR sd.expiry_date > now())
  )
  SELECT sum(CASE discount_type WHEN 'percentage' THEN base * least(discount_value, 100) / 100 ELSE least(discount_value, base) END)
  INTO reduction FROM eligible;
  NEW.discount_amount := least(round(coalesce(reduction, 0), 2), NEW.total_amount);
  NEW.final_amount := NEW.total_amount - NEW.discount_amount;
 END IF;
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS z_prepare_student_fee ON public.student_fees;
CREATE TRIGGER z_prepare_student_fee BEFORE INSERT ON public.student_fees FOR EACH ROW EXECUTE FUNCTION public.prepare_student_fee();

-- One charge for each frequency in the plan, so a yearly item is not billed inside a monthly one.
CREATE OR REPLACE FUNCTION public.assign_fee_plan(p_structure uuid, p_students uuid[], p_amounts jsonb DEFAULT NULL, p_use_saved_monthly boolean DEFAULT true)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
 plan public.fee_structures%ROWTYPE;
 person public.students%ROWTYPE;
 part record;
 charge numeric;
 added integer := 0;
 this_month date := date_trunc('month', now() AT TIME ZONE 'Asia/Kolkata')::date;
BEGIN
 IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'Administrator access required' USING ERRCODE = '42501'; END IF;
 SELECT * INTO plan FROM public.fee_structures WHERE id = p_structure AND is_active;
 IF NOT FOUND THEN RAISE EXCEPTION 'Choose an active fee plan'; END IF;
 IF NOT EXISTS (SELECT 1 FROM public.fee_structure_items WHERE fee_structure_id = p_structure) THEN RAISE EXCEPTION 'This fee plan has no items. Add them first'; END IF;
 PERFORM pg_advisory_xact_lock(hashtext('monthly_student_billing'));

 FOR person IN SELECT * FROM public.students WHERE id = ANY (p_students) AND enrollment_status = 'active' LOOP
  -- A charge made before plans were split covers the whole plan.
  CONTINUE WHEN EXISTS (SELECT 1 FROM public.student_fees WHERE student_id = person.id AND fee_structure_id = p_structure AND billing_frequency IS NULL);
  FOR part IN
   SELECT frequency, sum(amount) AS amount, bool_and(fee_type = 'tuition') AS tuition
   FROM public.fee_structure_items WHERE fee_structure_id = p_structure GROUP BY frequency
  LOOP
   CONTINUE WHEN EXISTS (SELECT 1 FROM public.student_fees WHERE student_id = person.id AND fee_structure_id = p_structure AND billing_frequency = part.frequency);
   charge := coalesce((p_amounts ->> part.frequency::text)::numeric,
    CASE WHEN p_use_saved_monthly AND part.frequency = 'monthly' AND part.tuition THEN person.monthly_fee END, part.amount);
   IF charge < 0 OR charge <> round(charge, 2) THEN RAISE EXCEPTION 'Enter amounts of 0 or more with at most two decimal places' USING ERRCODE = '23514'; END IF;
   CONTINUE WHEN charge = 0;
   INSERT INTO public.student_fees (student_id, fee_structure_id, total_amount, discount_amount, final_amount, academic_year, billing_month, billing_frequency)
   VALUES (person.id, p_structure, charge, 0, charge, plan.academic_year, CASE WHEN part.frequency = 'monthly' THEN this_month END, part.frequency)
   ON CONFLICT (student_id, billing_month) WHERE billing_month IS NOT NULL DO NOTHING;
   CONTINUE WHEN NOT FOUND;
   added := added + 1;
   IF part.frequency = 'monthly' THEN
    UPDATE public.students SET monthly_fee = charge, monthly_fee_structure_id = p_structure WHERE id = person.id;
   END IF;
  END LOOP;
 END LOOP;
 RETURN added;
END $$;
REVOKE ALL ON FUNCTION public.assign_fee_plan(uuid, uuid[], jsonb, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.assign_fee_plan(uuid, uuid[], jsonb, boolean) TO authenticated, service_role;

-- Late fee rules did nothing until now. They are switched off so that each one starts only when an administrator turns it on.
ALTER TABLE public.late_fee_config ADD COLUMN IF NOT EXISTS applies_from date NOT NULL DEFAULT (now() AT TIME ZONE 'Asia/Kolkata')::date;
COMMENT ON COLUMN public.late_fee_config.applies_from IS 'Only charges due on or after this day get the late fee.';
UPDATE public.late_fee_config SET is_active = false WHERE is_active;
CREATE OR REPLACE FUNCTION public.start_late_fee_rule() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
 NEW.applies_from := (now() AT TIME ZONE 'Asia/Kolkata')::date;
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS start_late_fee_rule ON public.late_fee_config;
CREATE TRIGGER start_late_fee_rule BEFORE UPDATE ON public.late_fee_config
 FOR EACH ROW WHEN (NEW.is_active AND NOT coalesce(OLD.is_active, false)) EXECUTE FUNCTION public.start_late_fee_rule();

CREATE OR REPLACE FUNCTION public.apply_late_fees() RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
 today date := (now() AT TIME ZONE 'Asia/Kolkata')::date;
 charge record;
 owed numeric;
 extra numeric;
 applied integer := 0;
BEGIN
 FOR charge IN
  SELECT f.id, f.final_amount, rule.late_fee_type, rule.late_fee_value, rule.max_late_fee
  FROM public.student_fees f
  JOIN public.students s ON s.id = f.student_id AND s.enrollment_status = 'active'
  JOIN LATERAL (SELECT * FROM public.late_fee_config c WHERE c.is_active AND (c.fee_structure_id = f.fee_structure_id OR c.fee_structure_id IS NULL)
   ORDER BY c.fee_structure_id IS NULL, c.created_at DESC, c.id LIMIT 1) rule ON true
  WHERE f.late_fee_applied_on IS NULL AND f.due_date >= rule.applies_from AND f.due_date + rule.grace_period_days < today
   -- Money given back is not a family paying late.
   AND NOT EXISTS (SELECT 1 FROM public.fee_payments p WHERE p.student_fee_id = f.id AND p.amount < 0)
  FOR UPDATE OF f
 LOOP
  SELECT charge.final_amount - coalesce(sum(amount), 0) INTO owed FROM public.fee_payments WHERE student_fee_id = charge.id;
  CONTINUE WHEN owed <= 0;
  extra := CASE charge.late_fee_type WHEN 'percentage' THEN round(owed * charge.late_fee_value / 100, 2) ELSE charge.late_fee_value END;
  extra := least(extra, coalesce(charge.max_late_fee, extra));
  CONTINUE WHEN extra <= 0;
  UPDATE public.student_fees SET late_fee_amount = extra, final_amount = final_amount + extra, late_fee_applied_on = today WHERE id = charge.id;
  applied := applied + 1;
 END LOOP;
 RETURN applied;
END $$;
REVOKE ALL ON FUNCTION public.apply_late_fees(), public.prepare_student_fee(), public.start_late_fee_rule() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.apply_late_fees() TO service_role;
DO $$
BEGIN
 -- 01:00 in India, every day.
 IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
  PERFORM cron.schedule('apply-late-fees', '30 19 * * *', 'SELECT public.apply_late_fees()');
 END IF;
END $$;

-- Receipt numbers restart each school year; refunds have their own series.
CREATE TABLE IF NOT EXISTS public.receipt_counters (series text PRIMARY KEY, last_number integer NOT NULL);
ALTER TABLE public.receipt_counters ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.receipt_counters FROM PUBLIC, anon, authenticated;
ALTER TABLE public.fee_payments ADD COLUMN IF NOT EXISTS receipt_number text;

CREATE OR REPLACE FUNCTION public.receipt_series(p_amount numeric, p_paid_at timestamptz) RETURNS text
LANGUAGE sql STABLE SET search_path = public AS $$
 SELECT CASE WHEN p_amount < 0 THEN 'RF/' ELSE 'R/' END || start_year || '-' || lpad(((start_year + 1) % 100)::text, 2, '0')
 FROM (SELECT extract(year FROM (p_paid_at AT TIME ZONE 'Asia/Kolkata') - interval '3 months')::int AS start_year) year $$;

WITH numbered AS (
 SELECT id, public.receipt_series(amount, payment_date) AS series,
  row_number() OVER (PARTITION BY public.receipt_series(amount, payment_date) ORDER BY payment_date, created_at, id) AS place
 FROM public.fee_payments
), written AS (
 UPDATE public.fee_payments p SET receipt_number = n.series || '/' || lpad(n.place::text, greatest(4, length(n.place::text)), '0')
 FROM numbered n WHERE n.id = p.id AND p.receipt_number IS NULL
)
INSERT INTO public.receipt_counters (series, last_number) SELECT series, max(place) FROM numbered GROUP BY series
ON CONFLICT (series) DO NOTHING;

CREATE OR REPLACE FUNCTION public.number_receipt() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE run text; place integer;
BEGIN
 IF TG_OP = 'UPDATE' THEN
  NEW.receipt_number := OLD.receipt_number;
  RETURN NEW;
 END IF;
 run := public.receipt_series(NEW.amount, coalesce(NEW.payment_date, now()));
 INSERT INTO public.receipt_counters AS c (series, last_number) VALUES (run, 1)
 ON CONFLICT (series) DO UPDATE SET last_number = c.last_number + 1 RETURNING last_number INTO place;
 NEW.receipt_number := run || '/' || lpad(place::text, greatest(4, length(place::text)), '0');
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS number_receipt ON public.fee_payments;
CREATE TRIGGER number_receipt BEFORE INSERT OR UPDATE ON public.fee_payments FOR EACH ROW EXECUTE FUNCTION public.number_receipt();
REVOKE ALL ON FUNCTION public.number_receipt(), public.receipt_series(numeric, timestamptz) FROM PUBLIC, anon, authenticated;
ALTER TABLE public.fee_payments ALTER COLUMN receipt_number SET NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS fee_payments_receipt_number_key ON public.fee_payments (receipt_number);
