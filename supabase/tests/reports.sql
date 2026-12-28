-- Reports and scheduled emails. Runs after fee_rules.sql.
\set QUIET 1
\o /dev/null
RESET ROLE;
SELECT set_config('request.jwt.claim.sub', '', false);
SET ROLE authenticated;

SELECT test.act_as('head');
SELECT test.ok((SELECT bool_and(jsonb_array_length(value) = jsonb_array_length(report->'columns')) FROM unnest(ARRAY['fee_collection', 'monthly_collection', 'outstanding_fees', 'test_results', 'subject_averages', 'attendance_summary', 'attendance_register', 'students', 'classes', 'teachers']) name,
 run_report(name) report, jsonb_array_elements(report->'rows' || CASE WHEN report->'totals' = 'null' THEN '[]' ELSE jsonb_build_array(report->'totals') END)), 'every report row matches its columns');
SELECT test.ok((run_report('fee_collection')->'totals'->>7)::numeric = (SELECT sum(amount + coalesce(late_fee, 0)) FROM fee_payments), 'payments received add up to the recorded payments');
SELECT test.ok((run_report('monthly_collection')->'totals'->>4)::numeric = (SELECT sum(amount + coalesce(late_fee, 0)) FROM fee_payments), 'monthly totals subtract refunds');
SELECT test.ok((run_report('outstanding_fees')->'totals'->>9)::numeric = (SELECT sum(greatest(0, final_amount - paid)) FROM (SELECT f.final_amount, coalesce((SELECT sum(amount) FROM fee_payments p WHERE p.student_fee_id = f.id), 0) AS paid FROM student_fees f) x), 'fees owed match the balances');
SELECT test.ok(jsonb_array_length(run_report('students', '{"period":"custom","from":"2001-01-01","to":"2001-12-31"}')->'rows') = 0, 'the chosen dates limit a report');
SELECT test.ok((SELECT bool_and(value->>2 = '9') FROM jsonb_array_elements(run_report('students', '{"grade":"9"}')->'rows')) IS NOT FALSE, 'the grade limits a report');
SELECT test.refused($$SELECT run_report('students', '{"period":"custom","from":"2026-02-01","to":"2026-01-01"}')$$, 'the first day must not be after the last', 'P0001');
SELECT test.refused($$SELECT run_report('passwords')$$, 'unknown reports are refused', 'P0001');

INSERT INTO report_configurations (id, name, category, report_type, filters, created_by) VALUES (test.id('rep', 1), 'Owed', 'outstanding_fees', 'custom', '{"period":"all"}', auth.uid());
SELECT test.refused($$INSERT INTO scheduled_reports (name, report_config_id, schedule_type, recipients, created_by) VALUES ('Owed', test.id('rep', 1), 'daily', '["not an address"]', auth.uid())$$, 'a schedule needs real addresses', 'P0001');
INSERT INTO scheduled_reports (id, name, report_config_id, schedule_type, recipients, created_by) VALUES (test.id('sched', 1), 'Owed', test.id('rep', 1), 'monthly', '["office@example.test"]', auth.uid());
SELECT test.ok((SELECT next_run_at > now() AND to_char(next_run_at AT TIME ZONE 'Asia/Kolkata', 'DD HH24:MI') = '01 07:00' FROM scheduled_reports WHERE id = test.id('sched', 1)), 'a monthly report is due at 7 am on the 1st in India');
SELECT test.refused($$SELECT claim_scheduled_reports()$$, 'due reports are handed out on the server only');
SELECT test.refused($$SELECT call_job('send-scheduled-reports')$$, 'people cannot start a timed job');
SELECT test.refused($$SELECT is_job_key('guess')$$, 'people cannot test the job key');
SELECT test.refused($$SELECT job_key FROM job_settings$$, 'the job key cannot be read');

SELECT test.act_as('tara');
SELECT test.ok(NOT EXISTS (SELECT 1 FROM jsonb_array_elements(run_report('fee_collection')->'rows')), 'a teacher gets no fees in a report');
SELECT test.refused($$INSERT INTO scheduled_reports (name, report_config_id, schedule_type, recipients, created_by) VALUES ('Mine', test.id('rep', 1), 'daily', '["me@example.test"]', auth.uid())$$, 'a teacher cannot schedule a report');
SELECT test.ok((SELECT count(*) = 0 FROM scheduled_reports), 'a teacher does not see the schedules');

RESET ROLE;
SELECT set_config('request.jwt.claim.sub', '', false);
SELECT test.ok((SELECT count(*) = 0 FROM claim_scheduled_reports()), 'a report is not sent before it is due');
UPDATE scheduled_reports SET next_run_at = now() - interval '1 minute' WHERE id = test.id('sched', 1);
SELECT test.ok((SELECT count(*) = 1 AND bool_and(report = 'outstanding_fees') FROM claim_scheduled_reports()), 'a due report is handed out');
SELECT test.ok((SELECT count(*) = 0 FROM claim_scheduled_reports()), 'and only once');
UPDATE scheduled_reports SET is_active = false WHERE id = test.id('sched', 1);
SELECT test.ok((SELECT count(*) = 1 FROM claim_scheduled_reports(test.id('sched', 1))), 'a paused report can still be sent by hand');
SELECT test.ok((SELECT next_run_at IS NULL FROM scheduled_reports WHERE id = test.id('sched', 1)), 'and stays paused');
