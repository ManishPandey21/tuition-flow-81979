-- Create payment_transactions table for tracking all online payments
CREATE TABLE public.payment_transactions (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  student_id UUID NOT NULL REFERENCES students(id),
  student_fee_id UUID NOT NULL REFERENCES student_fees(id),
  razorpay_order_id TEXT,
  razorpay_payment_id TEXT,
  razorpay_signature TEXT,
  amount NUMERIC NOT NULL,
  currency TEXT NOT NULL DEFAULT 'INR',
  status TEXT NOT NULL DEFAULT 'pending',
  payment_method TEXT,
  email TEXT,
  contact TEXT,
  notes JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Create payment_links table for generating payment links
CREATE TABLE public.payment_links (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  student_id UUID NOT NULL REFERENCES students(id),
  student_fee_id UUID NOT NULL REFERENCES student_fees(id),
  link_id TEXT NOT NULL UNIQUE,
  short_url TEXT,
  amount NUMERIC NOT NULL,
  currency TEXT NOT NULL DEFAULT 'INR',
  description TEXT,
  status TEXT NOT NULL DEFAULT 'active',
  expires_at TIMESTAMP WITH TIME ZONE,
  created_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Create payment_refunds table for refund management
CREATE TABLE public.payment_refunds (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  payment_transaction_id UUID NOT NULL REFERENCES payment_transactions(id),
  razorpay_refund_id TEXT,
  amount NUMERIC NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  reason TEXT,
  notes TEXT,
  processed_by UUID REFERENCES auth.users(id),
  processed_at TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.payment_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_refunds ENABLE ROW LEVEL SECURITY;

-- RLS Policies for payment_transactions
CREATE POLICY "Admins can manage all payment transactions"
ON public.payment_transactions
FOR ALL
TO authenticated
USING (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Students can view their own payment transactions"
ON public.payment_transactions
FOR SELECT
TO authenticated
USING (EXISTS (
  SELECT 1 FROM students
  WHERE students.id = payment_transactions.student_id
  AND students.user_id = auth.uid()
));

CREATE POLICY "Students can create their own payment transactions"
ON public.payment_transactions
FOR INSERT
TO authenticated
WITH CHECK (EXISTS (
  SELECT 1 FROM students
  WHERE students.id = payment_transactions.student_id
  AND students.user_id = auth.uid()
));

-- RLS Policies for payment_links
CREATE POLICY "Admins can manage all payment links"
ON public.payment_links
FOR ALL
TO authenticated
USING (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Students can view their own payment links"
ON public.payment_links
FOR SELECT
TO authenticated
USING (EXISTS (
  SELECT 1 FROM students
  WHERE students.id = payment_links.student_id
  AND students.user_id = auth.uid()
));

-- RLS Policies for payment_refunds
CREATE POLICY "Admins can manage all payment refunds"
ON public.payment_refunds
FOR ALL
TO authenticated
USING (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Students can view their own payment refunds"
ON public.payment_refunds
FOR SELECT
TO authenticated
USING (EXISTS (
  SELECT 1 FROM payment_transactions pt
  JOIN students s ON s.id = pt.student_id
  WHERE pt.id = payment_refunds.payment_transaction_id
  AND s.user_id = auth.uid()
));

-- Create indexes for better performance
CREATE INDEX idx_payment_transactions_student_id ON public.payment_transactions(student_id);
CREATE INDEX idx_payment_transactions_status ON public.payment_transactions(status);
CREATE INDEX idx_payment_links_student_id ON public.payment_links(student_id);
CREATE INDEX idx_payment_links_link_id ON public.payment_links(link_id);
CREATE INDEX idx_payment_refunds_transaction_id ON public.payment_refunds(payment_transaction_id);

-- Add trigger for updated_at
CREATE TRIGGER update_payment_transactions_updated_at
BEFORE UPDATE ON public.payment_transactions
FOR EACH ROW
EXECUTE FUNCTION public.handle_updated_at();

CREATE TRIGGER update_payment_links_updated_at
BEFORE UPDATE ON public.payment_links
FOR EACH ROW
EXECUTE FUNCTION public.handle_updated_at();

CREATE TRIGGER update_payment_refunds_updated_at
BEFORE UPDATE ON public.payment_refunds
FOR EACH ROW
EXECUTE FUNCTION public.handle_updated_at();