-- Study library: notes, files and links for a class, or for a whole grade or board.
-- Doubts space: a student asks in their class, the teacher answers, and the whole class can read it.

-- Administrators, and the teacher of the class. Materials for no single class belong to administrators.
CREATE OR REPLACE FUNCTION public.can_manage_class(p_class uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
 SELECT has_role(auth.uid(), 'admin') OR (p_class IS NOT NULL AND has_role(auth.uid(), 'teacher') AND teacher_has_access_to_class(auth.uid(), p_class))
$$;
-- The signed-in student's own record, while they are active and in the class.
CREATE OR REPLACE FUNCTION public.my_student_in_class(p_class uuid) RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
 SELECT s.id FROM students s JOIN student_classes sc ON sc.student_id = s.id
 WHERE s.user_id = auth.uid() AND s.enrollment_status = 'active' AND sc.class_id = p_class ORDER BY s.id LIMIT 1
$$;
CREATE OR REPLACE FUNCTION public.can_read_library_item(p_class uuid, p_board text, p_grade text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
 SELECT can_manage_class(p_class) OR (p_class IS NULL AND has_role(auth.uid(), 'teacher')) OR EXISTS (
  SELECT 1 FROM students s WHERE s.enrollment_status = 'active' AND (s.user_id = auth.uid() OR parent_has_access_to_student(auth.uid(), s.id))
   AND CASE WHEN p_class IS NULL THEN (p_board IS NULL OR s.board = p_board) AND (p_grade IS NULL OR s.grade = p_grade)
    ELSE EXISTS (SELECT 1 FROM student_classes sc WHERE sc.student_id = s.id AND sc.class_id = p_class) END)
$$;

CREATE TABLE IF NOT EXISTS public.library_items (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 title text NOT NULL CHECK (length(trim(title)) BETWEEN 1 AND 150),
 description text CHECK (length(description) <= 1000),
 subject text NOT NULL CHECK (length(trim(subject)) BETWEEN 1 AND 100),
 topic_id uuid REFERENCES public.curriculum_topics(id) ON DELETE SET NULL,
 class_id uuid REFERENCES public.classes(id) ON DELETE CASCADE,
 board text,
 grade text,
 assignment_id uuid REFERENCES public.assignments(id) ON DELETE SET NULL,
 url text CHECK (url ~ '^https://[^\s]+$' AND length(url) <= 2000),
 file_path text UNIQUE,
 file_name text CHECK (length(file_name) <= 255),
 file_size bigint,
 created_by uuid DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE SET NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 CHECK (num_nonnulls(url, file_path) = 1),
 CHECK ((file_path IS NULL) = (file_name IS NULL)),
 CHECK (class_id IS NULL OR num_nonnulls(board, grade) = 0)
);
CREATE INDEX IF NOT EXISTS library_items_class ON public.library_items (class_id);
CREATE INDEX IF NOT EXISTS library_items_topic ON public.library_items (topic_id);
CREATE INDEX IF NOT EXISTS library_items_assignment ON public.library_items (assignment_id);

CREATE TABLE IF NOT EXISTS public.doubts (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 class_id uuid NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
 student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
 title text NOT NULL CHECK (length(trim(title)) BETWEEN 1 AND 150),
 body text CHECK (length(body) <= 3000),
 file_path text UNIQUE,
 file_name text CHECK (length(file_name) <= 255),
 -- Set when the teacher replies, cleared when the student asks again.
 answered_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(),
 CHECK ((file_path IS NULL) = (file_name IS NULL))
);
CREATE INDEX IF NOT EXISTS doubts_class ON public.doubts (class_id, created_at DESC);
CREATE INDEX IF NOT EXISTS doubts_student ON public.doubts (student_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.doubt_replies (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 doubt_id uuid NOT NULL REFERENCES public.doubts(id) ON DELETE CASCADE,
 author_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
 from_staff boolean NOT NULL,
 body text NOT NULL CHECK (length(trim(body)) BETWEEN 1 AND 5000),
 file_path text UNIQUE,
 file_name text CHECK (length(file_name) <= 255),
 created_at timestamptz NOT NULL DEFAULT now(),
 CHECK ((file_path IS NULL) = (file_name IS NULL))
);
CREATE INDEX IF NOT EXISTS doubt_replies_doubt ON public.doubt_replies (doubt_id, created_at);

ALTER TABLE public.library_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.doubts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.doubt_replies ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.library_items, public.doubts, public.doubt_replies FROM PUBLIC, anon, authenticated;
GRANT SELECT, DELETE, INSERT (title, description, subject, topic_id, class_id, board, grade, assignment_id, url, file_path, file_name, file_size),
 UPDATE (title, description, subject, topic_id, class_id, board, grade, assignment_id, url) ON public.library_items TO authenticated;
-- Who asked is left out, so classmates can't read it. doubt_people gives the name to the teacher.
GRANT SELECT (id, class_id, title, body, file_path, file_name, answered_at, created_at), DELETE,
 INSERT (class_id, title, body, file_path, file_name), UPDATE (answered_at) ON public.doubts TO authenticated;
GRANT SELECT (id, doubt_id, from_staff, body, file_path, file_name, created_at), DELETE,
 INSERT (doubt_id, body, file_path, file_name) ON public.doubt_replies TO authenticated;

-- Your own part in a doubt: 'staff', 'asker', or nothing.
CREATE OR REPLACE FUNCTION public.my_part_in_doubt(p_doubt uuid) RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
 SELECT CASE WHEN can_manage_class(d.class_id) THEN 'staff' WHEN d.student_id = my_student_in_class(d.class_id) THEN 'asker' END FROM doubts d WHERE d.id = p_doubt
$$;
CREATE OR REPLACE FUNCTION public.can_read_doubt(p_doubt uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
 SELECT EXISTS (SELECT 1 FROM doubts d WHERE d.id = p_doubt AND (can_manage_class(d.class_id) OR my_student_in_class(d.class_id) IS NOT NULL))
$$;

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types) VALUES ('study-files', 'study-files', false, 20971520, ARRAY[
 'application/pdf', 'image/jpeg', 'image/png', 'image/webp', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
 'application/vnd.ms-powerpoint', 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
 'application/vnd.ms-excel', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'])
ON CONFLICT (id) DO UPDATE SET public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- A file can be attached only by the person who uploaded it. These run as the caller, who can always see their own uploads.
CREATE POLICY "People read materials meant for them" ON public.library_items FOR SELECT TO authenticated USING (can_read_library_item(class_id, board, grade));
CREATE POLICY "Staff add materials" ON public.library_items FOR INSERT TO authenticated WITH CHECK (can_manage_class(class_id)
 AND (file_path IS NULL OR EXISTS (SELECT 1 FROM storage.objects o WHERE o.bucket_id = 'study-files' AND o.name = file_path AND o.owner_id = auth.uid()::text)));
CREATE POLICY "Staff change materials" ON public.library_items FOR UPDATE TO authenticated USING (can_manage_class(class_id)) WITH CHECK (can_manage_class(class_id));
CREATE POLICY "Staff remove materials" ON public.library_items FOR DELETE TO authenticated USING (can_manage_class(class_id));

CREATE POLICY "Classes read their doubts" ON public.doubts FOR SELECT TO authenticated USING (can_manage_class(class_id) OR my_student_in_class(class_id) IS NOT NULL);
CREATE POLICY "Students ask in their classes" ON public.doubts FOR INSERT TO authenticated WITH CHECK (student_id = my_student_in_class(class_id) AND answered_at IS NULL
 AND (file_path IS NULL OR EXISTS (SELECT 1 FROM storage.objects o WHERE o.bucket_id = 'study-files' AND o.name = file_path AND o.owner_id = auth.uid()::text)));
CREATE POLICY "Staff mark doubts" ON public.doubts FOR UPDATE TO authenticated USING (can_manage_class(class_id)) WITH CHECK (can_manage_class(class_id));
CREATE POLICY "Staff remove doubts, and students their unanswered ones" ON public.doubts FOR DELETE TO authenticated
 USING (can_manage_class(class_id) OR (student_id = my_student_in_class(class_id) AND NOT EXISTS (SELECT 1 FROM doubt_replies r WHERE r.doubt_id = doubts.id)));

CREATE POLICY "Classes read replies" ON public.doubt_replies FOR SELECT TO authenticated USING (can_read_doubt(doubt_id));
CREATE POLICY "Staff and the asker reply" ON public.doubt_replies FOR INSERT TO authenticated WITH CHECK (my_part_in_doubt(doubt_id) IS NOT NULL
 AND (file_path IS NULL OR EXISTS (SELECT 1 FROM storage.objects o WHERE o.bucket_id = 'study-files' AND o.name = file_path AND o.owner_id = auth.uid()::text)));
CREATE POLICY "Staff remove replies" ON public.doubt_replies FOR DELETE TO authenticated USING (my_part_in_doubt(doubt_id) = 'staff');

CREATE POLICY "Staff and students add study files" ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id = 'study-files' AND owner_id = auth.uid()::text
 AND (public.has_role(auth.uid(), 'admin') OR public.has_role(auth.uid(), 'teacher') OR public.has_role(auth.uid(), 'student')));
-- The tables' own rules decide who sees the row, and so the file.
CREATE POLICY "People open study files they can see" ON storage.objects FOR SELECT TO authenticated USING (bucket_id = 'study-files' AND (owner_id = auth.uid()::text
 OR public.has_role(auth.uid(), 'admin')
 OR EXISTS (SELECT 1 FROM public.library_items i WHERE i.file_path = objects.name)
 OR EXISTS (SELECT 1 FROM public.doubts d WHERE d.file_path = objects.name)
 OR EXISTS (SELECT 1 FROM public.doubt_replies r WHERE r.file_path = objects.name)));
CREATE POLICY "Owners and class staff remove study files" ON storage.objects FOR DELETE TO authenticated USING (bucket_id = 'study-files' AND (owner_id = auth.uid()::text
 OR public.has_role(auth.uid(), 'admin')
 OR EXISTS (SELECT 1 FROM public.library_items i WHERE i.file_path = objects.name AND public.can_manage_class(i.class_id))
 OR EXISTS (SELECT 1 FROM public.doubts d WHERE d.file_path = objects.name AND public.can_manage_class(d.class_id))
 OR EXISTS (SELECT 1 FROM public.doubt_replies r WHERE r.file_path = objects.name AND public.my_part_in_doubt(r.doubt_id) = 'staff')));

-- Homework linked to a material must be from the same class.
CREATE OR REPLACE FUNCTION public.check_library_item() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
 IF NEW.assignment_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM assignments a WHERE a.id = NEW.assignment_id AND a.class_id = NEW.class_id) THEN
  RAISE EXCEPTION 'Choose homework from the same class as the material';
 END IF;
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS check_library_item ON public.library_items;
CREATE TRIGGER check_library_item BEFORE INSERT OR UPDATE ON public.library_items FOR EACH ROW EXECUTE FUNCTION public.check_library_item();

CREATE OR REPLACE FUNCTION public.fill_doubt() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
 IF auth.uid() IS NULL THEN RETURN NEW; END IF;
 NEW.student_id := my_student_in_class(NEW.class_id);
 IF NEW.student_id IS NULL THEN RAISE EXCEPTION 'You can ask only in your own classes' USING ERRCODE = '42501'; END IF;
 IF (SELECT count(*) FROM doubts WHERE student_id = NEW.student_id AND created_at > now() - interval '1 day') >= 20 THEN
  RAISE EXCEPTION 'You have asked 20 questions in one day. Please ask the rest tomorrow, or in class.';
 END IF;
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS fill_doubt ON public.doubts;
CREATE TRIGGER fill_doubt BEFORE INSERT ON public.doubts FOR EACH ROW EXECUTE FUNCTION public.fill_doubt();

CREATE OR REPLACE FUNCTION public.fill_doubt_reply() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
 IF auth.uid() IS NULL THEN RETURN NEW; END IF;
 NEW.author_id := auth.uid();
 NEW.from_staff := coalesce(my_part_in_doubt(NEW.doubt_id) = 'staff', false);
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS fill_doubt_reply ON public.doubt_replies;
CREATE TRIGGER fill_doubt_reply BEFORE INSERT ON public.doubt_replies FOR EACH ROW EXECUTE FUNCTION public.fill_doubt_reply();

-- A doubt is answered while its latest reply is from the teacher.
CREATE OR REPLACE FUNCTION public.mark_doubt_answered() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE doubt uuid := CASE WHEN TG_OP = 'DELETE' THEN OLD.doubt_id ELSE NEW.doubt_id END;
BEGIN
 UPDATE doubts SET answered_at = (SELECT CASE WHEN r.from_staff THEN r.created_at END FROM doubt_replies r WHERE r.doubt_id = doubt ORDER BY r.created_at DESC, r.id LIMIT 1) WHERE id = doubt;
 RETURN NULL;
END $$;
DROP TRIGGER IF EXISTS mark_doubt_answered ON public.doubt_replies;
CREATE TRIGGER mark_doubt_answered AFTER INSERT OR DELETE ON public.doubt_replies FOR EACH ROW EXECUTE FUNCTION public.mark_doubt_answered();

-- Names for doubts and replies. Classmates see the teacher's name and their own, never each other's.
CREATE OR REPLACE FUNCTION public.doubt_people(p_doubts uuid[]) RETURNS TABLE (item uuid, person text, mine boolean)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
 WITH seen AS (
  SELECT d.id, can_manage_class(d.class_id) AS staff, s.full_name, coalesce(s.user_id = auth.uid(), false) AS mine
  FROM doubts d JOIN students s ON s.id = d.student_id WHERE d.id = ANY (p_doubts) AND (can_manage_class(d.class_id) OR my_student_in_class(d.class_id) IS NOT NULL)
 )
 SELECT id, CASE WHEN staff OR mine THEN full_name END, mine FROM seen
 UNION ALL
 SELECT r.id, CASE WHEN r.from_staff THEN person_name(r.author_id)
   WHEN seen.staff OR seen.mine THEN seen.full_name END, coalesce(r.author_id = auth.uid(), false)
 FROM doubt_replies r JOIN seen ON seen.id = r.doubt_id
$$;

CREATE OR REPLACE FUNCTION public.alert_types() RETURNS TABLE (type text, email_default boolean)
LANGUAGE sql IMMUTABLE SET search_path = public AS $$
 VALUES ('absence', true), ('fee', true), ('result', true), ('timetable', true), ('homework', false), ('event', false), ('announcement', false), ('message', false), ('library', false), ('doubt', false)
$$;

-- One alert per class and day, however many files are added.
CREATE OR REPLACE FUNCTION public.alert_library_item() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE person uuid;
BEGIN
 FOR person IN SELECT DISTINCT s.user_id FROM students s WHERE s.enrollment_status = 'active' AND s.user_id IS NOT NULL AND CASE WHEN NEW.class_id IS NULL
   THEN (NEW.board IS NULL OR s.board = NEW.board) AND (NEW.grade IS NULL OR s.grade = NEW.grade)
   ELSE EXISTS (SELECT 1 FROM student_classes sc WHERE sc.student_id = s.id AND sc.class_id = NEW.class_id) END LOOP
  PERFORM notify_user(person, 'library', 'New study material: ' || NEW.subject, '“' || NEW.title || '” is in the study library.', '/library',
   'library:' || coalesce(NEW.class_id::text, 'all') || ':' || (now() AT TIME ZONE 'Asia/Kolkata')::date, p_again := true);
 END LOOP;
 RETURN NULL;
EXCEPTION WHEN OTHERS THEN RAISE WARNING 'Alert not added: %', SQLERRM; RETURN NULL;
END $$;
DROP TRIGGER IF EXISTS alert_library_item ON public.library_items;
CREATE TRIGGER alert_library_item AFTER INSERT ON public.library_items FOR EACH ROW EXECUTE FUNCTION public.alert_library_item();

-- Tells the class teacher, or the administrators when the class has none. The child's words stay out of the alert.
CREATE OR REPLACE FUNCTION public.alert_doubt() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE doubt doubts; child students; class_name text; teacher uuid; person uuid;
BEGIN
 IF TG_TABLE_NAME = 'doubts' THEN doubt := NEW; ELSE SELECT * INTO doubt FROM doubts WHERE id = NEW.doubt_id; END IF;
 SELECT * INTO child FROM students WHERE id = doubt.student_id;
 SELECT c.name, t.user_id INTO class_name, teacher FROM classes c LEFT JOIN teachers t ON t.id = c.teacher_id WHERE c.id = doubt.class_id;
 IF TG_TABLE_NAME = 'doubt_replies' THEN
  IF NEW.from_staff THEN
   PERFORM notify_user(child.user_id, 'doubt', 'Your doubt has a reply', 'There is a new reply to the question you asked in ' || class_name || '.', '/doubts/' || doubt.id, 'doubt-reply:' || doubt.id, p_again := true);
   RETURN NULL;
  END IF;
 END IF;
 FOR person IN SELECT teacher WHERE teacher IS NOT NULL UNION SELECT r.user_id FROM user_roles r WHERE teacher IS NULL AND r.role = 'admin' LOOP
  PERFORM notify_user(person, 'doubt', CASE WHEN TG_TABLE_NAME = 'doubts' THEN 'New doubt in ' ELSE 'More on a doubt in ' END || class_name, child.full_name || ' is waiting for an answer.', '/doubts/' || doubt.id, 'doubt:' || doubt.id, p_again := true);
 END LOOP;
 RETURN NULL;
EXCEPTION WHEN OTHERS THEN RAISE WARNING 'Alert not added: %', SQLERRM; RETURN NULL;
END $$;
DROP TRIGGER IF EXISTS alert_doubt ON public.doubts;
CREATE TRIGGER alert_doubt AFTER INSERT ON public.doubts FOR EACH ROW EXECUTE FUNCTION public.alert_doubt();
DROP TRIGGER IF EXISTS alert_doubt_reply ON public.doubt_replies;
CREATE TRIGGER alert_doubt_reply AFTER INSERT ON public.doubt_replies FOR EACH ROW EXECUTE FUNCTION public.alert_doubt();

-- A class that holds study materials or doubts can't be deleted by accident either.
CREATE OR REPLACE FUNCTION public.keep_class_study_records() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE materials bigint; questions bigint;
BEGIN
 SELECT count(*) INTO materials FROM library_items WHERE class_id = OLD.id;
 SELECT count(*) INTO questions FROM doubts WHERE class_id = OLD.id;
 IF materials + questions > 0 THEN
  RAISE EXCEPTION 'This class has % study materials and % doubts, so it can''t be deleted. Deleting it would erase them.', materials, questions USING ERRCODE = '23503';
 END IF;
 RETURN OLD;
END $$;
DROP TRIGGER IF EXISTS keep_class_study_records ON public.classes;
CREATE TRIGGER keep_class_study_records BEFORE DELETE ON public.classes FOR EACH ROW EXECUTE FUNCTION public.keep_class_study_records();

REVOKE ALL ON FUNCTION public.can_manage_class(uuid), public.my_student_in_class(uuid), public.can_read_library_item(uuid, text, text), public.my_part_in_doubt(uuid), public.can_read_doubt(uuid), public.doubt_people(uuid[]),
 public.check_library_item(), public.fill_doubt(), public.fill_doubt_reply(), public.mark_doubt_answered(), public.alert_library_item(), public.alert_doubt(), public.keep_class_study_records() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.can_manage_class(uuid), public.my_student_in_class(uuid), public.can_read_library_item(uuid, text, text), public.my_part_in_doubt(uuid), public.can_read_doubt(uuid), public.doubt_people(uuid[]) TO authenticated;

-- The activity log. For doubts it keeps only that one was removed and whose it was, never the words.
DROP TRIGGER IF EXISTS record_added ON public.library_items;
CREATE TRIGGER record_added AFTER INSERT ON public.library_items REFERENCING NEW TABLE AS new_rows FOR EACH STATEMENT EXECUTE FUNCTION public.record_activity('', '');
DROP TRIGGER IF EXISTS record_changed ON public.library_items;
CREATE TRIGGER record_changed AFTER UPDATE ON public.library_items REFERENCING OLD TABLE AS old_rows NEW TABLE AS new_rows FOR EACH STATEMENT EXECUTE FUNCTION public.record_activity('', '');
DROP TRIGGER IF EXISTS record_removed ON public.library_items;
CREATE TRIGGER record_removed AFTER DELETE ON public.library_items REFERENCING OLD TABLE AS old_rows FOR EACH STATEMENT EXECUTE FUNCTION public.record_activity('', '');
DROP TRIGGER IF EXISTS record_removed ON public.doubts;
CREATE TRIGGER record_removed AFTER DELETE ON public.doubts REFERENCING OLD TABLE AS old_rows FOR EACH STATEMENT EXECUTE FUNCTION public.record_activity('', '');
