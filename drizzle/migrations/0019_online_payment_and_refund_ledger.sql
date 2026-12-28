-- One place records online money, whoever reports it first: the payer's browser, Razorpay's webhook, or an administrator's check.
-- Outcomes: credited or recorded (something changed), already (nothing to do), unknown (not one of our charges), mismatch (needs a person).

CREATE OR REPLACE FUNCTION public.credit_online_payment(p_order_id text, p_payment_id text, p_amount_paise bigint, p_currency text, p_signature text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  tx public.payment_transactions%ROWTYPE;
  added integer := 0;
BEGIN
  IF p_order_id IS NULL OR coalesce(p_payment_id, '') = '' THEN RAISE EXCEPTION 'An order and a payment are required'; END IF;
  SELECT * INTO tx FROM public.payment_transactions WHERE razorpay_order_id = p_order_id ORDER BY created_at LIMIT 1 FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('outcome', 'unknown'); END IF;
  IF p_amount_paise IS DISTINCT FROM round(tx.amount * 100)::bigint OR p_currency IS DISTINCT FROM tx.currency
     OR (tx.status = 'successful' AND tx.razorpay_payment_id IS DISTINCT FROM p_payment_id) THEN
    RETURN jsonb_build_object('outcome', 'mismatch', 'transaction_id', tx.id);
  END IF;
  UPDATE public.payment_transactions
    SET status = 'successful', razorpay_payment_id = p_payment_id, razorpay_signature = coalesce(p_signature, razorpay_signature)
    WHERE id = tx.id AND (status <> 'successful' OR razorpay_signature IS NULL AND p_signature IS NOT NULL);
  -- The transaction's id is reused as the payment's id, so a repeat cannot credit twice.
  IF NOT EXISTS (SELECT 1 FROM public.fee_payments WHERE transaction_id = p_payment_id AND amount > 0) THEN
    INSERT INTO public.fee_payments (id, student_id, student_fee_id, amount, payment_method, transaction_id, payment_date, notes)
    VALUES (tx.id, tx.student_id, tx.student_fee_id, tx.amount, 'razorpay', p_payment_id, now(), 'Online payment via Razorpay - Order ID: ' || p_order_id)
    ON CONFLICT (id) DO NOTHING;
    GET DIAGNOSTICS added = ROW_COUNT;
  END IF;
  RETURN jsonb_build_object('outcome', CASE WHEN added > 0 THEN 'credited' ELSE 'already' END,
    'transaction_id', tx.id, 'student_id', tx.student_id, 'student_fee_id', tx.student_fee_id, 'amount', tx.amount);
END $$;

-- Razorpay creates the order for a payment link only when it is paid, so the transaction is written here.
CREATE OR REPLACE FUNCTION public.credit_payment_link(p_link_id text, p_order_id text, p_payment_id text, p_amount_paise bigint, p_currency text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  link public.payment_links%ROWTYPE;
BEGIN
  IF p_order_id IS NULL OR coalesce(p_payment_id, '') = '' THEN RAISE EXCEPTION 'An order and a payment are required'; END IF;
  SELECT * INTO link FROM public.payment_links WHERE link_id = p_link_id FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('outcome', 'unknown'); END IF;
  IF p_amount_paise IS DISTINCT FROM round(link.amount * 100)::bigint OR p_currency IS DISTINCT FROM link.currency THEN
    RETURN jsonb_build_object('outcome', 'mismatch', 'payment_link_id', link.id);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.payment_transactions WHERE razorpay_order_id = p_order_id) THEN
    INSERT INTO public.payment_transactions (student_id, student_fee_id, razorpay_order_id, amount, currency, status, notes)
    VALUES (link.student_id, link.student_fee_id, p_order_id, link.amount, link.currency, 'pending', jsonb_build_object('type', 'payment_link', 'payment_link_id', link.id));
  END IF;
  UPDATE public.payment_links SET status = 'paid' WHERE id = link.id AND status <> 'paid';
  RETURN public.credit_online_payment(p_order_id, p_payment_id, p_amount_paise, p_currency);
END $$;

-- A refund is a negative payment, so every balance that adds up fee_payments includes it. A failed refund is taken back out.
CREATE OR REPLACE FUNCTION public.record_online_refund(p_refund_id text, p_payment_id text, p_amount_paise bigint, p_status text, p_reason text DEFAULT NULL, p_notes text DEFAULT NULL, p_processed_by uuid DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  tx public.payment_transactions%ROWTYPE;
  refund public.payment_refunds%ROWTYPE;
  new_status text := CASE WHEN p_status IN ('processed', 'failed') THEN p_status ELSE 'pending' END;
  changed integer;
BEGIN
  IF coalesce(p_refund_id, '') = '' OR p_amount_paise IS NULL OR p_amount_paise <= 0 THEN RAISE EXCEPTION 'A refund and a positive amount are required'; END IF;
  SELECT * INTO tx FROM public.payment_transactions WHERE razorpay_payment_id = p_payment_id AND status = 'successful' ORDER BY created_at LIMIT 1 FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('outcome', 'unknown'); END IF;
  -- A payment that was confirmed but never credited must be credited first, or the refund would raise the amount owed.
  PERFORM public.credit_online_payment(tx.razorpay_order_id, p_payment_id, round(tx.amount * 100)::bigint, tx.currency) WHERE tx.razorpay_order_id IS NOT NULL;

  SELECT * INTO refund FROM public.payment_refunds WHERE razorpay_refund_id = p_refund_id;
  IF NOT FOUND THEN
    INSERT INTO public.payment_refunds (payment_transaction_id, razorpay_refund_id, amount, status, reason, notes, processed_by, processed_at)
    VALUES (tx.id, p_refund_id, p_amount_paise / 100.0, new_status, coalesce(p_reason, 'other'), p_notes, p_processed_by, now())
    RETURNING * INTO refund;
  ELSIF refund.payment_transaction_id <> tx.id OR round(refund.amount * 100)::bigint <> p_amount_paise THEN
    RETURN jsonb_build_object('outcome', 'mismatch', 'refund_id', refund.id);
  ELSE
    -- Events can arrive out of order: processed is final, and failed only gives way to processed.
    UPDATE public.payment_refunds SET
      status = CASE WHEN status = 'processed' OR new_status = 'pending' AND status = 'failed' THEN status ELSE new_status END,
      -- The administrator's own form is the best record of why; Razorpay's copy only fills gaps.
      reason = CASE WHEN p_processed_by IS NULL THEN coalesce(reason, p_reason) ELSE coalesce(p_reason, reason) END,
      notes = CASE WHEN p_processed_by IS NULL THEN coalesce(notes, p_notes) ELSE coalesce(p_notes, notes) END,
      processed_by = coalesce(p_processed_by, processed_by)
    WHERE id = refund.id RETURNING * INTO refund;
  END IF;

  IF refund.status = 'failed' THEN
    DELETE FROM public.fee_payments WHERE id = refund.id AND payment_method = 'refund';
  ELSE
    INSERT INTO public.fee_payments (id, student_id, student_fee_id, amount, payment_method, transaction_id, payment_date, notes)
    VALUES (refund.id, tx.student_id, tx.student_fee_id, -refund.amount, 'refund', p_refund_id, coalesce(refund.processed_at, now()), 'Refund of online payment ' || p_payment_id)
    ON CONFLICT (id) DO NOTHING;
  END IF;
  GET DIAGNOSTICS changed = ROW_COUNT;
  RETURN jsonb_build_object('outcome', CASE WHEN changed > 0 THEN 'recorded' ELSE 'already' END, 'refund_id', refund.id, 'status', refund.status);
END $$;

REVOKE ALL ON FUNCTION public.credit_online_payment(text, text, bigint, text, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.credit_payment_link(text, text, text, bigint, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.record_online_refund(text, text, bigint, text, text, text, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.credit_online_payment(text, text, bigint, text, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.credit_payment_link(text, text, text, bigint, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.record_online_refund(text, text, bigint, text, text, text, uuid) TO service_role;

CREATE INDEX IF NOT EXISTS idx_payment_transactions_order_id ON public.payment_transactions (razorpay_order_id);
CREATE INDEX IF NOT EXISTS idx_payment_transactions_payment_id ON public.payment_transactions (razorpay_payment_id);
CREATE INDEX IF NOT EXISTS idx_payment_refunds_refund_id ON public.payment_refunds (razorpay_refund_id);
CREATE INDEX IF NOT EXISTS idx_fee_payments_transaction_id ON public.fee_payments (transaction_id);
