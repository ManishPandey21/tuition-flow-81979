-- Study library and doubts space. Runs after report_cards_and_calendar.sql and uses its people:
-- rc-teach teaches al-class 1 (al-kid, whose parent is al-mum, and al 2); rc-other teaches nothing here.
\set QUIET 1
\o /dev/null
RESET ROLE;
SELECT set_config('request.jwt.claim.sub', '', false);
INSERT INTO auth.users (id, email) SELECT test.id('user-' || who, 0), who || '@example.test' FROM unnest(ARRAY['sl-mate', 'sl-away', 'sl-left']) who;
INSERT INTO user_roles (user_id, role) SELECT id, 'student' FROM auth.users WHERE email LIKE 'sl-%';
UPDATE students SET grade = '9', board = 'CBSE' WHERE id = test.id('al', 1);
INSERT INTO students (id, user_id, full_name, email, grade, board, enrollment_status) VALUES
 (test.id('sl', 1), test.id('user-sl-away', 0), 'Away', 'away@example.test', '9', 'ICSE', 'active'), (test.id('sl', 2), test.id('user-sl-left', 0), 'Left', 'left@example.test', '9', 'CBSE', 'inactive'),
 (test.id('sl', 3), test.id('user-sl-mate', 0), 'Mate', 'mate@example.test', '10', 'CBSE', 'active');
INSERT INTO student_classes (student_id, class_id) VALUES (test.id('sl', 2), test.id('al-class', 1)), (test.id('sl', 3), test.id('al-class', 1));
INSERT INTO classes (id, name) VALUES (test.id('sl-class', 1), 'No teacher');
INSERT INTO student_classes (student_id, class_id) VALUES (test.id('sl', 1), test.id('sl-class', 1));
INSERT INTO assignments (id, title, subject, due_date, class_id, created_by, status, assign_to) VALUES (test.id('sl-hw', 1), 'Elsewhere', 'Maths', now(), test.id('sl-class', 1), test.id('user-rc-teach', 0), 'published', 'all');
CREATE FUNCTION test.upload(path text) RETURNS void LANGUAGE sql AS $$ INSERT INTO storage.objects (bucket_id, name, owner_id) VALUES ('study-files', path, auth.uid()::text) $$;
CREATE FUNCTION test.told(who text, kind text) RETURNS bigint LANGUAGE sql SECURITY DEFINER AS $$ SELECT count(*) FROM public.notifications WHERE user_id = test.id('user-' || who, 0) AND type = kind $$;
SET ROLE authenticated;

-- Library: adding
SELECT test.act_as('rc-teach');
SELECT test.upload('notes.pdf');
INSERT INTO library_items (title, subject, class_id, file_path, file_name) VALUES ('Notes', 'Maths', test.id('al-class', 1), 'notes.pdf', 'Notes.pdf');
INSERT INTO library_items (title, subject, class_id, url) VALUES ('Video', 'Maths', test.id('al-class', 1), 'https://example.test/v');
SELECT test.refused($$INSERT INTO library_items (title, subject, class_id, url) VALUES ('x', 'Maths', test.id('sl-class', 1), 'https://example.test')$$, 'a teacher cannot add to a class they do not teach');
SELECT test.refused($$INSERT INTO library_items (title, subject, url) VALUES ('x', 'Maths', 'https://example.test')$$, 'a teacher cannot add for the whole centre');
SELECT test.refused($$INSERT INTO library_items (title, subject, class_id, url) VALUES ('x', 'Maths', test.id('al-class', 1), 'javascript:alert(1)')$$, 'a link must be a web address', '23514');
SELECT test.refused($$INSERT INTO library_items (title, subject, class_id, url, assignment_id) VALUES ('x', 'Maths', test.id('al-class', 1), 'https://example.test', test.id('sl-hw', 1))$$, 'linked homework must be from the same class', 'P0001');
SELECT test.refused($$INSERT INTO library_items (title, subject, class_id, file_path, file_name) VALUES ('x', 'Maths', test.id('al-class', 1), 'someone-elses.pdf', 'x')$$, 'a file must have been uploaded by the person adding it');
SELECT test.refused($$UPDATE library_items SET class_id = test.id('sl-class', 1) WHERE title = 'Video'$$, 'a teacher cannot move material to another class');
SELECT test.refused($$UPDATE library_items SET file_path = 'other.pdf'$$, 'a saved file cannot be swapped');
SELECT test.act_as('head');
INSERT INTO library_items (title, subject, board, grade, url) VALUES ('Grade 9 CBSE', 'Science', 'CBSE', '9', 'https://example.test/9'), ('Everyone', 'Science', NULL, NULL, 'https://example.test/all');
SELECT test.act_as('al-kid');
SELECT test.refused($$INSERT INTO library_items (title, subject, class_id, url) VALUES ('x', 'Maths', test.id('al-class', 1), 'https://example.test')$$, 'a student cannot add material');

-- Library: reading
RESET ROLE;
SELECT set_config('request.jwt.claim.sub', '', false);
INSERT INTO auth.users (id, email) VALUES (test.id('user-sl-desk', 0), 'desk@example.test');
INSERT INTO user_roles (user_id, role) VALUES (test.id('user-sl-desk', 0), 'staff');
INSERT INTO staff_members (user_id, full_name, email, permissions) VALUES (test.id('user-sl-desk', 0), 'Desk', 'desk@example.test', ARRAY['fees', 'students', 'registrations', 'attendance']);
SET ROLE authenticated;
SELECT test.act_as('sl-desk');
SELECT test.ok((SELECT count(*) = 0 FROM library_items) AND (SELECT count(*) = 0 FROM doubts), 'front desk staff see neither the library nor doubts');
SELECT test.refused($$INSERT INTO library_items (title, subject, class_id, url) VALUES ('x', 'Maths', test.id('al-class', 1), 'https://example.test')$$, 'and cannot add to it');
SELECT test.act_as('al-kid');
SELECT test.ok((SELECT count(*) = 4 FROM library_items), 'a student sees their class, grade and centre material');
SELECT test.ok((SELECT count(*) = 1 FROM storage.objects WHERE name = 'notes.pdf'), 'and can open the class file');
SELECT test.act_as('al-mum');
SELECT test.ok((SELECT count(*) = 4 FROM library_items) AND (SELECT count(*) = 1 FROM storage.objects WHERE name = 'notes.pdf'), 'a parent sees what their child sees');
SELECT test.act_as('sl-mate');
SELECT test.ok((SELECT count(*) = 3 FROM library_items), 'a student in another grade does not see grade material');
SELECT test.act_as('rc-other');
SELECT test.upload('unlinked.pdf');
SELECT test.ok((SELECT count(*) = 1 FROM storage.objects WHERE name = 'unlinked.pdf'), 'a teacher can open their own unlinked study file');
SELECT test.act_as('sl-away');
SELECT test.ok((SELECT count(*) = 0 FROM storage.objects WHERE name = 'unlinked.pdf'), 'an unrelated signed-in account cannot open an unlinked study file');
SELECT test.ok((SELECT string_agg(title, ',') = 'Everyone' FROM library_items) AND (SELECT count(*) = 0 FROM storage.objects WHERE bucket_id = 'study-files'), 'a student outside the class sees neither its material nor its files');
SELECT test.act_as('sl-left');
SELECT test.ok((SELECT count(*) = 0 FROM library_items), 'a student who has left sees nothing');
SELECT test.act_as('norole');
SELECT test.ok((SELECT count(*) = 0 FROM library_items), 'nor does an account with no role');
SELECT test.act_as('rc-other');
SELECT test.ok((SELECT count(*) = 2 FROM library_items), 'another teacher sees only centre material');
UPDATE library_items SET title = 'Changed';
DELETE FROM library_items;
DELETE FROM storage.objects WHERE name = 'notes.pdf';
SELECT test.act_as('al-kid');
UPDATE library_items SET title = 'Changed';
DELETE FROM library_items;
DELETE FROM storage.objects WHERE name = 'notes.pdf';
SELECT test.ok((SELECT count(*) = 4 AND bool_and(title <> 'Changed') FROM library_items) AND (SELECT count(*) = 1 FROM storage.objects WHERE name = 'notes.pdf'), 'others cannot change or remove material or its file');
SELECT test.ok(test.told('al-kid', 'library') = 2 AND test.told('sl-mate', 'library') = 2 AND test.told('sl-away', 'library') = 1 AND test.told('sl-left', 'library') = 0, 'several files on one day make one alert per class');
SELECT test.act_as('head');
SELECT test.refused($$DELETE FROM classes WHERE id = test.id('al-class', 1)$$, 'a class with study records is kept', '23503');

-- Doubts: asking
SELECT test.act_as('al-kid');
SELECT test.upload('photo.jpg');
INSERT INTO doubts (class_id, title, file_path, file_name) VALUES (test.id('al-class', 1), 'Why?', 'photo.jpg', 'photo.jpg');
SELECT test.refused($$INSERT INTO doubts (class_id, title) VALUES (test.id('sl-class', 1), 'x')$$, 'a student cannot ask in another class');
SELECT test.refused($$INSERT INTO doubts (class_id, title, student_id) VALUES (test.id('al-class', 1), 'x', test.id('al', 2))$$, 'or in another student''s name');
SELECT test.act_as('sl-left');
SELECT test.refused($$INSERT INTO doubts (class_id, title) VALUES (test.id('al-class', 1), 'x')$$, 'a student who has left cannot ask');
SELECT test.act_as('al-mum');
SELECT test.refused($$INSERT INTO doubts (class_id, title) VALUES (test.id('al-class', 1), 'x')$$, 'a parent cannot ask');
SELECT test.ok((SELECT count(*) = 0 FROM doubts), 'or read the class''s doubts');
SELECT test.ok(test.told('rc-teach', 'doubt') = 1 AND test.told('rc-other', 'doubt') = 0, 'only the class teacher is told');

-- Doubts: classmates read but do not learn who asked
SELECT test.act_as('sl-mate');
SELECT test.ok((SELECT count(*) = 1 FROM doubts) AND (SELECT count(*) = 1 FROM storage.objects WHERE name = 'photo.jpg'), 'a classmate reads the doubt and its picture');
SELECT test.refused($$SELECT student_id FROM doubts$$, 'but cannot read who asked');
SELECT test.ok((SELECT bool_and(person IS NULL AND NOT mine) FROM doubt_people(ARRAY(SELECT id FROM doubts))), 'nor get the name');
SELECT test.refused($$INSERT INTO doubt_replies (doubt_id, body) SELECT id, 'x' FROM doubts$$, 'a classmate cannot reply');
SELECT test.act_as('sl-away');
SELECT test.ok((SELECT count(*) = 0 FROM doubts) AND (SELECT count(*) = 0 FROM storage.objects WHERE name = 'photo.jpg'), 'another class sees nothing');
SELECT test.act_as('rc-other');
SELECT test.ok((SELECT count(*) = 0 FROM doubts), 'nor does another teacher');

-- Doubts: answering
SELECT test.act_as('rc-teach');
SELECT test.ok((SELECT person = 'Kid' AND NOT mine FROM doubt_people(ARRAY(SELECT id FROM doubts))), 'the teacher sees who asked');
INSERT INTO doubt_replies (doubt_id, body) SELECT id, 'Because' FROM doubts;
SELECT test.refused($$INSERT INTO doubt_replies (doubt_id, body, from_staff) SELECT id, 'x', false FROM doubts$$, 'nobody chooses who a reply is from');
SELECT test.ok((SELECT answered_at IS NOT NULL FROM doubts), 'a teacher''s reply answers the doubt');
SELECT test.act_as('al-kid');
SELECT test.ok(test.told('al-kid', 'doubt') = 1 AND test.told('sl-mate', 'doubt') = 0, 'the student who asked is told');
DELETE FROM doubts;
SELECT test.ok((SELECT count(*) = 1 FROM doubts), 'an answered doubt stays for the class');
UPDATE doubts SET answered_at = NULL;
SELECT test.ok((SELECT answered_at IS NOT NULL FROM doubts), 'a student cannot mark doubts');
INSERT INTO doubt_replies (doubt_id, body) SELECT id, 'I still do not see it' FROM doubts;
SELECT test.ok((SELECT answered_at IS NULL FROM doubts), 'asking again reopens it');
SELECT test.act_as('sl-mate');
SELECT test.ok((SELECT count(*) FILTER (WHERE person IS NULL) = 2 AND count(*) FILTER (WHERE person = 'Class teacher') = 1 FROM doubt_people(ARRAY(SELECT id FROM doubts))), 'a classmate sees only the teacher''s name in the replies');
SELECT test.act_as('rc-teach');
UPDATE doubts SET answered_at = now();
SELECT test.ok((SELECT answered_at IS NOT NULL FROM doubts), 'a teacher can mark a doubt answered');
DELETE FROM storage.objects WHERE name = 'photo.jpg';
DELETE FROM doubts;
SELECT test.ok((SELECT count(*) = 0 FROM doubts) AND (SELECT count(*) = 0 FROM doubt_replies) AND (SELECT count(*) = 0 FROM storage.objects WHERE name = 'photo.jpg'), 'a teacher can remove a doubt with its picture');
SELECT test.act_as('head');
SELECT test.ok((SELECT count(*) = 1 AND bool_and(action = 'removed' AND subject = 'Kid (Renamed)' AND changes IS NULL) FROM audit_logs WHERE entity_type = 'doubts'), 'the log says whose doubt was removed, without its words');
SELECT test.ok((SELECT count(*) = 3 FROM audit_logs WHERE entity_type = 'library_items' AND action = 'added'), 'and keeps who added material');

SELECT test.act_as('sl-away');
INSERT INTO doubts (class_id, title) VALUES (test.id('sl-class', 1), 'Anyone?');
SELECT test.ok(test.told('head', 'doubt') = 1, 'administrators are told when a class has no teacher');
DELETE FROM doubts;
SELECT test.ok((SELECT count(*) = 0 FROM doubts), 'a student can take back a question nobody has answered');
INSERT INTO doubts (class_id, title) SELECT test.id('sl-class', 1), 'n' FROM generate_series(1, 20);
SELECT test.refused($$INSERT INTO doubts (class_id, title) VALUES (test.id('sl-class', 1), 'x')$$, 'a student can ask 20 questions a day', 'P0001');
