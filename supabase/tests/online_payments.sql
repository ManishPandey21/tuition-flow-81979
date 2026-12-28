-- Runs after family_and_messaging.sql in the same database. Each student there owes 1000 and has paid 400.
\set QUIET 1
\o /dev/null
RESET ROLE;
CREATE FUNCTION test.owed(n int) RETURNS numeric LANGUAGE sql SECURITY DEFINER AS $$ SELECT recurring_fee_balance(test.id('due', n), test.id('fam', n)) $$;
GRANT USAGE ON SCHEMA test TO service_role;
INSERT INTO payment_transactions (id, student_id, student_fee_id, razorpay_order_id, amount) VALUES (test.id('tx', 1), test.id('fam', 1), test.id('due', 1), 'order_1', 600);
INSERT INTO payment_links (id, student_id, student_fee_id, link_id, amount) VALUES (test.id('lnk', 2), test.id('fam', 2), test.id('due', 2), 'plink_2', 600);

-- Nobody signed in can credit a fee, not even their own
SET ROLE authenticated;
SELECT test.act_as('mum');
SELECT test.refused($$SELECT credit_online_payment('order_1', 'pay_1', 60000, 'INR')$$, 'a parent cannot credit a payment');
SELECT test.refused($$SELECT credit_payment_link('plink_2', 'order_2', 'pay_2', 60000, 'INR')$$, 'a parent cannot credit a payment link');
SELECT test.refused($$SELECT record_online_refund('rfnd_1', 'pay_1', 100, 'processed')$$, 'a parent cannot record a refund');
SELECT test.act_as('head');
SELECT test.refused($$SELECT credit_online_payment('order_1', 'pay_1', 60000, 'INR')$$, 'an administrator credits online payments only through the server');
RESET ROLE;
SET ROLE anon;
SELECT test.refused($$SELECT credit_online_payment('order_1', 'pay_1', 60000, 'INR')$$, 'a visitor cannot credit a payment');
RESET ROLE;
SET ROLE service_role;

-- Checkout payments
SELECT test.ok(credit_online_payment('order_x', 'pay_1', 60000, 'INR')->>'outcome' = 'unknown', 'an order that is not ours is ignored');
SELECT test.ok(credit_online_payment('order_1', 'pay_1', 59999, 'INR')->>'outcome' = 'mismatch' AND test.owed(1) = 600, 'a different amount credits nothing');
SELECT test.ok(credit_online_payment('order_1', 'pay_1', 60000, 'USD')->>'outcome' = 'mismatch' AND test.owed(1) = 600, 'a different currency credits nothing');
SELECT test.ok(credit_online_payment('order_1', 'pay_1', 60000, 'INR')->>'outcome' = 'credited', 'a captured payment is credited');
SELECT test.ok(test.owed(1) = 0, 'the payment settles the fee');
SELECT test.ok(credit_online_payment('order_1', 'pay_1', 60000, 'INR', 'sig')->>'outcome' = 'already', 'the same payment reported again changes nothing');
SELECT test.ok(test.owed(1) = 0, 'a repeat does not credit twice');
SELECT test.ok(credit_online_payment('order_1', 'pay_other', 60000, 'INR')->>'outcome' = 'mismatch' AND test.owed(1) = 0, 'a second payment on a paid order is left for a person');

-- Payment links
SELECT test.ok(credit_payment_link('plink_x', 'order_2', 'pay_2', 60000, 'INR')->>'outcome' = 'unknown', 'a link that is not ours is ignored');
SELECT test.ok(credit_payment_link('plink_2', 'order_2', 'pay_2', 100, 'INR')->>'outcome' = 'mismatch', 'a different link amount credits nothing');
SELECT test.ok(credit_payment_link('plink_2', 'order_2', 'pay_2', 60000, 'INR')->>'outcome' = 'credited', 'a paid link is credited');
SELECT test.ok(credit_payment_link('plink_2', 'order_2', 'pay_2', 60000, 'INR')->>'outcome' = 'already', 'a paid link reported again changes nothing');
SELECT test.ok(test.owed(2) = 0 AND (SELECT status = 'paid' FROM payment_links WHERE link_id = 'plink_2')
  AND (SELECT count(*) = 1 FROM payment_transactions WHERE razorpay_payment_id = 'pay_2' AND status = 'successful'), 'a paid link settles the fee and can be refunded like any payment');

-- A payment the centre entered by hand with its Razorpay ID
INSERT INTO payment_transactions (student_id, student_fee_id, razorpay_order_id, amount) VALUES (test.id('fam', 3), test.id('due', 3), 'order_3', 600);
INSERT INTO fee_payments (student_id, student_fee_id, amount, payment_method, transaction_id) VALUES (test.id('fam', 3), test.id('due', 3), 600, 'upi', 'pay_3');
SELECT test.ok(credit_online_payment('order_3', 'pay_3', 60000, 'INR')->>'outcome' = 'already' AND test.owed(3) = 0, 'a payment already entered by hand under its Razorpay ID is not credited twice');

-- Refunds
SELECT test.ok(record_online_refund('rfnd_0', 'pay_x', 10000, 'processed')->>'outcome' = 'unknown', 'a refund of someone else''s payment is ignored');
SELECT test.ok(record_online_refund('rfnd_1', 'pay_1', 10050, 'pending')->>'outcome' = 'recorded' AND test.owed(1) = 100.50, 'a refund raises the balance at once');
SELECT test.ok(record_online_refund('rfnd_1', 'pay_1', 10050, 'pending', 'overpayment', 'why', test.id('user-head', 0))->>'outcome' = 'already' AND test.owed(1) = 100.50, 'the same refund reported twice counts once');
SELECT test.ok(record_online_refund('rfnd_1', 'pay_1', 10050, 'processed', 'other')->>'status' = 'processed', 'a refund moves on to processed');
SELECT test.ok(record_online_refund('rfnd_1', 'pay_1', 10050, 'pending')->>'status' = 'processed' AND record_online_refund('rfnd_1', 'pay_1', 10050, 'failed')->>'status' = 'processed', 'late news does not undo a processed refund');
SELECT test.ok((SELECT reason = 'overpayment' AND notes = 'why' AND processed_by = test.id('user-head', 0) FROM payment_refunds WHERE razorpay_refund_id = 'rfnd_1'), 'the administrator''s reason is kept');
SELECT test.ok(record_online_refund('rfnd_2', 'pay_1', 5000, 'pending')->>'outcome' = 'recorded' AND test.owed(1) = 150.50, 'a second part refund adds up');
SELECT test.ok(record_online_refund('rfnd_2', 'pay_1', 5000, 'failed')->>'status' = 'failed' AND test.owed(1) = 100.50, 'a failed refund is taken back out');
SELECT test.ok(record_online_refund('rfnd_2', 'pay_1', 5000, 'pending')->>'status' = 'failed' AND test.owed(1) = 100.50, 'late news does not revive a failed refund');
SELECT test.ok(record_online_refund('rfnd_3', 'pay_2', 60000, 'processed')->>'outcome' = 'recorded' AND test.owed(2) = 600, 'a payment link refund raises the balance');

-- A payment confirmed before this change but never credited
INSERT INTO payment_transactions (student_id, student_fee_id, razorpay_order_id, razorpay_payment_id, amount, status) VALUES (test.id('fam', 2), test.id('due', 2), 'order_4', 'pay_4', 600, 'successful');
SELECT test.ok(record_online_refund('rfnd_4', 'pay_4', 60000, 'processed')->>'outcome' = 'recorded' AND test.owed(2) = 600, 'refunding an uncredited payment leaves the balance as it was');
RESET ROLE;

-- Balances stay usable after a refund
SET ROLE authenticated;
SELECT test.act_as('mum');
SELECT test.ok((SELECT count(*) = 1 AND sum(amount) = -100.50 FROM fee_payments WHERE payment_method = 'refund' AND student_id = test.id('fam', 1)), 'a parent sees the refund in their history');
SELECT test.act_as('head');
SELECT record_student_fee_payment(test.id('due', 1), 100.50, 'cash');
SELECT test.refused($$SELECT record_student_fee_payment(test.id('due', 1), 1, 'cash')$$, 'a refunded fee can be paid again, up to what is owed', 'P0001');
RESET ROLE;
