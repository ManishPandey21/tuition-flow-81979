-- AI drafts for staff (marking, remarks, parent summaries), and the summaries that parents can read.
-- Nothing is sent to the AI service until an administrator switches drafts on in Settings.

-- Always one row. The activity log needs a uuid to record who used the switch.
CREATE TABLE public.ai_settings (
 id uuid PRIMARY KEY DEFAULT '00000000-0000-0000-0000-000000000001' CHECK (id = '00000000-0000-0000-0000-000000000001'),
 drafts_on boolean NOT NULL DEFAULT false
);
ALTER TABLE public.ai_settings ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.ai_settings FROM PUBLIC, anon, authenticated;
GRANT SELECT, UPDATE ON public.ai_settings TO authenticated;
CREATE POLICY "Everyone can see whether AI drafts are on" ON public.ai_settings FOR SELECT TO authenticated USING (true);
CREATE POLICY "Admins can switch AI drafts" ON public.ai_settings FOR UPDATE TO authenticated USING (has_role(auth.uid(), 'admin')) WITH CHECK (has_role(auth.uid(), 'admin'));
INSERT INTO public.ai_settings DEFAULT VALUES ON CONFLICT DO NOTHING;

-- One row for each request, without its content. It caps the cost and lets administrators see how much is used.
CREATE TABLE public.ai_draft_uses (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
 kind text NOT NULL CHECK (kind IN ('test', 'homework', 'remark', 'summary')),
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ai_draft_uses_recent ON public.ai_draft_uses (created_at);
ALTER TABLE public.ai_draft_uses ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.ai_draft_uses FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.ai_draft_uses TO authenticated;
CREATE POLICY "Admins can see AI draft use" ON public.ai_draft_uses FOR SELECT TO authenticated USING (has_role(auth.uid(), 'admin'));

-- Counts one draft for the signed-in member of staff, or refuses it. Every request to the AI service about a student goes through here first.
CREATE FUNCTION public.claim_ai_draft(p_kind text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
 IF NOT coalesce(has_role(auth.uid(), 'admin') OR has_role(auth.uid(), 'teacher'), false) THEN
  RAISE EXCEPTION 'Only teachers and administrators can use AI drafts' USING ERRCODE = '42501';
 END IF;
 IF NOT (SELECT drafts_on FROM ai_settings) THEN
  RAISE EXCEPTION 'AI drafts are switched off. An administrator can switch them on in Settings.' USING ERRCODE = '42501';
 END IF;
 PERFORM pg_advisory_xact_lock(hashtext('ai_draft_uses'));
 IF (SELECT count(*) FROM ai_draft_uses WHERE user_id = auth.uid() AND created_at > now() - interval '1 day') >= 100
  OR (SELECT count(*) FROM ai_draft_uses WHERE created_at > now() - interval '1 day') >= 500 THEN
  RAISE EXCEPTION 'The daily limit for AI drafts has been reached. Please try again tomorrow.' USING ERRCODE = 'PT429';
 END IF;
 INSERT INTO ai_draft_uses (user_id, kind) VALUES (auth.uid(), p_kind);
END $$;

CREATE FUNCTION public.can_write_about_student(p_student uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
 SELECT coalesce(has_role(auth.uid(), 'admin') OR (has_role(auth.uid(), 'teacher') AND teacher_has_students_in_class(auth.uid(), p_student)), false)
$$;

-- What a summary is written from: the same final results and attendance as report cards, plus homework that was due.
CREATE FUNCTION public.progress_facts(p_student uuid, p_from date, p_to date) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE marks jsonb; days jsonb; homework jsonb; days_long integer := p_to - p_from + 1;
BEGIN
 IF NOT can_write_about_student(p_student) THEN RAISE EXCEPTION 'You can write only about students you teach' USING ERRCODE = '42501'; END IF;
 IF p_from IS NULL OR p_to IS NULL OR p_from > p_to OR days_long > 366 THEN RAISE EXCEPTION 'Choose a first and last day, at most a year apart'; END IF;

 WITH results AS (
  SELECT t.subject, r.percentage, (r.taken AT TIME ZONE 'Asia/Kolkata')::date AS day FROM (
   SELECT test_id, percentage, coalesce(submitted_at, created_at) AS taken FROM test_submissions WHERE student_id = p_student AND status = 'graded' AND obtained_marks IS NOT NULL
   UNION ALL SELECT test_id, percentage, created_at FROM offline_test_scores WHERE student_id = p_student) r
  JOIN tests t ON t.id = r.test_id
 ), subjects AS (
  SELECT subject, count(*) FILTER (WHERE day >= p_from) AS tests,
   round(avg(percentage) FILTER (WHERE day >= p_from), 1) AS percentage,
   round(avg(percentage) FILTER (WHERE day < p_from), 1) AS before
  FROM results WHERE day BETWEEN p_from - days_long AND p_to GROUP BY subject
 )
 SELECT coalesce(jsonb_agg(jsonb_build_object('subject', subject, 'tests', tests, 'percentage', percentage, 'before', before) ORDER BY subject), '[]') INTO marks FROM subjects WHERE tests > 0;

 SELECT jsonb_build_object('attended', count(*) FILTER (WHERE status IN ('present', 'late')), 'late', count(*) FILTER (WHERE status = 'late'), 'counted', count(*) FILTER (WHERE status <> 'excused')) INTO days
 FROM attendance_records WHERE student_id = p_student AND attendance_date BETWEEN p_from AND p_to;

 SELECT jsonb_build_object('due', count(*), 'handed_in', count(s.id), 'late', count(*) FILTER (WHERE s.submission_date > a.due_date)) INTO homework
 FROM assignments a JOIN student_classes sc ON sc.class_id = a.class_id AND sc.student_id = p_student
 LEFT JOIN LATERAL (SELECT x.id, x.submission_date FROM assignment_submissions x WHERE x.assignment_id = a.id AND x.student_id = p_student ORDER BY x.submission_date LIMIT 1) s ON true
 WHERE a.status <> 'draft' AND (a.publish_at IS NULL OR a.publish_at <= now()) AND a.due_date <= now()
  AND (a.due_date AT TIME ZONE 'Asia/Kolkata')::date BETWEEN p_from AND p_to
  AND (a.assign_to = 'all' OR student_is_assigned_to_assignment(p_student, a.id));

 RETURN jsonb_build_object('subjects', marks, 'attendance', days, 'homework', homework);
END $$;

-- A summary exists only once a member of staff has read it and sent it.
CREATE TABLE public.parent_summaries (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
 date_from date NOT NULL,
 date_to date NOT NULL,
 body text NOT NULL CHECK (length(trim(body)) BETWEEN 1 AND 3000),
 sent_by uuid DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE SET NULL,
 sent_at timestamptz NOT NULL DEFAULT now(),
 CHECK (date_from <= date_to)
);
CREATE INDEX parent_summaries_student ON public.parent_summaries (student_id, sent_at DESC);
ALTER TABLE public.parent_summaries ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.parent_summaries FROM PUBLIC, anon, authenticated;
GRANT SELECT, DELETE ON public.parent_summaries TO authenticated;
GRANT INSERT (student_id, date_from, date_to, body) ON public.parent_summaries TO authenticated;
CREATE POLICY "Staff can view summaries" ON public.parent_summaries FOR SELECT TO authenticated USING (can_write_about_student(student_id));
CREATE POLICY "Parents can view their children's summaries" ON public.parent_summaries FOR SELECT TO authenticated USING (parent_has_access_to_student(auth.uid(), student_id));
CREATE POLICY "Staff can send summaries" ON public.parent_summaries FOR INSERT TO authenticated WITH CHECK (sent_by = auth.uid() AND can_write_about_student(student_id));
CREATE POLICY "Staff can take back their summaries" ON public.parent_summaries FOR DELETE TO authenticated
 USING (has_role(auth.uid(), 'admin') OR (sent_by = auth.uid() AND can_write_about_student(student_id)));

CREATE FUNCTION public.alert_parent_summary() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
 IF TG_OP = 'DELETE' THEN
  DELETE FROM notifications WHERE dedupe_key = 'summary:' || OLD.id || ':' || OLD.student_id;
 ELSE
  PERFORM notify_family(NEW.student_id, 'result', 'Progress summary for ' || s.full_name, 'A summary of ' || s.full_name || '''s progress from ' || short_date(NEW.date_from) || ' to ' || short_date(NEW.date_to) || ' is ready.', '/parent/reports', 'summary:' || NEW.id)
   FROM students s WHERE s.id = NEW.student_id;
 END IF;
 RETURN NULL;
EXCEPTION WHEN OTHERS THEN RAISE WARNING 'Alert not changed: %', SQLERRM; RETURN NULL;
END $$;
CREATE TRIGGER alert_parent_summary AFTER INSERT OR DELETE ON public.parent_summaries FOR EACH ROW EXECUTE FUNCTION public.alert_parent_summary();

REVOKE ALL ON FUNCTION public.claim_ai_draft(text), public.can_write_about_student(uuid), public.progress_facts(uuid, date, date), public.alert_parent_summary() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_ai_draft(text), public.can_write_about_student(uuid), public.progress_facts(uuid, date, date) TO authenticated;

-- Tells the family when homework is first marked. The marking page saves graded_at but not a "graded" status, so the alert never went out.
-- Homework marked before this has graded_at already, so correcting it later stays quiet.
DROP TRIGGER IF EXISTS alert_marked_homework ON public.assignment_submissions;
CREATE TRIGGER alert_marked_homework AFTER UPDATE OF graded_at ON public.assignment_submissions FOR EACH ROW
 WHEN (OLD.graded_at IS NULL AND OLD.marks_obtained IS NULL AND NEW.graded_at IS NOT NULL) EXECUTE FUNCTION public.alert_marked_homework();

-- The activity log says who used the switch, and who sent or took back a summary. The words of a summary stay out of it.
CREATE TRIGGER record_changed AFTER UPDATE ON public.ai_settings REFERENCING OLD TABLE AS old_rows NEW TABLE AS new_rows FOR EACH STATEMENT EXECUTE FUNCTION public.record_activity('', '');
CREATE TRIGGER record_added AFTER INSERT ON public.parent_summaries REFERENCING NEW TABLE AS new_rows FOR EACH STATEMENT EXECUTE FUNCTION public.record_activity('', '');
CREATE TRIGGER record_removed AFTER DELETE ON public.parent_summaries REFERENCING OLD TABLE AS old_rows FOR EACH STATEMENT EXECUTE FUNCTION public.record_activity('', '');
