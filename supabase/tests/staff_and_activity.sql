-- Staff accounts reach only their own areas, and the log records who changed what. Runs after report_cards_and_calendar.sql.
\set QUIET 1
\o /dev/null
RESET ROLE;
SELECT set_config('request.jwt.claim.sub', '', false);
INSERT INTO auth.users (id, email) SELECT test.id('user-' || who, 0), who || '@example.test' FROM unnest(ARRAY['desk', 'marker', 'off', 'st-kid', 'st-mum']) who;
INSERT INTO user_roles (user_id, role) VALUES (test.id('user-desk', 0), 'staff'), (test.id('user-marker', 0), 'staff'), (test.id('user-off', 0), 'staff'), (test.id('user-st-kid', 0), 'student'), (test.id('user-st-mum', 0), 'parent');
INSERT INTO staff_members (user_id, full_name, email, permissions, is_active) VALUES
 (test.id('user-desk', 0), 'Desk Devi', 'desk@example.test', '{fees,students,registrations}', true),
 (test.id('user-marker', 0), 'Marker Mina', 'marker@example.test', '{attendance}', true),
 (test.id('user-off', 0), 'Off Omar', 'off@example.test', '{fees,students,registrations,attendance}', false);
INSERT INTO students (id, user_id, full_name, email, phone, board, grade, medical_conditions, blood_group) VALUES
 (test.id('st', 1), test.id('user-st-kid', 0), 'Staff Kid', 'st-kid@example.test', '+919800000001', 'CBSE', '9', 'Asthma', 'B+'), (test.id('st', 2), NULL, 'Second Kid', 'st-kid2@example.test', '+919800000002', 'CBSE', '9', NULL, 'O+');
INSERT INTO parents (id, student_id, user_id, full_name, email) VALUES (test.id('st-parent', 1), test.id('st', 1), test.id('user-st-mum', 0), 'Staff Mum', 'st-mum@example.test');
INSERT INTO classes (id, name) VALUES (test.id('st-class', 1), 'Nine A');
INSERT INTO student_classes (student_id, class_id) VALUES (test.id('st', 1), test.id('st-class', 1)), (test.id('st', 2), test.id('st-class', 1));
INSERT INTO fee_structures (id, name, academic_year) VALUES (test.id('st-plan', 1), 'Admission', '2026');
INSERT INTO student_fees (id, student_id, fee_structure_id, total_amount, final_amount, academic_year) VALUES (test.id('st-fee', 1), test.id('st', 1), test.id('st-plan', 1), 1000, 1000, '2026');
SELECT set_config('request.jwt.claim.role', 'service_role', false);
INSERT INTO student_registrations (id, first_name, last_name, email, parent_email, medical_conditions, registration_access_token) VALUES (test.id('st-reg', 1), 'New', 'Child', 'new-child@example.test', 'new-mum@example.test', 'Nut allergy', gen_random_uuid()), (test.id('st-reg', 2), 'Other', 'Child', 'other-child@example.test', 'other-mum@example.test', 'None', gen_random_uuid());
SELECT set_config('request.jwt.claim.role', '', false);
SET ROLE authenticated;

-- Fees
SELECT test.act_as('desk');
SELECT test.ok(record_student_fee_payment(test.id('st-fee', 1), 400, 'cash') IS NOT NULL, 'front desk staff can take a payment');
SELECT test.ok((SELECT count(*) = 1 FROM fee_payments WHERE student_id = test.id('st', 1)), 'and see it');
SELECT test.refused($$INSERT INTO fee_payments (student_id, student_fee_id, amount) VALUES (test.id('st', 1), test.id('st-fee', 1), -400)$$, 'staff cannot write a payment or refund directly');
UPDATE fee_payments SET amount = 1 WHERE student_id = test.id('st', 1);
DELETE FROM fee_payments WHERE student_id = test.id('st', 1);
UPDATE student_fees SET final_amount = 1 WHERE id = test.id('st-fee', 1);
SELECT test.ok((SELECT sum(amount) = 400 FROM fee_payments WHERE student_id = test.id('st', 1)) AND (SELECT final_amount = 1000 FROM student_fees WHERE id = test.id('st-fee', 1)), 'staff cannot change or delete payments and charges');
SELECT test.refused($$SELECT assign_fee_plan(test.id('st-plan', 1), ARRAY[test.id('st', 2)])$$, 'staff cannot assign fee plans');

-- Students and parents
UPDATE students SET phone = '+919800000009' WHERE id = test.id('st', 1);
UPDATE parents SET whatsapp_number = '+919800000010' WHERE id = test.id('st-parent', 1);
SELECT test.ok((SELECT phone = '+919800000009' FROM students WHERE id = test.id('st', 1)) AND (SELECT whatsapp_number = '+919800000010' FROM parents WHERE id = test.id('st-parent', 1)), 'staff can correct contact details');
SELECT test.refused($$UPDATE students SET grade = '10' WHERE id = test.id('st', 1)$$, 'staff cannot change a grade');
SELECT test.refused($$UPDATE students SET enrollment_status = 'inactive' WHERE id = test.id('st', 1)$$, 'staff cannot make a student inactive');
SELECT test.refused($$UPDATE students SET email = 'x@example.test' WHERE id = test.id('st', 1)$$, 'staff cannot change a sign-in email');
SELECT test.refused($$UPDATE parents SET user_id = auth.uid() WHERE id = test.id('st-parent', 1)$$, 'staff cannot take over a parent link');
SELECT test.refused($$INSERT INTO parents (student_id, user_id, full_name) VALUES (test.id('st', 1), auth.uid(), 'Me')$$, 'staff cannot link themselves to a child');
DELETE FROM students WHERE id = test.id('st', 1);
SELECT test.ok((SELECT count(*) = 1 FROM students WHERE id = test.id('st', 1)), 'staff cannot delete a student');

-- Registrations
SELECT test.ok((SELECT count(*) = 0 FROM student_registrations), 'staff cannot read the registrations table itself');
SELECT test.ok((SELECT count(*) = 2 AND bool_and(medical_conditions IS NULL AND blood_group IS NULL AND special_requirements IS NULL AND student_verification_token IS NULL AND parent_verification_token IS NULL AND registration_access_token IS NULL)
 FROM registrations_for_review() WHERE id IN (test.id('st-reg', 1), test.id('st-reg', 2))), 'they see waiting registrations without health notes or private codes');
SELECT review_registration(test.id('st-reg', 1), '{"first_name": "Newer", "middle_name": null}');
SELECT test.ok((SELECT first_name = 'Newer' AND last_name = 'Child' FROM registrations_for_review() WHERE id = test.id('st-reg', 1)), 'staff can correct a waiting registration');
SELECT test.refused($$SELECT review_registration(test.id('st-reg', 1), '{"approval_status": "approved"}')$$, 'staff cannot approve without the approval step');
SELECT test.refused($$SELECT review_registration(test.id('st-reg', 1), '{"student_email_verified": true}')$$, 'staff cannot mark an email as confirmed');
SELECT review_registration(test.id('st-reg', 2), '{"approval_status": "rejected", "rejection_reason": "Duplicate"}');
SELECT test.ok((SELECT rejection_reason = 'Duplicate' FROM registrations_for_review('rejected') WHERE id = test.id('st-reg', 2)), 'staff can reject a registration');
SELECT test.refused($$SELECT review_registration(test.id('st-reg', 2), '{"approval_status": "pending"}')$$, 'and cannot reopen one', 'P0001');

-- Health details
SELECT test.ok((SELECT count(*) = 0 FROM student_health) AND (SELECT count(*) = 1 AND bool_and(medical_conditions IS NULL AND blood_group IS NULL) FROM students WHERE id = test.id('st', 1)), 'staff cannot read health details anywhere');
SELECT test.refused($$UPDATE students SET medical_conditions = 'x' WHERE id = test.id('st', 1)$$, 'or write them');

-- Areas that are not theirs
SELECT test.ok((SELECT count(*) = 0 FROM attendance_records), 'front desk staff without attendance see none');
SELECT test.ok((SELECT count(*) = 0 FROM audit_logs) AND (SELECT count(*) = 0 FROM settings) AND (SELECT count(*) = 0 FROM report_cards) AND (SELECT count(*) = 0 FROM test_submissions) AND (SELECT count(*) = 0 FROM payment_transactions), 'nor the log, settings, results or online payment records');
UPDATE staff_members SET permissions = '{fees,students,registrations,attendance}' WHERE user_id = auth.uid();
SELECT test.ok((SELECT count(*) = 1 AND bool_and(cardinality(permissions) = 3) FROM staff_members), 'staff see only their own account and cannot widen it');
SELECT test.refused($$INSERT INTO user_roles (user_id, role) VALUES (auth.uid(), 'admin')$$, 'staff cannot make themselves an administrator');
SELECT test.refused($$SELECT staff_member_can(test.id('user-admin', 0), 'fees')$$, 'nobody can ask about another account');

-- Attendance only
SELECT test.act_as('marker');
INSERT INTO attendance_records (student_id, class_id, attendance_date, status, marked_by) VALUES
 (test.id('st', 1), test.id('st-class', 1), test.today(), 'present', auth.uid()), (test.id('st', 2), test.id('st-class', 1), test.today(), 'present', auth.uid());
UPDATE attendance_records SET status = 'absent' WHERE student_id = test.id('st', 2);
SELECT test.ok((SELECT count(*) = 1 FROM attendance_records WHERE student_id = test.id('st', 2) AND status = 'absent'), 'attendance staff can mark and correct');
SELECT test.refused($$INSERT INTO attendance_records (student_id, class_id, attendance_date, status, marked_by) VALUES (test.id('st', 1), test.id('st-class', 1), test.today() - 1, 'present', test.id('user-admin', 0))$$, 'but not in another person''s name');
SELECT test.ok((SELECT count(*) = 0 FROM fee_payments) AND (SELECT count(*) = 0 FROM student_fees) AND (SELECT count(*) = 0 FROM student_registrations), 'and see no fees or registrations');
SELECT test.refused($$SELECT count(*) FROM registrations_for_review()$$, 'not through the review list either');
SELECT test.ok((SELECT count(*) = 0 FROM student_health), 'nor health details');
SELECT test.refused($$SELECT record_student_fee_payment(test.id('st-fee', 1), 100, 'cash')$$, 'nor take a payment');
UPDATE students SET phone = '+919800000033' WHERE id = test.id('st', 1);
SELECT test.ok((SELECT phone = '+919800000009' FROM students WHERE id = test.id('st', 1)), 'nor change contact details');

-- Switched off
SELECT test.act_as('off');
SELECT test.ok((SELECT count(*) = 0 FROM students) AND (SELECT count(*) = 0 FROM fee_payments) AND (SELECT count(*) = 0 FROM student_registrations), 'a switched-off account sees nothing');
SELECT test.refused($$SELECT record_student_fee_payment(test.id('st-fee', 1), 100, 'cash')$$, 'and can take no payment');

-- Families gain nothing
SELECT test.act_as('st-mum');
SELECT test.ok((SELECT count(*) = 1 FROM students) AND (SELECT count(*) = 0 FROM staff_members) AND (SELECT count(*) = 0 FROM audit_logs), 'a parent still sees only their child, and no log');
SELECT test.ok((SELECT count(*) = 1 AND bool_and(medical_conditions = 'Asthma' AND blood_group = 'B+') FROM student_health), 'a parent still sees their own child''s health details');
SELECT test.refused($$SELECT count(*) FROM registrations_for_review()$$, 'and no registrations');
UPDATE parents SET phone = '+919800000044' WHERE id = test.id('st-parent', 1);
SELECT test.ok((SELECT phone = '+919800000044' FROM parents WHERE id = test.id('st-parent', 1)), 'and can still change their own number');

-- The log
SELECT test.act_as('head');
SELECT test.ok((SELECT count(*) = 1 AND bool_and(actor_name = 'Desk Devi' AND actor_role = 'Front desk' AND subject = 'Staff Kid' AND performed_by = test.id('user-desk', 0) AND (changes #>> '{amount,to}')::numeric = 400) FROM audit_logs WHERE entity_type = 'fee_payments' AND entity_id IN (SELECT id FROM fee_payments WHERE student_id = test.id('st', 1))), 'the log names who took a payment, for whom and how much');
SELECT test.ok((SELECT changes -> 'phone' = '{"from": "+919800000001", "to": "+919800000009"}' FROM audit_logs WHERE entity_type = 'students' AND actor_name = 'Desk Devi'), 'a correction keeps the old and new value');
SELECT test.ok((SELECT count(*) = 0 FROM audit_logs WHERE changes::text ~ 'token|login_email'), 'private codes stay out of the log');
SELECT test.ok((SELECT count(*) = 1 AND bool_and(row_count = 2 AND subject LIKE '%Kid (Nine A)%') FROM audit_logs WHERE entity_type = 'attendance_records' AND action = 'added' AND actor_name = 'Marker Mina'), 'marking a class is one entry');
SELECT test.ok((SELECT medical_conditions = 'Nut allergy' AND student_verification_token IS NULL FROM registrations_for_review() WHERE id = test.id('st-reg', 1)), 'an administrator still sees health notes when reviewing');
UPDATE students SET medical_conditions = 'Private note' WHERE id = test.id('st', 2);
SELECT test.ok((SELECT medical_conditions = 'Private note' AND blood_group = 'O+' FROM student_health WHERE student_id = test.id('st', 2)) AND (SELECT medical_conditions IS NULL FROM students WHERE id = test.id('st', 2)), 'a health note written to the student record is moved, and the others kept');
SELECT test.ok((SELECT changes = '{"medical_conditions": {"hidden": true}}' AND subject = 'Second Kid' FROM audit_logs WHERE entity_type = 'student_health'), 'health notes are named, never quoted');
SELECT test.ok((SELECT count(*) = 0 FROM audit_logs WHERE changes::text ~ 'Private note|Nut allergy|Asthma'), 'nor quoted anywhere else in the log');
INSERT INTO audit_logs (action, performed_by, actor_name, created_at) VALUES ('forged', test.id('user-desk', 0), 'Desk Devi', '2020-01-01');
SELECT test.ok((SELECT performed_by = auth.uid() AND actor_name IS DISTINCT FROM 'Desk Devi' AND created_at > now() - interval '1 day' FROM audit_logs WHERE action = 'forged'), 'an entry cannot be made in another name or at another time');
SELECT test.refused($$UPDATE audit_logs SET actor_name = 'x'$$, 'an administrator cannot change the log');
SELECT test.refused($$DELETE FROM audit_logs$$, 'or empty it');
UPDATE staff_members SET is_active = false WHERE user_id = test.id('user-desk', 0);
SELECT test.refused($$UPDATE staff_members SET user_id = test.id('user-off', 0) WHERE user_id = test.id('user-desk', 0)$$, 'an administrator cannot move an account to another person');
SELECT test.refused($$UPDATE staff_members SET permissions = '{everything}' WHERE user_id = test.id('user-desk', 0)$$, 'unknown areas are refused', '23514');
DELETE FROM students WHERE id = test.id('st', 1);
SELECT test.ok((SELECT count(*) = 1 FROM audit_logs WHERE entity_type = 'students' AND action = 'removed' AND subject = 'Staff Kid') AND (SELECT count(*) >= 1 FROM audit_logs WHERE entity_type = 'fee_payments' AND action = 'removed'), 'deleting a student is recorded with the payments that went with it');
SELECT test.act_as('desk');
SELECT test.ok((SELECT count(*) = 0 FROM students), 'switching an account off works at once');

-- Work done by the server for someone, and by nobody
RESET ROLE;
SELECT set_config('request.jwt.claim.sub', '', false), set_config('request.jwt.claim.role', 'service_role', false), set_config('request.headers', json_build_object('x-acting-user', test.id('user-marker', 0))::text, false);
SET ROLE service_role;
UPDATE students SET address = 'By server' WHERE id = test.id('st', 2);
SELECT test.ok((SELECT actor_name = 'Marker Mina' FROM audit_logs WHERE entity_id = test.id('st', 2) AND changes ? 'address'), 'server work is logged for the person it was done for');
SELECT test.refused($$DELETE FROM audit_logs$$, 'the server cannot empty the log either');
RESET ROLE;
SELECT set_config('request.jwt.claim.role', 'authenticated', false);
SET ROLE authenticated;
SELECT test.act_as('st-kid');
RESET ROLE;
SELECT set_config('request.headers', json_build_object('x-acting-user', test.id('user-admin', 0))::text, false), set_config('request.jwt.claim.sub', '', false), set_config('request.jwt.claim.role', 'anon', false);
SELECT test.ok(acting_user() IS NULL, 'a visitor cannot claim to act for someone');
SELECT set_config('request.headers', '', false), set_config('request.jwt.claim.role', '', false);
DELETE FROM auth.users WHERE id = test.id('user-desk', 0);
SELECT test.ok((SELECT count(*) > 0 AND bool_and(performed_by IS NULL) FROM audit_logs WHERE actor_name = 'Desk Devi'), 'removing an account keeps what it did');
