-- Deleting a question or a class used to erase answers, attendance and homework through cascades.
CREATE OR REPLACE FUNCTION public.keep_used_question() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE used integer;
BEGIN
 SELECT count(DISTINCT test_id) INTO used FROM (
  SELECT test_id FROM public.test_questions WHERE question_id = OLD.id
  UNION ALL
  SELECT s.test_id FROM public.student_answers a JOIN public.test_submissions s ON s.id = a.submission_id WHERE a.question_id = OLD.id
 ) uses;
 IF used > 0 THEN
  RAISE EXCEPTION 'This question is used in % test(s), so it can''t be deleted. Deleting it would erase students'' answers.', used USING ERRCODE = '23503';
 END IF;
 RETURN OLD;
END $$;
DROP TRIGGER IF EXISTS keep_used_question ON public.questions;
CREATE TRIGGER keep_used_question BEFORE DELETE ON public.questions FOR EACH ROW EXECUTE FUNCTION public.keep_used_question();

CREATE OR REPLACE FUNCTION public.keep_used_class() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE attendance bigint; homework bigint; exams bigint;
BEGIN
 SELECT count(*) INTO attendance FROM public.attendance_records WHERE class_id = OLD.id;
 SELECT count(*) INTO homework FROM public.assignments WHERE class_id = OLD.id;
 SELECT count(*) INTO exams FROM public.tests WHERE class_id = OLD.id;
 IF attendance + homework + exams > 0 THEN
  RAISE EXCEPTION 'This class has % attendance records, % assignments and % tests, so it can''t be deleted. Deleting it would erase them.', attendance, homework, exams USING ERRCODE = '23503';
 END IF;
 RETURN OLD;
END $$;
DROP TRIGGER IF EXISTS keep_used_class ON public.classes;
CREATE TRIGGER keep_used_class BEFORE DELETE ON public.classes FOR EACH ROW EXECUTE FUNCTION public.keep_used_class();

-- Marks must lie between 0 and the maximum. Rows saved earlier are only checked when their marks change.
CREATE OR REPLACE FUNCTION public.check_marks_in_range() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE marks numeric; maximum numeric;
BEGIN
 IF TG_TABLE_NAME = 'student_answers' THEN
  IF TG_OP = 'UPDATE' AND NEW.marks_assigned IS NOT DISTINCT FROM OLD.marks_assigned THEN RETURN NEW; END IF;
  marks := NEW.marks_assigned;
  SELECT tq.marks INTO maximum FROM public.test_submissions s
  JOIN public.test_questions tq ON tq.test_id = s.test_id AND tq.question_id = NEW.question_id WHERE s.id = NEW.submission_id;
 ELSIF TG_TABLE_NAME = 'test_submissions' THEN
  -- The server's own marking at submission must never stop a student from handing in a test.
  IF TG_OP = 'UPDATE' AND (OLD.status = 'in_progress' OR NEW.obtained_marks IS NOT DISTINCT FROM OLD.obtained_marks) THEN RETURN NEW; END IF;
  marks := NEW.obtained_marks; maximum := NEW.total_marks;
 ELSIF TG_TABLE_NAME = 'offline_test_scores' THEN
  IF TG_OP = 'UPDATE' AND NEW.obtained_marks IS NOT DISTINCT FROM OLD.obtained_marks THEN RETURN NEW; END IF;
  marks := NEW.obtained_marks;
  SELECT total_marks INTO maximum FROM public.tests WHERE id = NEW.test_id;
 ELSE
  IF TG_OP = 'UPDATE' AND NEW.marks_obtained IS NOT DISTINCT FROM OLD.marks_obtained THEN RETURN NEW; END IF;
  marks := NEW.marks_obtained;
  SELECT total_marks INTO maximum FROM public.assignments WHERE id = NEW.assignment_id;
 END IF;
 IF marks < 0 OR marks > maximum OR marks = 'NaN' THEN
  RAISE EXCEPTION 'Marks must be between 0 and %', coalesce(maximum::text, 'the maximum') USING ERRCODE = '23514';
 END IF;
 RETURN NEW;
END $$;
-- The z_ prefix runs these last, after the triggers that clear marks sent by students.
DROP TRIGGER IF EXISTS z_check_marks_in_range ON public.student_answers;
CREATE TRIGGER z_check_marks_in_range BEFORE INSERT OR UPDATE ON public.student_answers FOR EACH ROW EXECUTE FUNCTION public.check_marks_in_range();
DROP TRIGGER IF EXISTS z_check_marks_in_range ON public.test_submissions;
CREATE TRIGGER z_check_marks_in_range BEFORE INSERT OR UPDATE ON public.test_submissions FOR EACH ROW EXECUTE FUNCTION public.check_marks_in_range();
DROP TRIGGER IF EXISTS z_check_marks_in_range ON public.offline_test_scores;
CREATE TRIGGER z_check_marks_in_range BEFORE INSERT OR UPDATE ON public.offline_test_scores FOR EACH ROW EXECUTE FUNCTION public.check_marks_in_range();
DROP TRIGGER IF EXISTS z_check_marks_in_range ON public.assignment_submissions;
CREATE TRIGGER z_check_marks_in_range BEFORE INSERT OR UPDATE ON public.assignment_submissions FOR EACH ROW EXECUTE FUNCTION public.check_marks_in_range();

-- Attendance is a record of what happened, so it can't be dated after today in India.
CREATE OR REPLACE FUNCTION public.refuse_future_attendance() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
 IF NEW.attendance_date > (now() AT TIME ZONE 'Asia/Kolkata')::date AND (TG_OP = 'INSERT' OR NEW.attendance_date IS DISTINCT FROM OLD.attendance_date) THEN
  RAISE EXCEPTION 'Attendance can''t be marked for a future date' USING ERRCODE = '23514';
 END IF;
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS refuse_future_attendance ON public.attendance_records;
CREATE TRIGGER refuse_future_attendance BEFORE INSERT OR UPDATE ON public.attendance_records FOR EACH ROW EXECUTE FUNCTION public.refuse_future_attendance();

-- "submitted" now means waiting for a teacher, and "graded" means the marks are final.
-- A test with no written answers is final as soon as the server marks it.
CREATE OR REPLACE FUNCTION public.letter_grade(p_percentage numeric) RETURNS text LANGUAGE sql IMMUTABLE SET search_path = public AS $$
 SELECT CASE WHEN p_percentage >= 90 THEN 'A+' WHEN p_percentage >= 80 THEN 'A' WHEN p_percentage >= 70 THEN 'B+'
  WHEN p_percentage >= 60 THEN 'B' WHEN p_percentage >= 50 THEN 'C' WHEN p_percentage >= 40 THEN 'D' WHEN p_percentage IS NOT NULL THEN 'F' END
$$;

CREATE OR REPLACE FUNCTION public.protect_student_test_result()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE maximum integer; earned numeric;
BEGIN
 IF auth.uid() IS NULL OR public.has_role(auth.uid(), 'admin') OR public.has_role(auth.uid(), 'teacher') THEN RETURN NEW; END IF;
 IF NOT EXISTS (SELECT 1 FROM public.students WHERE id = NEW.student_id AND user_id = auth.uid()) THEN RAISE EXCEPTION 'Student access required'; END IF;
 IF TG_OP = 'INSERT' THEN
  IF NEW.status <> 'in_progress' THEN RAISE EXCEPTION 'Tests must start in progress'; END IF;
  SELECT t.total_marks INTO maximum FROM public.tests t
  JOIN public.student_classes sc ON sc.class_id = t.class_id AND sc.student_id = NEW.student_id
  WHERE t.id = NEW.test_id AND t.status = 'active'
   AND (t.starts_at IS NULL OR t.starts_at <= now()) AND (t.ends_at IS NULL OR t.ends_at > now());
  IF NOT FOUND THEN RAISE EXCEPTION 'This test is not open for you' USING ERRCODE = '42501'; END IF;
  NEW.total_marks := maximum; NEW.obtained_marks := NULL; NEW.percentage := NULL; NEW.grade := NULL; NEW.remarks := NULL; NEW.submitted_at := NULL; NEW.started_at := now();
 ELSE
  IF OLD.status <> 'in_progress' THEN RAISE EXCEPTION 'Submitted results cannot be changed by students'; END IF;
  IF NEW.id IS DISTINCT FROM OLD.id OR NEW.test_id IS DISTINCT FROM OLD.test_id OR NEW.student_id IS DISTINCT FROM OLD.student_id THEN RAISE EXCEPTION 'Test identity cannot be changed'; END IF;
  IF NEW.status NOT IN ('in_progress', 'submitted') THEN RAISE EXCEPTION 'Only trusted grading can finish grading'; END IF;
  NEW.started_at := OLD.started_at; NEW.total_marks := OLD.total_marks; NEW.grade := OLD.grade; NEW.remarks := OLD.remarks; NEW.obtained_marks := OLD.obtained_marks; NEW.percentage := OLD.percentage; NEW.submitted_at := OLD.submitted_at;
  IF NEW.status = 'submitted' THEN
   SELECT coalesce(sum(CASE WHEN q.question_type IN ('mcq', 'true_false') AND public.answer_is_correct(q.question_type, q.options, q.correct_answer, sa.selected_option) THEN tq.marks ELSE 0 END), 0) INTO earned
   FROM public.test_questions tq JOIN public.questions q ON q.id = tq.question_id
   LEFT JOIN public.student_answers sa ON sa.submission_id = OLD.id AND sa.question_id = tq.question_id
   WHERE tq.test_id = OLD.test_id;
   NEW.obtained_marks := earned; NEW.percentage := CASE WHEN NEW.total_marks > 0 THEN earned / NEW.total_marks * 100 ELSE 0 END; NEW.submitted_at := now();
   IF NOT EXISTS (SELECT 1 FROM public.test_questions tq JOIN public.questions q ON q.id = tq.question_id
    WHERE tq.test_id = OLD.test_id AND q.question_type NOT IN ('mcq', 'true_false')) THEN
    NEW.status := 'graded'; NEW.grade := public.letter_grade(NEW.percentage);
   END IF;
  END IF;
 END IF;
 RETURN NEW;
END; $function$;

-- Bring earlier automatically marked tests in line with that meaning.
UPDATE public.test_submissions s SET status = 'graded', grade = coalesce(s.grade, public.letter_grade(s.percentage))
WHERE s.status = 'submitted' AND s.obtained_marks IS NOT NULL
 AND EXISTS (SELECT 1 FROM public.test_questions WHERE test_id = s.test_id)
 AND NOT EXISTS (SELECT 1 FROM public.test_questions tq JOIN public.questions q ON q.id = tq.question_id
  WHERE tq.test_id = s.test_id AND q.question_type NOT IN ('mcq', 'true_false'));
