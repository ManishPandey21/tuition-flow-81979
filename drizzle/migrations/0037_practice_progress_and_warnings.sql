-- Practice from the question bank, progress topic by topic, and a list of students who may need help.

ALTER TABLE public.questions ADD COLUMN IF NOT EXISTS for_practice boolean NOT NULL DEFAULT true;
CREATE INDEX IF NOT EXISTS test_questions_question ON public.test_questions (question_id);

-- 1. Practice. Kept apart from tests, so it can never change a mark, a report card or an average.
CREATE TABLE IF NOT EXISTS public.practice_sessions (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
 subject text NOT NULL,
 topic text,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS practice_sessions_student ON public.practice_sessions (student_id, created_at DESC);
-- Subject and topic are copied, so progress survives when a question is changed or deleted.
CREATE TABLE IF NOT EXISTS public.practice_answers (
 session_id uuid NOT NULL REFERENCES public.practice_sessions(id) ON DELETE CASCADE,
 position integer NOT NULL,
 question_id uuid REFERENCES public.questions(id) ON DELETE SET NULL,
 subject text NOT NULL,
 topic text NOT NULL,
 selected text,
 is_correct boolean,
 counted boolean NOT NULL DEFAULT false,
 answered_at timestamptz,
 PRIMARY KEY (session_id, position),
 UNIQUE (session_id, question_id)
);
CREATE INDEX IF NOT EXISTS practice_answers_question ON public.practice_answers (question_id);
-- No rules on purpose: everything goes through the functions below.
ALTER TABLE public.practice_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.practice_answers ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.practice_sessions, public.practice_answers FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.practice_sessions, public.practice_answers TO service_role;

CREATE OR REPLACE FUNCTION public.question_choices(p_type public.question_type, p_options jsonb) RETURNS text[]
LANGUAGE sql IMMUTABLE SET search_path = public AS $$
 SELECT CASE WHEN p_type = 'true_false' THEN ARRAY['true', 'false'] WHEN p_type = 'mcq' THEN
  (SELECT array_agg(CASE WHEN jsonb_typeof(o.value) = 'object' THEN o.value ->> 'text' ELSE o.value #>> '{}' END ORDER BY o.ordinality)
   FROM jsonb_array_elements(CASE WHEN jsonb_typeof(p_options) = 'array' THEN p_options ELSE '[]' END) WITH ORDINALITY o) END
$$;

-- Only questions the computer can mark. A question in a test that can still be taken is held back, because practice shows the answer.
CREATE OR REPLACE FUNCTION public.can_practise(q public.questions) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
 SELECT q.for_practice AND coalesce(cardinality(question_choices(q.question_type, q.options)), 0) >= 2
  AND EXISTS (SELECT 1 FROM unnest(question_choices(q.question_type, q.options)) c WHERE answer_is_correct(q.question_type, q.options, q.correct_answer, c))
  AND NOT EXISTS (SELECT 1 FROM test_questions tq JOIN tests t ON t.id = tq.test_id WHERE tq.question_id = q.id AND t.is_template IS NOT TRUE
   AND coalesce(t.status, 'draft') IN ('draft', 'scheduled', 'active') AND (t.ends_at IS NULL OR t.ends_at > now()))
$$;

CREATE OR REPLACE FUNCTION public.practice_pool(p_student uuid) RETURNS TABLE (question_id uuid, subject text, topic text, difficulty integer)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
 SELECT q.id, trim(q.subject), coalesce(nullif(trim(q.topic), ''), 'Other'), CASE lower(q.difficulty_level) WHEN 'easy' THEN 1 WHEN 'hard' THEN 3 ELSE 2 END
 FROM students s JOIN questions q ON regexp_replace(q.grade, '\D', '', 'g') = regexp_replace(s.grade, '\D', '', 'g') AND (q.board IS NULL OR s.board IS NULL OR q.board = s.board)
 WHERE s.id = p_student AND s.grade ~ '\d' AND can_practise(q)
$$;

-- 2. Topic progress. Each question answered counts once, whether it came from a test or from practice.
-- A paper test on one topic has no answers to look at, so it counts as ten questions.
CREATE OR REPLACE FUNCTION public.topic_results(p_students uuid[])
RETURNS TABLE (student_id uuid, subject text, topic text, practice boolean, share numeric, weight integer, answered_at timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
 SELECT r.student_id, trim(q.subject), coalesce(nullif(trim(q.topic), ''), nullif(trim(t.topic), ''), 'Other'), false,
  greatest(0, least(1, coalesce(a.marks_assigned, a.marks_obtained, 0)::numeric / tq.marks)), 1, coalesce(r.submitted_at, r.created_at)
 FROM test_submissions r JOIN tests t ON t.id = r.test_id JOIN test_questions tq ON tq.test_id = t.id AND tq.marks > 0 JOIN questions q ON q.id = tq.question_id
  LEFT JOIN student_answers a ON a.submission_id = r.id AND a.question_id = q.id
 WHERE r.student_id = ANY (p_students) AND r.status = 'graded' AND r.obtained_marks IS NOT NULL AND coalesce(r.submitted_at, r.created_at) > now() - interval '1 year'
 UNION ALL
 SELECT r.student_id, trim(t.subject), trim(t.topic), false, greatest(0, least(1, r.percentage / 100.0)), 10, r.created_at
 FROM offline_test_scores r JOIN tests t ON t.id = r.test_id
 WHERE r.student_id = ANY (p_students) AND trim(t.topic) <> '' AND r.created_at > now() - interval '1 year'
 UNION ALL
 SELECT p.student_id, a.subject, a.topic, true, a.is_correct::int, 1, a.answered_at
 FROM practice_answers a JOIN practice_sessions p ON p.id = a.session_id
 WHERE p.student_id = ANY (p_students) AND a.counted AND a.answered_at > now() - interval '1 year'
$$;

-- A topic is named by its most used spelling. Uses about the last 20 questions of each topic, so new work soon shows. Fewer than five is too little to judge.
CREATE OR REPLACE FUNCTION public.topic_levels(p_students uuid[])
RETURNS TABLE (student_id uuid, subject text, topic text, questions integer, percentage numeric, level text, test_percentage numeric, practice_percentage numeric, last_on date)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
 WITH recent AS (
  SELECT x.* FROM (SELECT r.*, coalesce(sum(r.weight) OVER (PARTITION BY r.student_id, lower(r.subject), lower(r.topic) ORDER BY r.answered_at DESC
    RANGE BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW EXCLUDE GROUP), 0) AS newer FROM topic_results(p_students) r) x WHERE x.newer < 20
 ), totals AS (
  SELECT r.student_id, mode() WITHIN GROUP (ORDER BY r.subject COLLATE "C") AS subject, mode() WITHIN GROUP (ORDER BY r.topic COLLATE "C") AS topic, sum(r.weight)::integer AS questions, round(sum(r.share * r.weight) * 100 / sum(r.weight), 1) AS percentage,
   round(sum(r.share * r.weight) FILTER (WHERE NOT r.practice) * 100 / sum(r.weight) FILTER (WHERE NOT r.practice), 1) AS test_percentage,
   round(sum(r.share * r.weight) FILTER (WHERE r.practice) * 100 / sum(r.weight) FILTER (WHERE r.practice), 1) AS practice_percentage,
   (max(r.answered_at) AT TIME ZONE 'Asia/Kolkata')::date AS last_on
  FROM recent r GROUP BY r.student_id, lower(r.subject), lower(r.topic)
 )
 SELECT t.student_id, t.subject, t.topic, t.questions, t.percentage,
  CASE WHEN t.questions < 5 THEN 'too_little' WHEN t.percentage >= 80 THEN 'strong' WHEN t.percentage >= 60 THEN 'getting_there' ELSE 'needs_work' END,
  t.test_percentage, t.practice_percentage, t.last_on FROM totals t
$$;

CREATE OR REPLACE FUNCTION public.can_see_progress(p_student uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
 SELECT coalesce(auth.uid() IS NOT NULL AND (has_role(auth.uid(), 'admin') OR parent_has_access_to_student(auth.uid(), p_student)
  OR (has_role(auth.uid(), 'teacher') AND teacher_has_students_in_class(auth.uid(), p_student))
  OR EXISTS (SELECT 1 FROM students s WHERE s.id = p_student AND s.user_id = auth.uid())), false)
$$;

-- Every topic the student has worked on, and every topic there are practice questions for.
CREATE OR REPLACE FUNCTION public.topic_progress(p_student uuid)
RETURNS TABLE (subject text, topic text, level text, percentage numeric, questions integer, test_percentage numeric, practice_percentage numeric, last_on date, available integer)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
 IF NOT can_see_progress(p_student) THEN RAISE EXCEPTION 'You cannot see this student''s progress' USING ERRCODE = '42501'; END IF;
 RETURN QUERY
 WITH pool AS (SELECT mode() WITHIN GROUP (ORDER BY p.subject COLLATE "C") AS subject, mode() WITHIN GROUP (ORDER BY p.topic COLLATE "C") AS topic, count(*)::integer AS available FROM practice_pool(p_student) p GROUP BY lower(p.subject), lower(p.topic))
 SELECT coalesce(l.subject, p.subject), coalesce(l.topic, p.topic), coalesce(l.level, 'not_started'), l.percentage, coalesce(l.questions, 0),
  l.test_percentage, l.practice_percentage, l.last_on, coalesce(p.available, 0)
 FROM topic_levels(ARRAY[p_student]) l FULL JOIN pool p ON lower(p.subject) = lower(l.subject) AND lower(p.topic) = lower(l.topic) ORDER BY 1, 2;
END $$;

-- One entry for each topic of a class, with the students in it. JSON, because the API cuts long tables off at 1,000 rows.
CREATE OR REPLACE FUNCTION public.class_topics(p_class uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE members uuid[]; result jsonb;
BEGIN
 IF NOT coalesce(has_role(auth.uid(), 'admin') OR (has_role(auth.uid(), 'teacher') AND teacher_has_access_to_class(auth.uid(), p_class)), false) THEN
  RAISE EXCEPTION 'You can see progress only for classes you teach' USING ERRCODE = '42501';
 END IF;
 SELECT coalesce(array_agg(s.id), '{}') INTO members FROM student_classes sc JOIN students s ON s.id = sc.student_id WHERE sc.class_id = p_class AND s.enrollment_status = 'active';
 SELECT jsonb_agg(x.entry ORDER BY x.average NULLS LAST, x.topic) INTO result FROM (
  SELECT mode() WITHIN GROUP (ORDER BY l.topic COLLATE "C") AS topic, avg(l.percentage) FILTER (WHERE l.level <> 'too_little') AS average, jsonb_build_object('subject', mode() WITHIN GROUP (ORDER BY l.subject COLLATE "C"), 'topic', mode() WITHIN GROUP (ORDER BY l.topic COLLATE "C"),
   'average', round(avg(l.percentage) FILTER (WHERE l.level <> 'too_little'), 1),
   'students', jsonb_agg(jsonb_build_object('id', s.id, 'name', s.full_name, 'level', l.level, 'percentage', l.percentage) ORDER BY l.percentage, s.full_name)) AS entry
  FROM topic_levels(members) l JOIN students s ON s.id = l.student_id GROUP BY lower(l.subject), lower(l.topic)) x;
 RETURN jsonb_build_object('students', cardinality(members), 'topics', coalesce(result, '[]'));
END $$;

-- 3. Taking practice.
CREATE OR REPLACE FUNCTION public.start_practice(p_subject text, p_topic text DEFAULT NULL, p_count integer DEFAULT 10, p_again uuid DEFAULT NULL) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE child uuid; earlier practice_sessions; made uuid;
BEGIN
 SELECT id INTO child FROM students WHERE user_id = auth.uid() AND enrollment_status = 'active' FOR UPDATE;
 IF child IS NULL THEN RAISE EXCEPTION 'Practice is for enrolled students' USING ERRCODE = '42501'; END IF;
 IF (SELECT count(*) FROM practice_sessions WHERE student_id = child AND created_at > now() - interval '1 day') >= 30 THEN
  RAISE EXCEPTION 'You have done a lot of practice today. Please come back tomorrow.';
 END IF;
 IF p_again IS NOT NULL THEN
  SELECT * INTO earlier FROM practice_sessions WHERE id = p_again AND student_id = child;
  IF NOT FOUND THEN RAISE EXCEPTION 'This practice is not yours' USING ERRCODE = '42501'; END IF;
  p_subject := earlier.subject; p_topic := earlier.topic;
 END IF;
 INSERT INTO practice_sessions (student_id, subject, topic) VALUES (child, trim(p_subject), nullif(trim(p_topic), '')) RETURNING id INTO made;

 IF p_again IS NOT NULL THEN
  INSERT INTO practice_answers (session_id, position, question_id, subject, topic)
  SELECT made, row_number() OVER (ORDER BY random()), a.question_id, a.subject, a.topic FROM practice_answers a JOIN questions q ON q.id = a.question_id
  WHERE a.session_id = p_again AND can_practise(q);
 ELSE
  INSERT INTO practice_answers (session_id, position, question_id, subject, topic)
  WITH pool AS (
   SELECT p.*, lower(p.topic) AS k FROM practice_pool(child) p WHERE lower(p.subject) = lower(trim(p_subject)) AND (nullif(trim(p_topic), '') IS NULL OR lower(p.topic) = lower(trim(p_topic)))
  ), levels AS (
   SELECT lower(l.topic) AS k, l.level, l.percentage FROM topic_levels(ARRAY[child]) l WHERE lower(l.subject) = lower(trim(p_subject)) AND l.level <> 'too_little'
  ), topics AS (
   -- Weakest topics first, then those not tried, then the strong ones.
   SELECT t.k, row_number() OVER (ORDER BY CASE WHEN l.level IS NULL THEN 1 WHEN l.level = 'strong' THEN 2 ELSE 0 END, l.percentage, random()) AS place,
    CASE l.level WHEN 'needs_work' THEN 1 WHEN 'strong' THEN 3 ELSE 2 END AS suits
   FROM (SELECT DISTINCT k FROM pool) t LEFT JOIN levels l ON l.k = t.k
  ), seen AS (
   SELECT DISTINCT ON (a.question_id) a.question_id, a.is_correct, a.answered_at FROM practice_answers a JOIN practice_sessions s ON s.id = a.session_id
   WHERE s.student_id = child AND a.answered_at IS NOT NULL ORDER BY a.question_id, a.answered_at DESC
  ), ranked AS (
   -- In each topic: questions that are new or went wrong, at the right difficulty. Ones already right come back oldest first.
   SELECT p.*, t.place, row_number() OVER (PARTITION BY p.k ORDER BY coalesce(s.is_correct, false), abs(p.difficulty - t.suits), CASE WHEN s.is_correct THEN s.answered_at END, random()) AS turn
   FROM pool p JOIN topics t ON t.k = p.k LEFT JOIN seen s ON s.question_id = p.question_id
  )
  SELECT made, row_number() OVER (ORDER BY (r.place - 1) / 5, r.turn, r.place), r.question_id, r.subject, r.topic FROM ranked r
  -- Five topics at a time, one question from each in turn.
  ORDER BY (r.place - 1) / 5, r.turn, r.place LIMIT greatest(5, least(20, coalesce(p_count, 10)));
 END IF;
 IF NOT FOUND THEN RAISE EXCEPTION 'There are no practice questions here at the moment'; END IF;
 RETURN made;
END $$;

CREATE OR REPLACE FUNCTION public.practice_solution(q public.questions) RETURNS jsonb
LANGUAGE sql STABLE SET search_path = public AS $$
 SELECT jsonb_build_object('correct', (SELECT jsonb_agg(c) FROM unnest(question_choices(q.question_type, q.options)) c WHERE answer_is_correct(q.question_type, q.options, q.correct_answer, c)),
  'explanation', nullif(trim(q.explanation), ''), 'answer_image_url', nullif(q.answer_image_url, ''))
$$;

-- The answer and its explanation come only with questions already answered.
CREATE OR REPLACE FUNCTION public.get_practice(p_session uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE chosen practice_sessions;
BEGIN
 SELECT p.* INTO chosen FROM practice_sessions p JOIN students s ON s.id = p.student_id WHERE p.id = p_session AND s.user_id = auth.uid();
 IF NOT FOUND THEN RAISE EXCEPTION 'This practice is not yours' USING ERRCODE = '42501'; END IF;
 RETURN jsonb_build_object('subject', chosen.subject, 'topic', chosen.topic, 'questions', coalesce((
  SELECT jsonb_agg(jsonb_build_object('id', q.id, 'topic', a.topic, 'text', q.question_text, 'type', q.question_type, 'choices', to_jsonb(question_choices(q.question_type, q.options)), 'image_url', nullif(q.image_url, ''),
   'answered', a.answered_at IS NOT NULL, 'selected', a.selected, 'is_correct', a.is_correct) || CASE WHEN a.answered_at IS NOT NULL THEN practice_solution(q) ELSE '{}' END ORDER BY a.position)
  FROM practice_answers a JOIN questions q ON q.id = a.question_id WHERE a.session_id = p_session AND can_practise(q)), '[]'));
END $$;

-- The first answer stands. No answer means the student asked to see it.
CREATE OR REPLACE FUNCTION public.answer_practice(p_session uuid, p_question uuid, p_selected text DEFAULT NULL) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE entry practice_answers; q questions; child uuid;
BEGIN
 SELECT s.id INTO child FROM practice_sessions p JOIN students s ON s.id = p.student_id WHERE p.id = p_session AND s.user_id = auth.uid() AND s.enrollment_status = 'active';
 IF child IS NULL THEN RAISE EXCEPTION 'This practice is not yours' USING ERRCODE = '42501'; END IF;
 SELECT * INTO entry FROM practice_answers WHERE session_id = p_session AND question_id = p_question FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'This question is not part of your practice' USING ERRCODE = '42501'; END IF;
 SELECT * INTO q FROM questions WHERE id = p_question;
 IF NOT can_practise(q) THEN RAISE EXCEPTION 'This question is no longer open for practice. Please go on to the next one.'; END IF;
 IF entry.answered_at IS NULL THEN
  -- Repeating a question straight after seeing its answer shows memory, not progress, so it counts again only after a week.
  UPDATE practice_answers SET selected = left(p_selected, 2000), is_correct = answer_is_correct(q.question_type, q.options, q.correct_answer, p_selected), answered_at = now(),
   counted = NOT EXISTS (SELECT 1 FROM practice_answers a JOIN practice_sessions s ON s.id = a.session_id
    WHERE s.student_id = child AND a.question_id = p_question AND a.answered_at > now() - interval '7 days')
  WHERE session_id = p_session AND question_id = p_question RETURNING * INTO entry;
 END IF;
 RETURN jsonb_build_object('selected', entry.selected, 'is_correct', entry.is_correct) || practice_solution(q);
END $$;

CREATE OR REPLACE FUNCTION public.my_practice() RETURNS TABLE (id uuid, subject text, topic text, created_at timestamptz, total integer, answered integer, correct integer)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
 SELECT p.id, p.subject, p.topic, p.created_at, count(a.*)::integer, count(a.answered_at)::integer, (count(*) FILTER (WHERE a.is_correct))::integer
 FROM students s JOIN practice_sessions p ON p.student_id = s.id LEFT JOIN practice_answers a ON a.session_id = p.id AND (a.answered_at IS NOT NULL OR a.question_id IS NOT NULL)
 WHERE s.user_id = auth.uid() GROUP BY p.id ORDER BY p.created_at DESC LIMIT 20
$$;

-- 4. Early warnings: plain rules over attendance, marks and homework. One sign each, however many reasons.
CREATE OR REPLACE FUNCTION public.warning_signs(p_students uuid[]) RETURNS TABLE (student_id uuid, sign text, detail text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
 WITH clock AS (SELECT (now() AT TIME ZONE 'Asia/Kolkata')::date AS today),
 -- The same rule as everywhere: late counts as attended, excused days are left out.
 days AS (
  SELECT a.student_id, a.attendance_date, a.status <> 'absent' AS came, a.attendance_date > c.today - 30 AS recent,
   row_number() OVER (PARTITION BY a.student_id ORDER BY a.attendance_date DESC, a.id) AS back
  FROM attendance_records a, clock c WHERE a.student_id = ANY (p_students) AND a.status <> 'excused' AND a.attendance_date > c.today - 90
 ), attendance AS (
  SELECT d.student_id, count(*) FILTER (WHERE recent) AS held, count(*) FILTER (WHERE recent AND came) AS came,
   round(100.0 * count(*) FILTER (WHERE recent AND came) / nullif(count(*) FILTER (WHERE recent), 0)) AS now_pct,
   count(*) FILTER (WHERE NOT recent) AS held_before, round(100.0 * count(*) FILTER (WHERE NOT recent AND came) / nullif(count(*) FILTER (WHERE NOT recent), 0)) AS before_pct,
   count(*) FILTER (WHERE back <= 3 AND recent AND NOT came) = 3 AS away
  FROM days d GROUP BY d.student_id
 ), marks AS (
  SELECT x.*, row_number() OVER (PARTITION BY x.student_id ORDER BY x.taken DESC, x.id) AS back FROM (
   SELECT r.student_id, r.id, r.percentage, coalesce(r.submitted_at, r.created_at) AS taken FROM test_submissions r WHERE r.student_id = ANY (p_students) AND r.status = 'graded' AND r.obtained_marks IS NOT NULL
   UNION ALL SELECT r.student_id, r.id, r.percentage, r.created_at FROM offline_test_scores r WHERE r.student_id = ANY (p_students)) x
  WHERE x.taken > now() - interval '180 days' AND x.percentage IS NOT NULL
 ), results AS (
  SELECT m.student_id, count(*) FILTER (WHERE back <= 3) AS latest, round(avg(percentage) FILTER (WHERE back <= 3)) AS now_pct,
   count(*) FILTER (WHERE back BETWEEN 4 AND 8) AS earlier, round(avg(percentage) FILTER (WHERE back BETWEEN 4 AND 8)) AS before_pct, max(taken) AS last_taken
  FROM marks m GROUP BY m.student_id
 ), homework AS (
  SELECT s.id AS student_id, count(*) AS due, count(*) FILTER (WHERE NOT EXISTS (SELECT 1 FROM assignment_submissions h WHERE h.assignment_id = a.id AND h.student_id = s.id)) AS missed
  FROM students s JOIN assignments a ON a.status = 'published' AND a.due_date < now() AND a.due_date > now() - interval '30 days' AND coalesce(a.publish_at, a.assigned_date) <= now()
   AND (a.class_id IS NULL OR EXISTS (SELECT 1 FROM student_classes sc WHERE sc.student_id = s.id AND sc.class_id = a.class_id AND (sc.enrolled_at IS NULL OR sc.enrolled_at < a.due_date)))
   AND (a.assign_to = 'all' OR student_is_assigned_to_assignment(s.id, a.id))
   -- Homework that nobody handed in here was probably collected on paper.
   AND EXISTS (SELECT 1 FROM assignment_submissions h WHERE h.assignment_id = a.id)
  WHERE s.id = ANY (p_students) GROUP BY s.id
 )
 SELECT a.student_id, 'attendance', concat_ws('. ', CASE WHEN a.away THEN 'Absent from the last 3 classes' END,
   CASE WHEN a.held >= 5 AND a.now_pct < 75 THEN 'Came to ' || a.came || ' of ' || a.held || ' classes in 30 days (' || a.now_pct || '%)'
    WHEN a.held >= 5 AND a.held_before >= 5 AND a.before_pct - a.now_pct >= 20 THEN 'Fell from ' || a.before_pct || '% to ' || a.now_pct || '%' END)
 FROM attendance a WHERE a.away OR (a.held >= 5 AND (a.now_pct < 75 OR (a.held_before >= 5 AND a.before_pct - a.now_pct >= 20)))
 UNION ALL
 SELECT r.student_id, 'marks', CASE WHEN r.latest = 3 AND r.earlier >= 2 AND r.before_pct - r.now_pct >= 15 THEN 'Test average fell from ' || r.before_pct || '% to ' || r.now_pct || '%'
   ELSE 'Average of ' || r.now_pct || '% in the last ' || r.latest || ' tests' END
 FROM results r WHERE r.last_taken > now() - interval '60 days' AND r.latest >= 2 AND (r.now_pct < 50 OR (r.latest = 3 AND r.earlier >= 2 AND r.before_pct - r.now_pct >= 15))
 UNION ALL
 SELECT h.student_id, 'homework', 'Missed ' || h.missed || ' of ' || h.due || ' homework tasks in 30 days' FROM homework h WHERE h.due >= 3 AND h.missed * 2 >= h.due
$$;

-- What staff did about it. Families never see this list or the notes.
CREATE TABLE IF NOT EXISTS public.student_follow_ups (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
 note text NOT NULL CHECK (length(trim(note)) BETWEEN 1 AND 500),
 signs text[] NOT NULL DEFAULT '{}',
 created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS student_follow_ups_student ON public.student_follow_ups (student_id, created_at DESC);
ALTER TABLE public.student_follow_ups ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.student_follow_ups FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.student_follow_ups TO authenticated;
GRANT ALL ON public.student_follow_ups TO service_role;
CREATE POLICY "Staff can view follow-ups" ON public.student_follow_ups FOR SELECT TO authenticated
 USING (has_role(auth.uid(), 'admin') OR (has_role(auth.uid(), 'teacher') AND teacher_has_students_in_class(auth.uid(), student_id)));

-- A student who was followed up leaves the open list for 14 days, unless a new sign appears.
CREATE OR REPLACE FUNCTION public.early_warnings()
RETURNS TABLE (student_id uuid, full_name text, student_code text, grade text, classes text, level text, signs jsonb, handled boolean, follow_up jsonb)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE mine uuid[]; is_admin boolean := coalesce(has_role(auth.uid(), 'admin'), false);
BEGIN
 IF NOT is_admin AND NOT coalesce(has_role(auth.uid(), 'teacher'), false) THEN RAISE EXCEPTION 'Only staff can see this list' USING ERRCODE = '42501'; END IF;
 SELECT coalesce(array_agg(s.id), '{}') INTO mine FROM students s WHERE s.enrollment_status = 'active'
  AND (is_admin OR EXISTS (SELECT 1 FROM student_classes sc JOIN classes c ON c.id = sc.class_id JOIN teachers t ON t.id = c.teacher_id WHERE sc.student_id = s.id AND t.user_id = auth.uid()));
 RETURN QUERY
 SELECT s.id, s.full_name, s.student_id, s.grade, (SELECT string_agg(c.name, ', ' ORDER BY c.name) FROM student_classes sc JOIN classes c ON c.id = sc.class_id WHERE sc.student_id = s.id),
  CASE WHEN w.total > 1 THEN 'act' ELSE 'watch' END, w.list, coalesce(f.created_at > now() - interval '14 days' AND w.names <@ f.signs, false),
  CASE WHEN f.id IS NOT NULL THEN jsonb_build_object('note', f.note, 'at', f.created_at, 'by', person_name(f.created_by)) END
 FROM (SELECT x.student_id, count(*) AS total, array_agg(x.sign) AS names, jsonb_agg(jsonb_build_object('sign', x.sign, 'detail', x.detail) ORDER BY x.sign) AS list FROM warning_signs(mine) x GROUP BY x.student_id) w
  JOIN students s ON s.id = w.student_id LEFT JOIN LATERAL (SELECT * FROM student_follow_ups u WHERE u.student_id = s.id ORDER BY u.created_at DESC LIMIT 1) f ON true
 ORDER BY w.total DESC, s.full_name, s.id;
END $$;

CREATE OR REPLACE FUNCTION public.follow_up_student(p_student uuid, p_note text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
 IF NOT coalesce(has_role(auth.uid(), 'admin') OR (has_role(auth.uid(), 'teacher') AND teacher_has_students_in_class(auth.uid(), p_student)), false) THEN
  RAISE EXCEPTION 'You can follow up only students you teach' USING ERRCODE = '42501';
 END IF;
 IF coalesce(trim(p_note), '') = '' OR length(trim(p_note)) > 500 THEN RAISE EXCEPTION 'Write a short note, up to 500 characters'; END IF;
 INSERT INTO student_follow_ups (student_id, note, signs, created_by) VALUES (p_student, trim(p_note), ARRAY(SELECT w.sign FROM warning_signs(ARRAY[p_student]) w), auth.uid());
END $$;

REVOKE ALL ON FUNCTION public.question_choices(public.question_type, jsonb), public.can_practise(public.questions), public.practice_pool(uuid), public.topic_results(uuid[]), public.topic_levels(uuid[]),
 public.can_see_progress(uuid), public.topic_progress(uuid), public.class_topics(uuid), public.start_practice(text, text, integer, uuid), public.practice_solution(public.questions), public.get_practice(uuid),
 public.answer_practice(uuid, uuid, text), public.my_practice(), public.warning_signs(uuid[]), public.early_warnings(), public.follow_up_student(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.topic_progress(uuid), public.class_topics(uuid), public.start_practice(text, text, integer, uuid), public.get_practice(uuid),
 public.answer_practice(uuid, uuid, text), public.my_practice(), public.early_warnings(), public.follow_up_student(uuid, text) TO authenticated;

-- The activity log says who followed up which student. The note itself stays out of the log.
DROP TRIGGER IF EXISTS record_added ON public.student_follow_ups;
CREATE TRIGGER record_added AFTER INSERT ON public.student_follow_ups REFERENCING NEW TABLE AS new_rows FOR EACH STATEMENT EXECUTE FUNCTION public.record_activity('', '');
DROP TRIGGER IF EXISTS record_changed ON public.student_follow_ups;
CREATE TRIGGER record_changed AFTER UPDATE ON public.student_follow_ups REFERENCING OLD TABLE AS old_rows NEW TABLE AS new_rows FOR EACH STATEMENT EXECUTE FUNCTION public.record_activity('note', '');
DROP TRIGGER IF EXISTS record_removed ON public.student_follow_ups;
CREATE TRIGGER record_removed AFTER DELETE ON public.student_follow_ups REFERENCING OLD TABLE AS old_rows FOR EACH STATEMENT EXECUTE FUNCTION public.record_activity('', '');
