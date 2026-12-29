-- Report cards prepared from recorded marks and attendance, one-off class changes, and alerts for both.

ALTER TABLE public.report_cards
 ADD COLUMN IF NOT EXISTS date_from date,
 ADD COLUMN IF NOT EXISTS date_to date,
 ADD COLUMN IF NOT EXISTS subjects jsonb NOT NULL DEFAULT '[]',
 ADD COLUMN IF NOT EXISTS attendance jsonb,
 ADD COLUMN IF NOT EXISTS published_at timestamptz;
-- Families could already open every existing card, so those stay visible.
UPDATE public.report_cards SET published_at = coalesce(created_at, now()) WHERE published_at IS NULL;
CREATE INDEX IF NOT EXISTS report_cards_term ON public.report_cards (student_id, academic_year, term);

DROP POLICY IF EXISTS "Admins and teachers can manage report cards" ON public.report_cards;
DROP POLICY IF EXISTS "Students and parents can view own report cards" ON public.report_cards;
CREATE POLICY "Staff can view report cards" ON public.report_cards FOR SELECT TO authenticated
 USING (has_role(auth.uid(), 'admin') OR (has_role(auth.uid(), 'teacher') AND teacher_has_students_in_class(auth.uid(), student_id)));
CREATE POLICY "Staff can write remarks" ON public.report_cards FOR UPDATE TO authenticated
 USING (has_role(auth.uid(), 'admin') OR (has_role(auth.uid(), 'teacher') AND teacher_has_students_in_class(auth.uid(), student_id)))
 WITH CHECK (has_role(auth.uid(), 'admin') OR (has_role(auth.uid(), 'teacher') AND teacher_has_students_in_class(auth.uid(), student_id)));
CREATE POLICY "Admins can delete report cards" ON public.report_cards FOR DELETE TO authenticated USING (has_role(auth.uid(), 'admin'));
CREATE POLICY "Families can view published report cards" ON public.report_cards FOR SELECT TO authenticated
 USING (published_at IS NOT NULL AND (parent_has_access_to_student(auth.uid(), student_id)
  OR EXISTS (SELECT 1 FROM students s WHERE s.id = report_cards.student_id AND s.user_id = auth.uid())));
-- Marks and attendance on a card come from the database. People write only the remarks.
REVOKE INSERT, UPDATE, TRUNCATE ON public.report_cards FROM anon, authenticated;
GRANT UPDATE (teacher_remarks, principal_remarks) ON public.report_cards TO authenticated;

CREATE OR REPLACE FUNCTION public.protect_report_card() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
 IF NEW.teacher_remarks IS NOT DISTINCT FROM OLD.teacher_remarks AND NEW.principal_remarks IS NOT DISTINCT FROM OLD.principal_remarks THEN RETURN NEW; END IF;
 IF OLD.published_at IS NOT NULL AND NEW.published_at IS NOT NULL THEN RAISE EXCEPTION 'Take the report card back before changing its remarks'; END IF;
 IF NEW.principal_remarks IS DISTINCT FROM OLD.principal_remarks AND auth.uid() IS NOT NULL AND NOT has_role(auth.uid(), 'admin') THEN
  RAISE EXCEPTION 'Only an administrator can write the principal''s remarks' USING ERRCODE = '42501';
 END IF;
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS protect_report_card ON public.report_cards;
CREATE TRIGGER protect_report_card BEFORE UPDATE ON public.report_cards FOR EACH ROW EXECUTE FUNCTION public.protect_report_card();

-- Fills in a card for every active student of a class. Remarks are kept, and published cards are left alone.
CREATE OR REPLACE FUNCTION public.prepare_report_cards(p_class uuid, p_term text, p_year text, p_from date, p_to date) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE child record; card uuid; marks jsonb; days jsonb; overall numeric; done integer := 0;
BEGIN
 IF NOT (has_role(auth.uid(), 'admin') OR (has_role(auth.uid(), 'teacher') AND teacher_has_access_to_class(auth.uid(), p_class))) THEN
  RAISE EXCEPTION 'You can prepare report cards only for classes you teach' USING ERRCODE = '42501';
 END IF;
 IF coalesce(trim(p_term), '') = '' OR length(p_term) > 60 OR p_year !~ '^\d{4}-\d{2}$' OR p_from IS NULL OR p_to IS NULL OR p_from > p_to THEN
  RAISE EXCEPTION 'Give the term a name, a school year such as 2026-27, and a first and last day';
 END IF;
 PERFORM pg_advisory_xact_lock(hashtext('report_cards'));
 FOR child IN SELECT s.id FROM student_classes sc JOIN students s ON s.id = sc.student_id WHERE sc.class_id = p_class AND s.enrollment_status = 'active' LOOP
  SELECT id INTO card FROM report_cards WHERE student_id = child.id AND academic_year = p_year AND term = trim(p_term) ORDER BY created_at DESC LIMIT 1;
  IF FOUND AND (SELECT published_at IS NOT NULL FROM report_cards WHERE id = card) THEN CONTINUE; END IF;

  -- The same results as everywhere else: final online tests and offline scores. Each subject counts the same in the overall figure.
  SELECT jsonb_agg(jsonb_build_object('subject', x.subject, 'tests', x.tests, 'percentage', x.percentage, 'grade', letter_grade(x.percentage)) ORDER BY x.subject), round(avg(x.percentage), 1)
   INTO marks, overall
  FROM (SELECT t.subject, count(*) AS tests, round(avg(r.percentage), 1) AS percentage FROM (
    SELECT test_id, percentage, coalesce(submitted_at, created_at) AS taken FROM test_submissions WHERE student_id = child.id AND status = 'graded' AND obtained_marks IS NOT NULL
    UNION ALL SELECT test_id, percentage, created_at FROM offline_test_scores WHERE student_id = child.id) r
   JOIN tests t ON t.id = r.test_id WHERE (r.taken AT TIME ZONE 'Asia/Kolkata')::date BETWEEN p_from AND p_to GROUP BY t.subject) x;
  SELECT jsonb_build_object('attended', count(*) FILTER (WHERE status IN ('present', 'late')), 'counted', count(*) FILTER (WHERE status <> 'excused'),
    'percentage', round(count(*) FILTER (WHERE status IN ('present', 'late')) * 100.0 / nullif(count(*) FILTER (WHERE status <> 'excused'), 0), 1)) INTO days
  FROM attendance_records WHERE student_id = child.id AND attendance_date BETWEEN p_from AND p_to;

  IF card IS NULL THEN INSERT INTO report_cards (student_id, term, academic_year) VALUES (child.id, trim(p_term), p_year) RETURNING id INTO card; END IF;
  UPDATE report_cards SET date_from = p_from, date_to = p_to, subjects = coalesce(marks, '[]'), attendance = days, overall_percentage = overall,
   overall_grade = CASE WHEN overall IS NOT NULL THEN letter_grade(overall) END, generated_date = (now() AT TIME ZONE 'Asia/Kolkata')::date,
   generated_by = (SELECT id FROM profiles WHERE id = auth.uid()) WHERE id = card;
  done := done + 1;
 END LOOP;
 RETURN done;
END $$;

-- Shows cards to families, or takes them back.
CREATE OR REPLACE FUNCTION public.publish_report_cards(p_cards uuid[], p_publish boolean) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE card record; done integer := 0;
BEGIN
 FOR card IN UPDATE report_cards c SET published_at = CASE WHEN p_publish THEN now() END FROM students s
  WHERE s.id = c.student_id AND c.id = ANY (p_cards) AND (c.published_at IS NOT NULL) <> p_publish
   AND (has_role(auth.uid(), 'admin') OR (has_role(auth.uid(), 'teacher') AND teacher_has_students_in_class(auth.uid(), c.student_id)))
  RETURNING c.id, c.student_id, c.term, c.academic_year, s.full_name LOOP
  IF p_publish THEN
   PERFORM notify_family(card.student_id, 'result', 'Report card: ' || card.term, card.full_name || '''s report card for ' || card.term || ', ' || card.academic_year || ' is ready.', '/parent/reports', 'card:' || card.id,
    'Your report card for ' || card.term || ', ' || card.academic_year || ' is ready.', '/student/reports');
  END IF;
  done := done + 1;
 END LOOP;
 RETURN done;
END $$;
REVOKE ALL ON FUNCTION public.prepare_report_cards(uuid, text, text, date, date), public.publish_report_cards(uuid[], boolean), public.protect_report_card() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.prepare_report_cards(uuid, text, text, date, date), public.publish_report_cards(uuid[], boolean) TO authenticated;

-- One class on one day: moved to another time, or cancelled. The weekly times stay as they are.
CREATE TABLE IF NOT EXISTS public.class_changes (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 class_id uuid NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
 class_date date NOT NULL,
 cancelled boolean NOT NULL DEFAULT false,
 new_date date,
 new_start time,
 new_end time,
 note text CHECK (length(note) <= 300),
 created_by uuid DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE SET NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE (class_id, class_date),
 CHECK (CASE WHEN cancelled THEN num_nonnulls(new_date, new_start, new_end) = 0 ELSE num_nulls(new_date, new_start, new_end) = 0 AND new_start < new_end END)
);
ALTER TABLE public.class_changes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.class_changes FROM PUBLIC, anon;
CREATE POLICY "Admins manage class changes" ON public.class_changes TO authenticated USING (has_role(auth.uid(), 'admin')) WITH CHECK (has_role(auth.uid(), 'admin'));
CREATE POLICY "People see changes to their classes" ON public.class_changes FOR SELECT TO authenticated
 USING (teacher_has_access_to_class(auth.uid(), class_id) OR student_has_access_to_class(auth.uid(), class_id) OR parent_has_access_to_class(class_id));

CREATE OR REPLACE FUNCTION public.alert_types() RETURNS TABLE (type text, email_default boolean)
LANGUAGE sql IMMUTABLE SET search_path = public AS $$
 VALUES ('absence', true), ('fee', true), ('result', true), ('timetable', true), ('homework', false), ('event', false), ('announcement', false), ('message', false)
$$;

CREATE OR REPLACE FUNCTION public.clock(p_time time) RETURNS text
LANGUAGE sql IMMUTABLE SET search_path = public AS $$ SELECT to_char(date '2000-01-01' + p_time, 'FMHH12:MI am') $$;

-- Tells the class's families and teacher. A parent with two children in the class hears about it once.
CREATE OR REPLACE FUNCTION public.notify_class(p_class uuid, p_title text, p_message text, p_key text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE person uuid;
BEGIN
 FOR person IN SELECT s.user_id FROM student_classes sc JOIN students s ON s.id = sc.student_id WHERE sc.class_id = p_class AND s.enrollment_status = 'active' AND s.user_id IS NOT NULL
  UNION SELECT p.user_id FROM student_classes sc JOIN students s ON s.id = sc.student_id JOIN parents p ON p.student_id = s.id WHERE sc.class_id = p_class AND s.enrollment_status = 'active' AND p.user_id IS NOT NULL
  UNION SELECT t.user_id FROM classes c JOIN teachers t ON t.id = c.teacher_id WHERE c.id = p_class AND t.user_id IS NOT NULL LOOP
  PERFORM notify_user(person, 'timetable', p_title, p_message, '/calendar', p_key);
 END LOOP;
END $$;

CREATE OR REPLACE FUNCTION public.alert_class_change() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE change class_changes := CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END; class_name text;
BEGIN
 SELECT name INTO class_name FROM classes WHERE id = change.class_id;
 IF class_name IS NULL OR greatest(change.class_date, change.new_date) < (now() AT TIME ZONE 'Asia/Kolkata')::date THEN RETURN NULL; END IF;
 IF TG_OP = 'UPDATE' AND ROW(OLD.cancelled, OLD.new_date, OLD.new_start, OLD.new_end, OLD.note) IS NOT DISTINCT FROM ROW(NEW.cancelled, NEW.new_date, NEW.new_start, NEW.new_end, NEW.note) THEN RETURN NULL; END IF;
 PERFORM notify_class(change.class_id,
  class_name || CASE WHEN TG_OP = 'DELETE' THEN ' is back to its usual time' WHEN change.cancelled THEN ' is cancelled' ELSE ' has moved' END,
  CASE WHEN TG_OP = 'DELETE' THEN 'The class on ' || short_date(change.class_date) || ' is at its usual time again.'
   WHEN change.cancelled THEN 'There is no class on ' || short_date(change.class_date) || '.'
   ELSE 'The class on ' || short_date(change.class_date) || ' is now on ' || short_date(change.new_date) || ', ' || clock(change.new_start) || ' to ' || clock(change.new_end) || '.' END
   || CASE WHEN TG_OP <> 'DELETE' THEN coalesce(' ' || nullif(trim(change.note), ''), '') ELSE '' END,
  'class-change:' || change.id || ':' || extract(epoch FROM clock_timestamp()));
 RETURN NULL;
EXCEPTION WHEN OTHERS THEN RAISE WARNING 'Alert not added: %', SQLERRM; RETURN NULL;
END $$;
DROP TRIGGER IF EXISTS alert_class_change ON public.class_changes;
CREATE TRIGGER alert_class_change AFTER INSERT OR UPDATE OR DELETE ON public.class_changes FOR EACH ROW EXECUTE FUNCTION public.alert_class_change();

CREATE OR REPLACE FUNCTION public.alert_new_times() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
 IF coalesce(cardinality(NEW.weekdays), 0) > 0 AND NEW.start_time IS NOT NULL AND NEW.end_time IS NOT NULL THEN
  PERFORM notify_class(NEW.id, 'New class times: ' || NEW.name, NEW.name || ' is now on ' || array_to_string(NEW.weekdays, ', ') || ', ' || clock(NEW.start_time) || ' to ' || clock(NEW.end_time) || '.',
   'class-times:' || NEW.id || ':' || extract(epoch FROM clock_timestamp()));
 END IF;
 RETURN NULL;
EXCEPTION WHEN OTHERS THEN RAISE WARNING 'Alert not added: %', SQLERRM; RETURN NULL;
END $$;
DROP TRIGGER IF EXISTS alert_new_times ON public.classes;
CREATE TRIGGER alert_new_times AFTER UPDATE ON public.classes FOR EACH ROW
 WHEN (ROW(OLD.weekdays, OLD.start_time, OLD.end_time) IS DISTINCT FROM ROW(NEW.weekdays, NEW.start_time, NEW.end_time)) EXECUTE FUNCTION public.alert_new_times();

-- The day before an event, or at once for one added later than that.
ALTER TABLE public.school_events ADD COLUMN IF NOT EXISTS alerted_at timestamptz;
CREATE OR REPLACE FUNCTION public.run_event_alerts() RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE item record; person record; today date := (now() AT TIME ZONE 'Asia/Kolkata')::date;
BEGIN
 IF NOT pg_try_advisory_xact_lock(hashtext('run_event_alerts')) OR extract(hour FROM now() AT TIME ZONE 'Asia/Kolkata') NOT BETWEEN 9 AND 20 THEN RETURN; END IF;
 FOR item IN UPDATE school_events SET alerted_at = now() WHERE alerted_at IS NULL AND event_date BETWEEN today AND today + 1 RETURNING * LOOP
  FOR person IN SELECT s.user_id AS id FROM students s WHERE s.enrollment_status = 'active' AND s.user_id IS NOT NULL AND coalesce(item.audience, 'all') IN ('all', 'students', 'class')
    AND (coalesce(item.grade, '') = '' OR s.grade = item.grade) AND (item.class_id IS NULL OR EXISTS (SELECT 1 FROM student_classes sc WHERE sc.student_id = s.id AND sc.class_id = item.class_id))
   UNION SELECT p.user_id FROM students s JOIN parents p ON p.student_id = s.id WHERE s.enrollment_status = 'active' AND p.user_id IS NOT NULL AND coalesce(item.audience, 'all') IN ('all', 'parents', 'class')
    AND (coalesce(item.grade, '') = '' OR s.grade = item.grade) AND (item.class_id IS NULL OR EXISTS (SELECT 1 FROM student_classes sc WHERE sc.student_id = s.id AND sc.class_id = item.class_id))
   UNION SELECT t.user_id FROM teachers t WHERE t.user_id IS NOT NULL AND coalesce(item.audience, 'all') IN ('all', 'teachers') AND item.class_id IS NULL LOOP
   PERFORM notify_user(person.id, 'event', CASE WHEN item.event_date = today THEN 'Today: ' ELSE 'Tomorrow: ' END || item.title, coalesce(nullif(trim(left(item.description, 200)), ''), short_date(item.event_date)), '/calendar', 'event:' || item.id || ':' || item.event_date);
  END LOOP;
 END LOOP;
END $$;

REVOKE ALL ON FUNCTION public.notify_class(uuid, text, text, text), public.run_event_alerts(), public.alert_class_change(), public.alert_new_times() FROM PUBLIC, anon, authenticated;

DO $$
BEGIN
 IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN PERFORM cron.schedule('run-event-alerts', '*/15 * * * *', 'SELECT public.run_event_alerts()'); END IF;
END $$;
