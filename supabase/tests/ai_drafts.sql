-- AI drafts and parent summaries. Runs after report_cards_and_calendar.sql and uses its people.
\set QUIET 1
\o /dev/null
RESET ROLE;
SELECT set_config('request.jwt.claim.sub', '', false);
INSERT INTO assignments (id, title, subject, due_date, class_id, created_by, status, assign_to) VALUES
 (test.id('ai-work', 1), 'Handed in', 'Maths', now() - interval '3 days', test.id('al-class', 1), test.id('user-rc-teach', 0), 'published', 'all'),
 (test.id('ai-work', 2), 'Missed', 'Maths', now() - interval '3 days', test.id('al-class', 1), test.id('user-rc-teach', 0), 'published', 'all'),
 (test.id('ai-work', 3), 'Not due', 'Maths', now() + interval '3 days', test.id('al-class', 1), test.id('user-rc-teach', 0), 'published', 'all'),
 (test.id('ai-work', 4), 'Draft', 'Maths', now() - interval '3 days', test.id('al-class', 1), test.id('user-rc-teach', 0), 'draft', 'all');
INSERT INTO assignment_submissions (assignment_id, student_id, submission_text, submission_date) VALUES (test.id('ai-work', 1), test.id('al', 1), 'Mine', now() - interval '2 days');
-- An older score in a subject that also has a recent one, for the comparison with the days before.
INSERT INTO tests (id, title, subject, duration_minutes, total_marks, passing_marks, status, class_id) VALUES (test.id('ai-test', 1), 'Earlier lab', 'Science', 30, 10, 4, 'active', test.id('al-class', 1));
INSERT INTO offline_test_scores (test_id, student_id, obtained_marks, total_marks, percentage, created_at) VALUES (test.id('ai-test', 1), test.id('al', 1), 3, 10, 30, now() - interval '30 days');
DELETE FROM notifications;
SET ROLE authenticated;

-- The switch and the limit
SELECT test.act_as('rc-teach');
SELECT test.refused($$SELECT claim_ai_draft('test')$$, 'no draft while the switch is off');
UPDATE ai_settings SET drafts_on = true;
SELECT test.ok((SELECT NOT drafts_on FROM ai_settings), 'a teacher cannot switch drafts on');
SELECT test.act_as('head');
UPDATE ai_settings SET drafts_on = true;
SELECT test.ok((SELECT drafts_on FROM ai_settings), 'an administrator can');
SELECT test.act_as('al-mum');
SELECT test.refused($$SELECT claim_ai_draft('test')$$, 'a parent cannot use AI drafts');
SELECT test.act_as('al-kid');
SELECT test.refused($$SELECT claim_ai_draft('test')$$, 'a student cannot use AI drafts');
SELECT test.act_as('rc-teach');
SELECT claim_ai_draft('test');
SELECT test.refused($$SELECT claim_ai_draft('other')$$, 'only known kinds are counted', '23514');
SELECT test.refused($$DELETE FROM ai_draft_uses$$, 'a teacher cannot clear the count');
SELECT test.ok((SELECT count(*) = 0 FROM ai_draft_uses), 'or read it');
SELECT claim_ai_draft('remark') FROM generate_series(1, 99);
SELECT test.refused($$SELECT claim_ai_draft('test')$$, 'the hundred and first draft in a day is refused', 'PT429');
SELECT test.act_as('rc-other');
SELECT claim_ai_draft('test');
SELECT test.act_as('head');
SELECT test.ok((SELECT count(*) = 101 FROM ai_draft_uses), 'an administrator sees how many were used');

-- Facts
SELECT test.act_as('rc-other');
SELECT test.refused($$SELECT progress_facts(test.id('al', 1), test.today() - 6, test.today())$$, 'a teacher cannot read about a student they do not teach');
SELECT test.act_as('al-mum');
SELECT test.refused($$SELECT progress_facts(test.id('al', 1), test.today() - 6, test.today())$$, 'a parent cannot ask for the facts');
SELECT test.act_as('rc-teach');
SELECT test.refused($$SELECT progress_facts(test.id('al', 1), test.today(), test.today() - 1)$$, 'the dates must be in order', 'P0001');
CREATE TEMP TABLE facts AS SELECT progress_facts(test.id('al', 1), test.today() - 20, test.today()) AS f;
SELECT test.ok((SELECT f->'homework' = '{"due": 2, "handed_in": 1, "late": 1}' FROM facts), 'homework counts only published work that was due');
SELECT test.ok((SELECT f->'attendance' = '{"attended": 2, "late": 1, "counted": 3}' FROM facts), 'attendance counts the same way as elsewhere');
SELECT test.ok((SELECT (s->>'percentage')::numeric = 50 AND (s->>'before')::numeric = 30 AND (s->>'tests')::int = 1 FROM facts, jsonb_array_elements(f->'subjects') s WHERE s->>'subject' = 'Science'), 'a subject is compared with the days before');

-- Sending
INSERT INTO parent_summaries (student_id, date_from, date_to, body) VALUES (test.id('al', 1), test.today() - 6, test.today(), 'Doing well');
SELECT test.refused($$INSERT INTO parent_summaries (student_id, date_from, date_to, body, sent_by) VALUES (test.id('al', 1), test.today(), test.today(), 'x', test.id('user-head', 0))$$, 'nobody can send as someone else');
SELECT test.refused($$UPDATE parent_summaries SET body = 'Changed'$$, 'a sent summary cannot be changed');
SELECT test.act_as('rc-other');
SELECT test.refused($$INSERT INTO parent_summaries (student_id, date_from, date_to, body) VALUES (test.id('al', 1), test.today(), test.today(), 'x')$$, 'a teacher cannot write to families of other classes');
SELECT test.ok((SELECT count(*) = 0 FROM parent_summaries), 'or read their summaries');
SELECT test.act_as('al-mum');
SELECT test.ok((SELECT count(*) = 1 FROM parent_summaries), 'the parent reads it');
SELECT test.ok((SELECT count(*) = 1 AND bool_and(link = '/parent/reports') FROM notifications WHERE title LIKE 'Progress summary%'), 'and gets an alert');
DELETE FROM parent_summaries;
SELECT test.ok((SELECT count(*) = 1 FROM parent_summaries), 'a parent cannot delete it');
SELECT test.act_as('al-kid');
SELECT test.ok((SELECT count(*) = 0 FROM parent_summaries) AND (SELECT count(*) = 0 FROM notifications WHERE title LIKE 'Progress summary%'), 'the student is not shown a note meant for parents');
SELECT test.act_as('al-out');
SELECT test.ok((SELECT count(*) = 0 FROM parent_summaries), 'another family does not see it');
SELECT test.act_as('rc-teach');
DELETE FROM parent_summaries;
SELECT test.act_as('al-mum');
SELECT test.ok((SELECT count(*) = 0 FROM parent_summaries) AND (SELECT count(*) = 0 FROM notifications WHERE title LIKE 'Progress summary%'), 'taking it back removes the alert too');

-- The homework marked alert
RESET ROLE;
SELECT set_config('request.jwt.claim.sub', '', false);
INSERT INTO assignment_submissions (assignment_id, student_id, submission_text, marks_obtained) VALUES (test.id('ai-work', 2), test.id('al', 1), 'Marked long ago', 5);
SET ROLE authenticated;
SELECT test.act_as('rc-teach');
UPDATE assignment_submissions SET marks_obtained = 7, feedback = 'Good', graded_by = auth.uid(), graded_at = now() WHERE assignment_id = test.id('ai-work', 1);
UPDATE assignment_submissions SET marks_obtained = 8, graded_at = now() + interval '1 minute' WHERE assignment_id = test.id('ai-work', 1);
UPDATE assignment_submissions SET marks_obtained = 6, graded_at = now() WHERE assignment_id = test.id('ai-work', 2);
SELECT test.ok((SELECT count(*) = 2 AND bool_and(graded_at IS NOT NULL) FROM assignment_submissions WHERE assignment_id IN (test.id('ai-work', 1), test.id('ai-work', 2))), 'the teacher marks homework');
SELECT test.act_as('al-mum');
SELECT test.ok((SELECT count(*) = 1 FROM notifications WHERE title = 'Homework marked: Handed in'), 'the parent hears once when homework is marked');
SELECT test.ok((SELECT count(*) = 0 FROM notifications WHERE title = 'Homework marked: Missed'), 'and not when older marks are corrected');
SELECT test.act_as('al-kid');
SELECT test.ok((SELECT count(*) = 1 FROM notifications WHERE title = 'Homework marked: Handed in'), 'the student hears too');

-- Staff accounts and the activity log
RESET ROLE;
SELECT set_config('request.jwt.claim.sub', '', false);
INSERT INTO auth.users (id, email) VALUES (test.id('user-ai-desk', 0), 'ai-desk@example.test');
INSERT INTO user_roles (user_id, role) VALUES (test.id('user-ai-desk', 0), 'staff');
INSERT INTO staff_members (user_id, full_name, email, permissions, is_active) VALUES (test.id('user-ai-desk', 0), 'Desk', 'ai-desk@example.test', '{students}', true);
SET ROLE authenticated;
SELECT test.act_as('rc-teach');
INSERT INTO parent_summaries (student_id, date_from, date_to, body) VALUES (test.id('al', 1), test.today() - 6, test.today(), 'Private words');
SELECT test.act_as('ai-desk');
SELECT test.refused($$SELECT claim_ai_draft('summary')$$, 'a staff account cannot use AI drafts');
SELECT test.ok((SELECT count(*) = 0 FROM parent_summaries), 'or read summaries');
SELECT test.act_as('head');
SELECT test.ok((SELECT count(*) = 1 AND bool_and(changes = '{"drafts_on": {"from": false, "to": true}}' AND performed_by = auth.uid()) FROM audit_logs WHERE entity_type = 'ai_settings'), 'the log says who switched drafts on');
SELECT test.ok((SELECT count(*) FILTER (WHERE action = 'added') = 2 AND count(*) FILTER (WHERE action = 'removed') = 1 AND bool_and(changes IS NULL AND subject IS NOT NULL) FROM audit_logs WHERE entity_type = 'parent_summaries'), 'and who sent or took back a summary, without its words');
