-- One place that works out every report, for the page and for the scheduled emails.

CREATE OR REPLACE FUNCTION public.report_period(p_filters jsonb, OUT date_from date, OUT date_to date)
LANGUAGE plpgsql STABLE SET search_path = public AS $$
DECLARE
 today date := (now() AT TIME ZONE 'Asia/Kolkata')::date;
 school_year date := make_date(extract(year FROM today)::int - CASE WHEN extract(month FROM today) < 4 THEN 1 ELSE 0 END, 4, 1);
BEGIN
 CASE coalesce(p_filters->>'period', 'all')
  WHEN 'all' THEN NULL;
  WHEN 'today' THEN date_from := today; date_to := today;
  WHEN 'yesterday' THEN date_from := today - 1; date_to := today - 1;
  WHEN 'last_7_days' THEN date_from := today - 7; date_to := today - 1;
  WHEN 'this_month' THEN date_from := date_trunc('month', today)::date; date_to := today;
  WHEN 'last_month' THEN date_from := (date_trunc('month', today) - interval '1 month')::date; date_to := date_trunc('month', today)::date - 1;
  WHEN 'this_school_year' THEN date_from := school_year; date_to := (school_year + interval '1 year')::date - 1;
  WHEN 'last_school_year' THEN date_from := (school_year - interval '1 year')::date; date_to := school_year - 1;
  WHEN 'custom' THEN date_from := nullif(p_filters->>'from', '')::date; date_to := nullif(p_filters->>'to', '')::date;
  ELSE RAISE EXCEPTION 'Unknown period';
 END CASE;
 IF date_from > date_to THEN RAISE EXCEPTION 'The first day must not be after the last day'; END IF;
END $$;

-- Runs with the caller's own access, so the row access rules decide what a person can put in a report.
CREATE OR REPLACE FUNCTION public.run_report(p_report text, p_filters jsonb DEFAULT '{}') RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path = public AS $$
DECLARE
 d_from date; d_to date;
 f_class uuid := nullif(p_filters->>'class_id', '')::uuid;
 f_grade text := nullif(p_filters->>'grade', '');
 f_subject text := nullif(p_filters->>'subject', '');
 columns jsonb; result jsonb; totals jsonb;
BEGIN
 SELECT p.date_from, p.date_to INTO d_from, d_to FROM report_period(p_filters) p;
 d_from := coalesce(d_from, '-infinity'); d_to := coalesce(d_to, 'infinity');

 CASE p_report
 WHEN 'fee_collection' THEN
  columns := '[["Date","date"],["Receipt","text"],["Student ID","text"],["Student","text"],["Grade","text"],["Fee plan","text"],["Method","text"],["Amount","money"]]';
  SELECT jsonb_agg(jsonb_build_array(x.paid_on, x.receipt_number, x.code, x.full_name, x.grade, x.plan, x.payment_method, x.amount) ORDER BY x.payment_date, x.receipt_number),
   jsonb_build_array('Total', null, null, null, null, null, null, coalesce(sum(x.amount), 0)) INTO result, totals
  FROM (SELECT (p.payment_date AT TIME ZONE 'Asia/Kolkata')::date AS paid_on, p.payment_date, p.receipt_number, s.student_id AS code, s.full_name, s.grade, fs.name AS plan,
    CASE p.payment_method WHEN 'upi' THEN 'UPI' WHEN 'check' THEN 'Cheque' WHEN 'razorpay' THEN 'Online' ELSE upper(left(p.payment_method, 1)) || replace(substr(p.payment_method, 2), '_', ' ') END AS payment_method,
    p.amount + coalesce(p.late_fee, 0) AS amount
   FROM fee_payments p JOIN students s ON s.id = p.student_id LEFT JOIN student_fees f ON f.id = p.student_fee_id LEFT JOIN fee_structures fs ON fs.id = f.fee_structure_id
   WHERE (f_grade IS NULL OR s.grade = f_grade) AND (f_class IS NULL OR EXISTS (SELECT 1 FROM student_classes sc WHERE sc.student_id = s.id AND sc.class_id = f_class))) x
  WHERE x.paid_on BETWEEN d_from AND d_to;

 WHEN 'monthly_collection' THEN
  columns := '[["Month","text"],["Payments","number"],["Received","money"],["Refunded","money"],["Net","money"]]';
  SELECT jsonb_agg(jsonb_build_array(to_char(x.month, 'FMMonth YYYY'), x.payments, x.received, x.refunded, x.received - x.refunded) ORDER BY x.month),
   jsonb_build_array('Total', coalesce(sum(x.payments), 0), coalesce(sum(x.received), 0), coalesce(sum(x.refunded), 0), coalesce(sum(x.received - x.refunded), 0)) INTO result, totals
  FROM (SELECT date_trunc('month', y.paid_on)::date AS month, count(*) FILTER (WHERE y.amount > 0) AS payments,
    coalesce(sum(y.amount) FILTER (WHERE y.amount > 0), 0) AS received, coalesce(-sum(y.amount) FILTER (WHERE y.amount < 0), 0) AS refunded
   FROM (SELECT (p.payment_date AT TIME ZONE 'Asia/Kolkata')::date AS paid_on, p.amount + coalesce(p.late_fee, 0) AS amount
    FROM fee_payments p JOIN students s ON s.id = p.student_id
    WHERE (f_grade IS NULL OR s.grade = f_grade) AND (f_class IS NULL OR EXISTS (SELECT 1 FROM student_classes sc WHERE sc.student_id = s.id AND sc.class_id = f_class))) y
   WHERE y.paid_on BETWEEN d_from AND d_to GROUP BY 1) x;

 WHEN 'outstanding_fees' THEN
  columns := '[["Student ID","text"],["Student","text"],["Grade","text"],["Fee plan","text"],["For","text"],["Due date","date"],["Days late","number"],["Billed","money"],["Paid","money"],["Owed","money"]]';
  SELECT jsonb_agg(jsonb_build_array(x.code, x.full_name, x.grade, x.plan, x.charge, x.due_date, greatest(0, (now() AT TIME ZONE 'Asia/Kolkata')::date - x.due_date), x.final_amount, x.paid, x.final_amount - x.paid) ORDER BY x.due_date, x.full_name, x.id),
   jsonb_build_array('Total', null, null, null, null, null, null, coalesce(sum(x.final_amount), 0), coalesce(sum(x.paid), 0), coalesce(sum(x.final_amount - x.paid), 0)) INTO result, totals
  FROM (SELECT f.id, s.student_id AS code, s.full_name, s.grade, fs.name AS plan, f.due_date, f.final_amount,
    CASE WHEN f.billing_month IS NOT NULL THEN to_char(f.billing_month, 'FMMonth YYYY') ELSE coalesce(f.academic_year, '') END AS charge,
    coalesce((SELECT sum(p.amount) FROM fee_payments p WHERE p.student_fee_id = f.id), 0) AS paid
   FROM student_fees f JOIN students s ON s.id = f.student_id LEFT JOIN fee_structures fs ON fs.id = f.fee_structure_id
   WHERE f.due_date BETWEEN d_from AND d_to AND (f_grade IS NULL OR s.grade = f_grade)
    AND (f_class IS NULL OR EXISTS (SELECT 1 FROM student_classes sc WHERE sc.student_id = s.id AND sc.class_id = f_class))) x
  WHERE x.final_amount > x.paid;

 WHEN 'test_results', 'subject_averages' THEN
  WITH results AS (
   SELECT (coalesce(r.submitted_at, r.created_at) AT TIME ZONE 'Asia/Kolkata')::date AS taken_on, r.id, r.test_id, r.student_id, r.obtained_marks, r.total_marks, r.percentage, r.grade
   FROM test_submissions r WHERE r.status = 'graded' AND r.obtained_marks IS NOT NULL
   UNION ALL
   SELECT (r.created_at AT TIME ZONE 'Asia/Kolkata')::date, r.id, r.test_id, r.student_id, r.obtained_marks, r.total_marks, r.percentage, r.grade FROM offline_test_scores r
  ), chosen AS (
   SELECT r.*, s.student_id AS code, s.full_name, c.name AS class_name, t.title, t.subject
   FROM results r JOIN students s ON s.id = r.student_id JOIN tests t ON t.id = r.test_id LEFT JOIN classes c ON c.id = t.class_id
   WHERE r.taken_on BETWEEN d_from AND d_to AND (f_grade IS NULL OR s.grade = f_grade) AND (f_class IS NULL OR t.class_id = f_class) AND (f_subject IS NULL OR t.subject = f_subject)
  )
  SELECT CASE p_report WHEN 'test_results' THEN
    (SELECT jsonb_agg(jsonb_build_array(taken_on, code, full_name, class_name, title, subject, obtained_marks, total_marks, round(percentage, 1), grade) ORDER BY taken_on, title, full_name, id) FROM chosen)
   ELSE (SELECT jsonb_agg(jsonb_build_array(subject, results, average, highest, lowest) ORDER BY subject) FROM
    (SELECT subject, count(*) AS results, round(avg(percentage), 1) AS average, round(max(percentage), 1) AS highest, round(min(percentage), 1) AS lowest FROM chosen GROUP BY subject) y) END
  INTO result;
  columns := CASE p_report WHEN 'test_results' THEN '[["Date","date"],["Student ID","text"],["Student","text"],["Class","text"],["Test","text"],["Subject","text"],["Marks","number"],["Out of","number"],["Percentage","percent"],["Grade","text"]]'::jsonb
   ELSE '[["Subject","text"],["Results","number"],["Average","percent"],["Highest","percent"],["Lowest","percent"]]'::jsonb END;

 WHEN 'attendance_summary' THEN
  -- The same rule as summariseAttendance in the app: late counts as attended, excused days are left out.
  columns := '[["Student ID","text"],["Student","text"],["Class","text"],["Present","number"],["Late","number"],["Absent","number"],["Excused","number"],["Attendance","percent"]]';
  SELECT jsonb_agg(jsonb_build_array(x.code, x.full_name, x.class_name, x.present, x.late, x.absent, x.excused,
    round((x.present + x.late) * 100.0 / nullif(x.present + x.late + x.absent, 0), 1)) ORDER BY x.class_name, x.full_name, x.student_id) INTO result
  FROM (SELECT a.student_id, s.student_id AS code, s.full_name, c.name AS class_name, count(*) FILTER (WHERE a.status = 'present') AS present, count(*) FILTER (WHERE a.status = 'late') AS late,
    count(*) FILTER (WHERE a.status = 'absent') AS absent, count(*) FILTER (WHERE a.status = 'excused') AS excused
   FROM attendance_records a JOIN students s ON s.id = a.student_id JOIN classes c ON c.id = a.class_id
   WHERE a.attendance_date BETWEEN d_from AND d_to AND (f_grade IS NULL OR s.grade = f_grade) AND (f_class IS NULL OR a.class_id = f_class)
   GROUP BY a.student_id, s.student_id, s.full_name, a.class_id, c.name) x;

 WHEN 'attendance_register' THEN
  columns := '[["Date","date"],["Class","text"],["Student ID","text"],["Student","text"],["Status","text"],["Notes","text"]]';
  SELECT jsonb_agg(jsonb_build_array(a.attendance_date, c.name, s.student_id, s.full_name, initcap(a.status::text), a.notes) ORDER BY a.attendance_date, c.name, s.full_name, a.id) INTO result
  FROM attendance_records a JOIN students s ON s.id = a.student_id JOIN classes c ON c.id = a.class_id
  WHERE a.attendance_date BETWEEN d_from AND d_to AND (f_grade IS NULL OR s.grade = f_grade) AND (f_class IS NULL OR a.class_id = f_class);

 WHEN 'students' THEN
  columns := '[["Student ID","text"],["Student","text"],["Grade","text"],["Board","text"],["Classes","text"],["Status","text"],["Joined","date"],["Email","text"],["Phone","text"]]';
  SELECT jsonb_agg(jsonb_build_array(s.student_id, s.full_name, s.grade, s.board, x.classes, initcap(s.enrollment_status::text), (s.created_at AT TIME ZONE 'Asia/Kolkata')::date, s.email, s.phone) ORDER BY s.full_name, s.id) INTO result
  FROM students s CROSS JOIN LATERAL (SELECT string_agg(c.name, ', ' ORDER BY c.name) AS classes FROM student_classes sc JOIN classes c ON c.id = sc.class_id WHERE sc.student_id = s.id) x
  WHERE (s.created_at AT TIME ZONE 'Asia/Kolkata')::date BETWEEN d_from AND d_to AND (f_grade IS NULL OR s.grade = f_grade)
   AND (f_class IS NULL OR EXISTS (SELECT 1 FROM student_classes sc WHERE sc.student_id = s.id AND sc.class_id = f_class));

 WHEN 'classes' THEN
  columns := '[["Class","text"],["Grade","text"],["Section","text"],["School year","text"],["Teacher","text"],["Students","number"]]';
  SELECT jsonb_agg(jsonb_build_array(c.name, c.grade, c.section, c.academic_year, t.full_name, (SELECT count(*) FROM student_classes sc WHERE sc.class_id = c.id)) ORDER BY c.name, c.id) INTO result
  FROM classes c LEFT JOIN teachers t ON t.id = c.teacher_id WHERE f_grade IS NULL OR c.grade = f_grade;

 WHEN 'teachers' THEN
  columns := '[["Teacher","text"],["Email","text"],["Phone","text"],["Classes","text"],["Joined","date"]]';
  SELECT jsonb_agg(jsonb_build_array(t.full_name, t.email, t.phone, (SELECT string_agg(c.name, ', ' ORDER BY c.name) FROM classes c WHERE c.teacher_id = t.id), (t.created_at AT TIME ZONE 'Asia/Kolkata')::date) ORDER BY t.full_name, t.id) INTO result
  FROM teachers t;

 ELSE RAISE EXCEPTION 'Unknown report';
 END CASE;

 RETURN jsonb_build_object('columns', columns, 'rows', coalesce(result, '[]'), 'totals', CASE WHEN result IS NOT NULL THEN totals END,
  'from', CASE WHEN isfinite(d_from) THEN d_from END, 'to', CASE WHEN isfinite(d_to) THEN d_to END);
END $$;
REVOKE ALL ON FUNCTION public.run_report(text, jsonb), public.report_period(jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.run_report(text, jsonb), public.report_period(jsonb) TO authenticated, service_role;

-- Scheduled reports are written with full access, so only administrators may set them up.
DROP POLICY IF EXISTS "Teachers can manage their scheduled reports" ON public.scheduled_reports;
DROP POLICY IF EXISTS "Users can view their scheduled reports" ON public.scheduled_reports;
DROP POLICY IF EXISTS "Teachers can create and manage their own reports" ON public.report_configurations;
DROP POLICY IF EXISTS "Users can view public report configurations" ON public.report_configurations;

-- Schedules saved by the old page never sent anything. They stay off instead of starting to send by surprise.
UPDATE public.scheduled_reports SET is_active = false, next_run_at = NULL;

-- 07:00 in India: every day, on Mondays, or on the 1st.
CREATE OR REPLACE FUNCTION public.next_report_run(p_type text) RETURNS timestamptz
LANGUAGE sql STABLE SET search_path = public AS $$
 WITH india AS (SELECT now() AT TIME ZONE 'Asia/Kolkata' AS local)
 SELECT (CASE p_type
   WHEN 'weekly' THEN CASE WHEN date_trunc('week', local) + interval '7 hours' > local THEN date_trunc('week', local) ELSE date_trunc('week', local) + interval '7 days' END
   WHEN 'monthly' THEN CASE WHEN date_trunc('month', local) + interval '7 hours' > local THEN date_trunc('month', local) ELSE date_trunc('month', local) + interval '1 month' END
   ELSE CASE WHEN date_trunc('day', local) + interval '7 hours' > local THEN date_trunc('day', local) ELSE date_trunc('day', local) + interval '1 day' END
  END + interval '7 hours') AT TIME ZONE 'Asia/Kolkata' FROM india
$$;

CREATE OR REPLACE FUNCTION public.plan_scheduled_report() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
 IF NEW.is_active AND (NEW.report_config_id IS NULL OR NEW.schedule_type NOT IN ('daily', 'weekly', 'monthly') OR jsonb_typeof(NEW.recipients) <> 'array'
  OR jsonb_array_length(NEW.recipients) NOT BETWEEN 1 AND 10
  OR EXISTS (SELECT 1 FROM jsonb_array_elements_text(NEW.recipients) r WHERE r !~ '^[^@\s,;<>]+@[^@\s,;<>]+\.[^@\s,;<>]+$')) THEN
  RAISE EXCEPTION 'Choose a report, how often to send it, and 1 to 10 email addresses';
 END IF;
 IF NOT NEW.is_active THEN NEW.next_run_at := NULL;
 ELSIF TG_OP = 'INSERT' OR NOT OLD.is_active OR OLD.schedule_type <> NEW.schedule_type OR NEW.next_run_at IS NULL THEN NEW.next_run_at := next_report_run(NEW.schedule_type);
 END IF;
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS plan_scheduled_report ON public.scheduled_reports;
CREATE TRIGGER plan_scheduled_report BEFORE INSERT OR UPDATE ON public.scheduled_reports FOR EACH ROW EXECUTE FUNCTION public.plan_scheduled_report();

-- Hands each due report to one caller and moves it to its next date first, so a repeated call never sends it twice.
CREATE OR REPLACE FUNCTION public.claim_scheduled_reports(p_schedule uuid DEFAULT NULL)
RETURNS TABLE (run_id uuid, name text, recipients jsonb, report text, filters jsonb)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE item record;
BEGIN
 FOR item IN SELECT s.id, s.name, s.recipients, s.schedule_type, c.id AS config, c.category, c.filters FROM scheduled_reports s JOIN report_configurations c ON c.id = s.report_config_id
  WHERE CASE WHEN p_schedule IS NOT NULL THEN s.id = p_schedule ELSE s.is_active AND s.next_run_at <= now() END
   AND has_role(s.created_by, 'admin') ORDER BY s.next_run_at LIMIT 20 FOR UPDATE OF s SKIP LOCKED
 LOOP
  UPDATE scheduled_reports SET last_run_at = now(), next_run_at = CASE WHEN is_active THEN next_report_run(schedule_type) END WHERE id = item.id;
  INSERT INTO report_runs (report_config_id, scheduled_report_id, status) VALUES (item.config, item.id, 'running') RETURNING id INTO run_id;
  name := item.name; recipients := item.recipients; report := item.category; filters := coalesce(item.filters, '{}');
  RETURN NEXT;
 END LOOP;
END $$;
REVOKE ALL ON FUNCTION public.claim_scheduled_reports(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_scheduled_reports(uuid) TO service_role;

-- Lets the database's own timer call a backend function. The key is made here and never leaves the backend.
CREATE TABLE IF NOT EXISTS public.job_settings (
 id boolean PRIMARY KEY DEFAULT true CHECK (id),
 functions_url text NOT NULL,
 job_key text NOT NULL DEFAULT replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '')
);
ALTER TABLE public.job_settings ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.job_settings FROM PUBLIC, anon, authenticated;
INSERT INTO public.job_settings (functions_url) VALUES ('https://mbohzwhnjtdryelgakda.supabase.co/functions/v1') ON CONFLICT DO NOTHING;

CREATE OR REPLACE FUNCTION public.is_job_key(p_key text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$ SELECT EXISTS (SELECT 1 FROM job_settings WHERE job_key = p_key) $$;
CREATE OR REPLACE FUNCTION public.call_job(p_function text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE settings job_settings;
BEGIN
 SELECT * INTO STRICT settings FROM job_settings;
 PERFORM net.http_post(url := settings.functions_url || '/' || p_function, body := '{}'::jsonb,
  headers := jsonb_build_object('Content-Type', 'application/json', 'x-job-key', settings.job_key), timeout_milliseconds := 60000);
END $$;
REVOKE ALL ON FUNCTION public.is_job_key(text), public.call_job(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.is_job_key(text) TO service_role;

DO $$
BEGIN
 IF EXISTS (SELECT 1 FROM pg_available_extensions WHERE name = 'pg_net') THEN CREATE EXTENSION IF NOT EXISTS pg_net; END IF;
 -- 07:05 in India, every day.
 IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
  PERFORM cron.schedule('send-scheduled-reports', '35 1 * * *', $job$SELECT public.call_job('send-scheduled-reports') WHERE EXISTS (SELECT 1 FROM public.scheduled_reports WHERE is_active AND next_run_at <= now())$job$);
 END IF;
END $$;
