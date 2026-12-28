-- Alerts. Runs last, because it switches alert emails on.
\set QUIET 1
\o /dev/null
RESET ROLE;
SELECT set_config('request.jwt.claim.sub', '', false);
INSERT INTO auth.users (id, email) SELECT test.id('user-' || who, 0), who || '@example.test' FROM unnest(ARRAY['al-mum', 'al-kid', 'al-out']) who;
INSERT INTO profiles (id, full_name) SELECT id, 'Al' FROM auth.users WHERE email LIKE 'al-%' ON CONFLICT DO NOTHING;
INSERT INTO user_roles (user_id, role) VALUES (test.id('user-al-mum', 0), 'parent'), (test.id('user-al-kid', 0), 'student'), (test.id('user-al-out', 0), 'parent');
INSERT INTO students (id, user_id, full_name, email) VALUES (test.id('al', 1), test.id('user-al-kid', 0), 'Kid', 'kid@example.test');
INSERT INTO students (id, full_name, email) VALUES (test.id('al', 2), 'Other Kid', 'other-kid@example.test');
INSERT INTO parents (student_id, user_id, full_name, email) VALUES (test.id('al', 1), test.id('user-al-mum', 0), 'Mum', 'mum@example.test'), (test.id('al', 2), test.id('user-al-out', 0), 'Out', 'out@locuslearningcentre.com');
INSERT INTO classes (id, name) VALUES (test.id('al-class', 1), 'Alert class');
INSERT INTO student_classes (student_id, class_id) VALUES (test.id('al', 1), test.id('al-class', 1)), (test.id('al', 2), test.id('al-class', 1));
CREATE FUNCTION test.alerts(who text, kind text) RETURNS bigint LANGUAGE sql SECURITY DEFINER AS $$ SELECT count(*) FROM public.notifications WHERE user_id = test.id('user-al-' || who, 0) AND type = kind $$;
CREATE FUNCTION test.today() RETURNS date LANGUAGE sql AS $$ SELECT (now() AT TIME ZONE 'Asia/Kolkata')::date $$;

INSERT INTO attendance_records (student_id, class_id, attendance_date, status) VALUES (test.id('al', 1), test.id('al-class', 1), test.today(), 'absent');
SELECT test.ok(test.alerts('mum', 'absence') = 1 AND test.alerts('kid', 'absence') = 0 AND test.alerts('out', 'absence') = 0, 'an absence reaches that child''s parent only');
SELECT test.ok((SELECT bool_and(email_status = 'none') FROM notifications), 'no email waits while alert emails are off');
UPDATE attendance_records SET status = 'present' WHERE student_id = test.id('al', 1);
SELECT test.ok(test.alerts('mum', 'absence') = 0, 'a slip corrected before anyone was told disappears');
INSERT INTO attendance_records (student_id, class_id, attendance_date, status) VALUES (test.id('al', 1), test.id('al-class', 1), test.today() - 5, 'absent');
SELECT test.ok(test.alerts('mum', 'absence') = 0, 'old attendance entered later alerts nobody');

SET ROLE authenticated;
SELECT test.act_as('al-mum');
UPDATE alert_settings SET emails_on = true;
SELECT test.ok((SELECT NOT emails_on FROM alert_settings), 'a parent cannot switch alert emails on for everyone');
SELECT test.act_as('head');
UPDATE alert_settings SET emails_on = true;
SELECT test.ok((SELECT emails_on FROM alert_settings), 'an administrator can');
RESET ROLE;
SELECT set_config('request.jwt.claim.sub', '', false);

UPDATE attendance_records SET status = 'absent' WHERE student_id = test.id('al', 1) AND attendance_date = test.today();
SELECT test.ok((SELECT email_status = 'waiting' AND email_after > now() + interval '29 minutes' FROM notifications WHERE user_id = test.id('user-al-mum', 0) AND type = 'absence'), 'the absence email waits half an hour');
SELECT test.ok((SELECT count(*) = 0 FROM claim_alert_emails()), 'and is not sent early');
UPDATE notifications SET email_after = now() WHERE type = 'absence';
SELECT test.ok((SELECT count(*) = 1 AND bool_and(address = 'mum@example.test') FROM claim_alert_emails()), 'it goes to the parent''s own address');
SELECT test.ok((SELECT count(*) = 0 FROM claim_alert_emails()), 'and is handed out once');
SELECT finish_alert_emails(ARRAY(SELECT id FROM notifications WHERE type = 'absence'), '{}', '{}');
UPDATE attendance_records SET status = 'late' WHERE student_id = test.id('al', 1) AND attendance_date = test.today();
SELECT test.ok((SELECT count(*) = 1 AND bool_and(title = 'Attendance corrected for Kid' AND email_status = 'waiting') FROM notifications WHERE user_id = test.id('user-al-mum', 0) AND type = 'absence'), 'a parent who was told gets the correction');

INSERT INTO tests (id, title, subject, duration_minutes, total_marks, passing_marks, status, class_id) VALUES (test.id('al-test', 1), 'Quiz', 'Maths', 30, 10, 4, 'active', test.id('al-class', 1));
INSERT INTO offline_test_scores (test_id, student_id, obtained_marks, total_marks, percentage) VALUES (test.id('al-test', 1), test.id('al', 1), 7, 10, 70);
SELECT test.ok(test.alerts('mum', 'result') = 1 AND test.alerts('kid', 'result') = 1 AND test.alerts('out', 'result') = 0, 'a result reaches the student and their parent');
SELECT test.ok((SELECT message = 'You got 7 out of 10 in Quiz.' FROM notifications WHERE user_id = test.id('user-al-kid', 0) AND type = 'result'), 'in plain words');

INSERT INTO assignments (id, title, subject, due_date, class_id, status, assign_to, publish_at) VALUES
 (test.id('al-hw', 1), 'Now', 'Maths', now() + interval '2 days', test.id('al-class', 1), 'published', 'all', NULL), (test.id('al-hw', 2), 'Later', 'Maths', now() + interval '9 days', test.id('al-class', 1), 'published', 'all', now() + interval '7 days'),
 (test.id('al-hw', 3), 'For one', 'Maths', now() + interval '2 days', test.id('al-class', 1), 'published', 'specific', NULL);
INSERT INTO assignment_students (assignment_id, student_id) VALUES (test.id('al-hw', 3), test.id('al', 2));
INSERT INTO announcements (title, content, audience, class_id, created_by) VALUES ('Trip', 'On Friday', 'class', test.id('al-class', 1), test.id('user-head', 0)), ('Staff only', 'Meeting', 'teachers', NULL, test.id('user-head', 0));
SELECT run_alerts(); SELECT run_alerts();
SELECT test.ok(test.alerts('mum', 'homework') = 1 AND test.alerts('kid', 'homework') = 1 AND test.alerts('out', 'homework') = 2, 'homework is announced once, when released, to those who have it');
SELECT test.ok((SELECT count(*) = 3 AND bool_and(title = 'Trip') FROM notifications WHERE title IN ('Trip', 'Staff only') AND user_id IN (test.id('user-al-mum', 0), test.id('user-al-kid', 0), test.id('user-al-out', 0))), 'an announcement reaches its audience only');
SELECT test.ok((SELECT bool_and(email_status = 'none') FROM notifications WHERE type IN ('homework', 'announcement')), 'homework and announcements are not emailed unless chosen');

INSERT INTO conversations (id, subject, created_by) VALUES (test.id('al-chat', 1), 'Hello', test.id('user-head', 0));
INSERT INTO conversation_participants (conversation_id, user_id) VALUES (test.id('al-chat', 1), test.id('user-head', 0)), (test.id('al-chat', 1), test.id('user-al-mum', 0));
INSERT INTO messages (conversation_id, sender_id, content) SELECT test.id('al-chat', 1), test.id('user-head', 0), 'private words' FROM generate_series(1, 3);
SELECT test.ok((SELECT count(*) = 1 AND bool_and(message NOT LIKE '%private words%') FROM notifications WHERE type = 'message' AND user_id = test.id('user-al-mum', 0)), 'several messages make one alert, without their words');

SET ROLE authenticated;
SELECT test.act_as('al-mum');
SELECT test.ok((SELECT count(DISTINCT user_id) = 1 FROM notifications), 'people see only their own alerts');
UPDATE notifications SET is_read = true;
SELECT test.ok((SELECT bool_and(is_read) FROM notifications), 'and can mark them as read');
SELECT test.refused($$UPDATE notifications SET title = 'Changed'$$, 'but not change them');
SELECT test.refused($$INSERT INTO notifications (user_id, type, title, message) VALUES (auth.uid(), 'fee', 'Fake', 'Fake')$$, 'or add them');
SELECT test.refused($$SELECT notify_user(test.id('user-al-out', 0), 'fee', 'Fake', 'Fake', '/x', 'x')$$, 'or send them to others');
SELECT test.refused($$SELECT claim_alert_emails()$$, 'the email queue is for the server only');
SELECT test.ok((SELECT email FROM my_alert_choices() WHERE type = 'result') AND NOT (SELECT email FROM my_alert_choices() WHERE type = 'homework'), 'choices start from the defaults');
INSERT INTO alert_choices (type, email) VALUES ('result', false);
SELECT test.ok((SELECT NOT email FROM my_alert_choices() WHERE type = 'result'), 'a parent can turn an email off');
SELECT test.refused($$INSERT INTO alert_choices (user_id, type, email) VALUES (test.id('user-al-out', 0), 'result', false)$$, 'only for themselves');
SELECT test.act_as('head');
SELECT test.ok((SELECT count(*) = 0 FROM notifications WHERE user_id <> auth.uid()), 'an administrator''s bell has only their own alerts');
RESET ROLE;
SELECT set_config('request.jwt.claim.sub', '', false);

INSERT INTO tests (id, title, subject, duration_minutes, total_marks, passing_marks, status, class_id) VALUES (test.id('al-test', 2), 'Quiz 2', 'Maths', 30, 10, 4, 'active', test.id('al-class', 1));
INSERT INTO offline_test_scores (test_id, student_id, obtained_marks, total_marks, percentage) VALUES (test.id('al-test', 2), test.id('al', 1), 8, 10, 80), (test.id('al-test', 2), test.id('al', 2), 8, 10, 80);
SELECT test.ok((SELECT email_status = 'none' FROM notifications WHERE user_id = test.id('user-al-mum', 0) AND dedupe_key LIKE 'result:' || test.id('al-test', 2) || '%'), 'a parent''s choice is kept');
SELECT test.ok((SELECT address IS NULL FROM claim_alert_emails() WHERE message LIKE 'Other Kid got 8%'), 'a portal sign-in name is not used as an address');

INSERT INTO fee_structures (id, name, academic_year, due_days) VALUES (test.id('al-plan', 1), 'Alert plan', '2026-27', 2);
INSERT INTO student_fees (id, student_id, fee_structure_id, academic_year, total_amount, final_amount) VALUES (test.id('al-fee', 1), test.id('al', 1), test.id('al-plan', 1), '2026-27', 150000, 150000);
SELECT test.ok((SELECT message LIKE '₹1,50,000.00 is due by %' AND email_status = 'none' FROM notifications WHERE dedupe_key LIKE 'charge:%' AND user_id = test.id('user-al-mum', 0)), 'a new fee shows on the bell');
INSERT INTO fee_payments (student_id, student_fee_id, amount, payment_method) VALUES (test.id('al', 1), test.id('al-fee', 1), 150000, 'cash');
SELECT test.ok((SELECT count(*) = 1 FROM notifications WHERE dedupe_key LIKE 'payment:%' AND user_id = test.id('user-al-mum', 0) AND message LIKE '%Receipt R/%'), 'a payment shows on the bell with its receipt');
SELECT run_alerts();
SELECT test.ok((SELECT count(*) = 0 FROM notifications WHERE dedupe_key LIKE 'due:' || test.id('al-fee', 1) || '%'), 'a paid fee has no reminder');
