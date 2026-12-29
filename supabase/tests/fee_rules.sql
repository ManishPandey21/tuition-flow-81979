-- Due dates, discounts, late fees and receipts. Runs after records_and_marks.sql.
\set QUIET 1
\o /dev/null
RESET ROLE;
SELECT set_config('request.jwt.claim.sub', '', false);
INSERT INTO students (id, full_name, email) VALUES (test.id('fr', 1), 'Fee One', 'fee1@example.test'), (test.id('fr', 2), 'Fee Two', 'fee2@example.test'), (test.id('fr', 3), 'Fee Three', 'fee3@example.test');
INSERT INTO fee_structures (id, name, academic_year, due_days) VALUES (test.id('fr-plan', 1), 'Mixed', '2026-27', 10), (test.id('fr-plan', 2), 'Tuition only', '2026-27', 5);
INSERT INTO fee_structure_items (fee_structure_id, fee_type, fee_name, amount, frequency) VALUES
 (test.id('fr-plan', 1), 'tuition', 'Tuition', 900, 'monthly'), (test.id('fr-plan', 1), 'library', 'Library', 100, 'monthly'), (test.id('fr-plan', 1), 'exam', 'Exams', 1200, 'annual'),
 (test.id('fr-plan', 2), 'tuition', 'Tuition', 2000, 'monthly');
INSERT INTO fee_discounts (id, name, discount_type, discount_value, applicable_fee_types) VALUES
 (test.id('fr-disc', 1), 'Sibling', 'percentage', 10, '{tuition}'), (test.id('fr-disc', 2), 'Fixed', 'fixed_amount', 5000, NULL);
INSERT INTO student_discounts (student_id, discount_id) VALUES (test.id('fr', 1), test.id('fr-disc', 1));
SET ROLE authenticated;

SELECT test.act_as('tara');
SELECT test.refused($$SELECT assign_fee_plan(test.id('fr-plan', 1), ARRAY[test.id('fr', 1)])$$, 'a teacher cannot assign fees');

SELECT test.act_as('head');
SELECT test.ok(assign_fee_plan(test.id('fr-plan', 1), ARRAY[test.id('fr', 1), test.id('fr', 2)]) = 4, 'monthly and yearly items become separate charges');
SELECT test.ok(assign_fee_plan(test.id('fr-plan', 1), ARRAY[test.id('fr', 1)]) = 0, 'a plan is not charged twice');
SELECT test.ok((SELECT bool_and(total_amount = CASE billing_frequency WHEN 'monthly' THEN 1000 ELSE 1200 END) AND count(*) = 2 FROM student_fees WHERE student_id = test.id('fr', 2)), 'each charge has its own amount');
SELECT test.ok((SELECT discount_amount = 90 AND final_amount = 910 FROM student_fees WHERE student_id = test.id('fr', 1) AND billing_frequency = 'monthly'), 'a tuition discount applies to the tuition part only');
SELECT test.ok((SELECT discount_amount = 0 AND final_amount = 1200 FROM student_fees WHERE student_id = test.id('fr', 1) AND billing_frequency = 'annual'), 'a tuition discount leaves exam fees alone');
SELECT test.ok((SELECT bool_and(due_date = (now() AT TIME ZONE 'Asia/Kolkata')::date + 10) FROM student_fees WHERE student_id = test.id('fr', 1)), 'the due date follows the plan');
SELECT test.ok((SELECT monthly_fee = 1000 AND monthly_fee_structure_id = test.id('fr-plan', 1) FROM students WHERE id = test.id('fr', 1)), 'the saved monthly fee is the amount before discounts');
INSERT INTO student_discounts (student_id, discount_id) VALUES (test.id('fr', 3), test.id('fr-disc', 2));
SELECT test.ok(assign_fee_plan(test.id('fr-plan', 2), ARRAY[test.id('fr', 3)], '{"monthly": 1500}') = 1, 'an individual amount can be given');
SELECT test.ok((SELECT total_amount = 1500 AND final_amount = 0 FROM student_fees WHERE student_id = test.id('fr', 3)), 'a discount never makes a fee negative');
SELECT test.refused($$SELECT apply_late_fees()$$, 'late fees run on the server only');

-- Late fees: 5% after 3 days, at most 40.
INSERT INTO late_fee_config (id, fee_structure_id, grace_period_days, late_fee_type, late_fee_value, max_late_fee, is_active) VALUES (test.id('fr-late', 1), test.id('fr-plan', 1), 3, 'percentage', 5, 40, false);
RESET ROLE;
SELECT set_config('request.jwt.claim.sub', '', false);
UPDATE student_fees SET due_date = (now() AT TIME ZONE 'Asia/Kolkata')::date - 4 WHERE student_id IN (test.id('fr', 1), test.id('fr', 2));
SELECT test.ok(apply_late_fees() = 0, 'a rule that is off adds nothing');
UPDATE late_fee_config SET is_active = true WHERE id = test.id('fr-late', 1);
SELECT test.ok(apply_late_fees() = 0, 'switching a rule on does not charge bills that were already due');
UPDATE late_fee_config SET applies_from = applies_from - 30 WHERE id = test.id('fr-late', 1);
INSERT INTO fee_payments (student_id, student_fee_id, amount, payment_method) SELECT student_id, id, final_amount, 'cash' FROM student_fees WHERE student_id = test.id('fr', 1) AND billing_frequency = 'annual';
INSERT INTO fee_payments (student_id, student_fee_id, amount, payment_method) SELECT student_id, id, 510, 'cash' FROM student_fees WHERE student_id = test.id('fr', 1) AND billing_frequency = 'monthly';
SELECT test.ok(apply_late_fees() = 3, 'only unpaid charges get a late fee');
SELECT test.ok((SELECT late_fee_amount = 20 AND final_amount = 930 FROM student_fees WHERE student_id = test.id('fr', 1) AND billing_frequency = 'monthly'), 'a late fee is a share of what is still owed');
SELECT test.ok((SELECT late_fee_amount = 40 FROM student_fees WHERE student_id = test.id('fr', 2) AND billing_frequency = 'annual'), 'a late fee stops at its maximum');
UPDATE student_fees SET final_amount = final_amount - late_fee_amount, late_fee_amount = 0 WHERE student_id = test.id('fr', 2);
SELECT test.ok(apply_late_fees() = 0, 'a late fee is added once, and a waived one stays waived');

SELECT test.ok((SELECT count(*) = count(DISTINCT receipt_number) AND bool_and(receipt_number ~ '^RF?/\d{4}-\d{2}/\d{4,}$') FROM fee_payments), 'every payment has its own receipt number');
INSERT INTO fee_payments (id, student_id, student_fee_id, amount, payment_method, payment_date) SELECT test.id('fr-pay', 1), student_id, id, 1, 'cash', '2031-03-31 18:29+00' FROM student_fees WHERE student_id = test.id('fr', 2) AND billing_frequency = 'annual';
INSERT INTO fee_payments (id, student_id, student_fee_id, amount, payment_method, payment_date) SELECT test.id('fr-pay', 2), student_id, id, 1, 'cash', '2031-03-31 18:31+00' FROM student_fees WHERE student_id = test.id('fr', 2) AND billing_frequency = 'annual';
UPDATE fee_payments SET receipt_number = 'mine' WHERE id = test.id('fr-pay', 1);
SELECT test.ok((SELECT string_agg(receipt_number, ' ' ORDER BY payment_date) = 'R/2030-31/0001 R/2031-32/0001' FROM fee_payments WHERE id IN (test.id('fr-pay', 1), test.id('fr-pay', 2))), 'receipts restart each April in Indian time and cannot be renumbered');
DELETE FROM fee_payments WHERE id IN (test.id('fr-pay', 1), test.id('fr-pay', 2));
