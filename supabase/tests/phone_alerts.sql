-- WhatsApp alerts. Uses the family from alerts.sql, and runs last because it adds results that other files would count.
\set QUIET 1
\o /dev/null
RESET ROLE;
SELECT set_config('request.jwt.claim.sub', '', false), set_config('request.jwt.claim.role', '', false);
INSERT INTO auth.users (id, email) VALUES (test.id('user-ph-dad', 0), 'ph-dad@example.test');
INSERT INTO user_roles (user_id, role) VALUES (test.id('user-ph-dad', 0), 'parent');
INSERT INTO parents (student_id, user_id, full_name, email, phone, whatsapp_number) VALUES (test.id('al', 1), test.id('user-ph-dad', 0), 'Dad', 'dad@example.test', '9876500001', '98765 00002');
INSERT INTO classes (id, name) VALUES (test.id('ph-class', 1), 'Phone class');
INSERT INTO student_classes (student_id, class_id) VALUES (test.id('al', 1), test.id('ph-class', 1));
CREATE FUNCTION test.phone(key text) RETURNS text LANGUAGE sql SECURITY DEFINER AS $$ SELECT phone_status FROM public.notifications WHERE user_id = test.id('user-ph-dad', 0) AND dedupe_key LIKE key || '%' $$;
CREATE FUNCTION test.absent(day integer) RETURNS void LANGUAGE sql AS $$ INSERT INTO attendance_records (student_id, class_id, attendance_date, status) VALUES (test.id('al', 1), test.id('ph-class', 1), test.today() - day, 'absent') $$;

SET ROLE authenticated;
SELECT test.act_as('head');
SELECT test.refused($$UPDATE alert_settings SET phone_on = true$$, 'an administrator''s browser cannot skip the connection check');
SELECT test.refused($$SELECT * FROM whatsapp_settings$$, 'or read the provider''s keys');
SELECT test.refused($$SELECT claim_phone_alerts()$$, 'or take messages from the queue');
SELECT test.act_as('ph-dad');
SELECT test.ok((SELECT NOT available AND NOT agreed AND number = '+919876500002' FROM my_phone_alerts()), 'the WhatsApp number comes before the phone number');
SELECT test.refused($$SELECT set_phone_alerts(true, '+919999999999')$$, 'a parent cannot agree for a number that is not theirs', 'P0001');
SELECT test.refused($$INSERT INTO phone_alert_consents (user_id, number) VALUES (auth.uid(), '+919999999999')$$, 'not even directly');
SELECT set_phone_alerts(true, '+919876500002');
SELECT test.act_as('al-kid');
SELECT test.refused($$SELECT set_phone_alerts(true, '+919876500002')$$, 'a student cannot ask for messages');
RESET ROLE;
SELECT set_config('request.jwt.claim.sub', '', false);

SELECT test.absent(1);
SELECT test.ok(test.phone('absence:') = 'none', 'nothing waits while WhatsApp alerts are off, even for a parent who agreed');
DELETE FROM attendance_records WHERE class_id = test.id('ph-class', 1); DELETE FROM notifications WHERE user_id = test.id('user-ph-dad', 0);

UPDATE alert_settings SET phone_on = true;
SELECT test.absent(1);
SELECT test.ok(test.phone('absence:') = 'waiting', 'an absence waits for a parent who agreed');
SELECT test.ok((SELECT count(*) = 0 FROM notifications WHERE phone_status <> 'none' AND user_id <> test.id('user-ph-dad', 0)), 'and for nobody who did not');
SELECT test.ok((SELECT count(*) = 0 FROM claim_phone_alerts()), 'it waits half an hour like the email');
UPDATE notifications SET phone_after = now() WHERE phone_status = 'waiting';
SELECT test.ok((SELECT count(*) = 1 AND bool_and(number = '+919876500002' AND type = 'absence' AND body LIKE 'Kid was marked absent in Phone class on %') FROM claim_phone_alerts()), 'it goes to the number they agreed to');
SELECT test.ok((SELECT count(*) = 0 FROM claim_phone_alerts()), 'and is handed out once');

SELECT finish_phone_alert(id, 'hold', NULL, 'Token') FROM notifications WHERE phone_status = 'sending';
SELECT test.ok((SELECT phone_status = 'waiting' AND phone_attempts = 0 AND phone_after > now() + interval '10 minutes' FROM notifications WHERE user_id = test.id('user-ph-dad', 0) AND type = 'absence'), 'a broken account uses up no attempts');
UPDATE notifications SET phone_after = now() WHERE phone_status = 'waiting';
SELECT claim_phone_alerts();
SELECT finish_phone_alert(id, 'sent', 'wamid.1') FROM notifications WHERE phone_status = 'sending';
SELECT record_phone_delivery('wamid.1', true); SELECT record_phone_delivery('wamid.1', false, 'Late news');
SELECT test.ok(test.phone('absence:') = 'delivered', 'late or repeated news does not undo a delivery');
UPDATE attendance_records SET status = 'present' WHERE class_id = test.id('ph-class', 1);
SELECT test.ok(test.phone('corrected:') = 'waiting', 'a parent told by WhatsApp gets the correction');

INSERT INTO tests (id, title, subject, duration_minutes, total_marks, passing_marks, status, class_id) VALUES (test.id('ph-test', 1), 'Quiz P', 'Maths', 30, 10, 4, 'active', test.id('ph-class', 1)), (test.id('ph-test', 2), 'Quiz Q', 'Maths', 30, 10, 4, 'active', test.id('ph-class', 1));
INSERT INTO offline_test_scores (test_id, student_id, obtained_marks, total_marks, percentage) VALUES (test.id('ph-test', 1), test.id('al', 1), 7, 10, 70);
SELECT test.ok(test.phone('result:' || test.id('ph-test', 1)) = 'none', 'results do not go to a phone unless chosen');
SET ROLE authenticated;
SELECT test.act_as('ph-dad');
INSERT INTO alert_choices (type, phone) VALUES ('result', true), ('message', true);
SELECT test.ok((SELECT email AND phone FROM my_alert_choices() WHERE type = 'result') AND (SELECT phone IS NULL FROM my_alert_choices() WHERE type = 'message'), 'choosing WhatsApp leaves the email choice alone, and private messages are not offered');
RESET ROLE;
SELECT set_config('request.jwt.claim.sub', '', false);
INSERT INTO offline_test_scores (test_id, student_id, obtained_marks, total_marks, percentage) VALUES (test.id('ph-test', 2), test.id('al', 1), 7, 10, 70);
SELECT test.ok(test.phone('result:' || test.id('ph-test', 2)) = 'waiting', 'a chosen result does');
SELECT notify_user(test.id('user-ph-dad', 0), 'message', 'New message', 'Someone wrote', '/messages', 'ph-message');
SELECT test.ok(test.phone('ph-message') = 'none', 'a private message never does');

SELECT notify_user(test.id('user-ph-dad', 0), 'fee', 'Fee due soon for Kid', 'It is due.', '/parent/fees', 'ph-fee');
UPDATE parents SET whatsapp_number = '9876500003' WHERE user_id = test.id('user-ph-dad', 0);
SELECT test.ok((SELECT count(*) = 0 FROM claim_phone_alerts()) AND test.phone('ph-fee') = 'none', 'a changed number stops everything until the parent agrees again');
UPDATE parents SET whatsapp_number = '9876500002' WHERE user_id = test.id('user-ph-dad', 0);
SELECT notify_user(test.id('user-ph-dad', 0), 'fee', 'Fee due soon for Kid', 'It is due.', '/parent/fees', 'ph-fee2');
SELECT test.ok((SELECT body = 'Fee due soon for Kid. It is due.' FROM claim_phone_alerts() WHERE type = 'fee'), 'a fee message names the child');
SELECT notify_user(test.id('user-ph-dad', 0), 'fee', 'Fee', 'Due.', '/parent/fees', 'ph-old');
UPDATE notifications SET created_at = now() - interval '2 days' WHERE dedupe_key = 'ph-old';
SELECT claim_phone_alerts();
SELECT test.ok(test.phone('ph-old') = 'none', 'old news is not sent late');
SELECT notify_user(test.id('user-ph-dad', 0), 'fee', 'Fee', 'Due.', '/parent/fees', 'ph-off');
UPDATE alert_settings SET phone_on = false;
SELECT test.ok((SELECT count(*) = 0 FROM claim_phone_alerts()) AND test.phone('ph-off') = 'none', 'switching off stops what is waiting');
UPDATE alert_settings SET phone_on = true;
SELECT stop_phone_alerts('+919876500002');
SELECT notify_user(test.id('user-ph-dad', 0), 'fee', 'Fee', 'Due.', '/parent/fees', 'ph-stop');
SELECT test.ok(test.phone('ph-stop') = 'none', 'a parent who replies STOP hears no more');
UPDATE alert_settings SET phone_on = false;
RESET ROLE;
