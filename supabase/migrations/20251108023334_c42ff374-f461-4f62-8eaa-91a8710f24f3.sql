-- Create update_updated_at_column function if it doesn't exist
CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- Create recurring payments table
CREATE TABLE IF NOT EXISTS public.recurring_payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  student_fee_id UUID NOT NULL REFERENCES public.student_fees(id) ON DELETE CASCADE,
  frequency TEXT NOT NULL DEFAULT 'monthly' CHECK (frequency IN ('monthly', 'quarterly', 'yearly')),
  amount NUMERIC NOT NULL CHECK (amount > 0),
  start_date DATE NOT NULL,
  next_payment_date DATE NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT true,
  razorpay_subscription_id TEXT,
  created_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.recurring_payments ENABLE ROW LEVEL SECURITY;

-- Policies for recurring_payments
CREATE POLICY "Admins can manage all recurring payments"
  ON public.recurring_payments
  FOR ALL
  USING (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Parents can view their own recurring payments"
  ON public.recurring_payments
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM students
      WHERE students.id = recurring_payments.student_id
      AND students.user_id = auth.uid()
    )
  );

CREATE POLICY "Parents can create recurring payments for their children"
  ON public.recurring_payments
  FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM students
      WHERE students.id = recurring_payments.student_id
      AND students.user_id = auth.uid()
    )
  );

CREATE POLICY "Parents can update their own recurring payments"
  ON public.recurring_payments
  FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM students
      WHERE students.id = recurring_payments.student_id
      AND students.user_id = auth.uid()
    )
  );

-- Create index for efficient queries
CREATE INDEX idx_recurring_payments_student_id ON public.recurring_payments(student_id);
CREATE INDEX idx_recurring_payments_next_payment_date ON public.recurring_payments(next_payment_date) WHERE is_active = true;

-- Add updated_at trigger
CREATE TRIGGER update_recurring_payments_updated_at
  BEFORE UPDATE ON public.recurring_payments
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();