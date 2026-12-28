-- Event ownership, passing marks and announcement authors. Runs after records_and_marks.sql.
\set QUIET 1
\o /dev/null
RESET ROLE;
SELECT set_config('request.jwt.claim.sub', '', false);
INSERT INTO classes (id, name) VALUES (test.id('sf-class', 1), 'Not taught by Tara');
SET ROLE authenticated;

SELECT test.act_as('head');
INSERT INTO school_events (id, title, event_date, event_type, created_by) VALUES (test.id('sf-event', 1), 'Holiday', current_date, 'holiday', auth.uid());

SELECT test.act_as('tara');
INSERT INTO school_events (id, title, event_date, event_type, class_id, created_by) VALUES (test.id('sf-event', 2), 'Class test', current_date, 'exam', test.id('cls', 1), auth.uid());
DELETE FROM school_events WHERE id = test.id('sf-event', 1);
UPDATE school_events SET title = 'Changed' WHERE id = test.id('sf-event', 1);
UPDATE school_events SET title = 'Moved' WHERE id = test.id('sf-event', 2);
SELECT test.refused($$INSERT INTO school_events (title, event_date, event_type, created_by) VALUES ('Everyone', current_date, 'meeting', auth.uid())$$, 'a teacher cannot add an event for the whole centre');
SELECT test.refused($$INSERT INTO school_events (title, event_date, event_type, class_id, created_by) VALUES ('Other', current_date, 'meeting', test.id('sf-class', 1), auth.uid())$$, 'a teacher cannot add an event for a class they do not teach');
SELECT test.refused($$INSERT INTO tests (title, subject, duration_minutes, total_marks, passing_marks, class_id, created_by) VALUES ('Bad', 'Maths', 30, 10, 11, test.id('cls', 1), auth.uid())$$, 'passing marks cannot exceed the total', '23514');
INSERT INTO announcements (id, title, content, audience, class_id, created_by, author_name) VALUES (test.id('sf-news', 1), 'News', 'Text', 'class', test.id('cls', 1), auth.uid(), 'Somebody else');

SELECT test.act_as('asha');
SELECT test.refused($$INSERT INTO school_events (title, event_date, event_type, class_id, created_by) VALUES ('Party', current_date, 'meeting', test.id('cls', 1), auth.uid())$$, 'a student cannot add an event');
SELECT test.ok((SELECT author_name <> 'Somebody else' AND author_name <> '' FROM announcements WHERE id = test.id('sf-news', 1)), 'families see the real author of an announcement');

SELECT test.act_as('head');
SELECT test.ok((SELECT title = 'Holiday' FROM school_events WHERE id = test.id('sf-event', 1)), 'a teacher cannot change or delete an administrator''s event');
SELECT test.ok((SELECT title = 'Moved' FROM school_events WHERE id = test.id('sf-event', 2)), 'a teacher can change their own class event');
RESET ROLE;
