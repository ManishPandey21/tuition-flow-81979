-- Part 1: Fix RLS Policies for Parent Access
-- This allows parents to view their children's fee data

-- 1. Add policy for parents to view their children's fees on student_fees table
CREATE POLICY "Parents can view their children's fees"
ON public.student_fees
FOR SELECT
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.parents
    WHERE parents.student_id = student_fees.student_id
    AND parents.user_id = auth.uid()
  )
);

-- 2. Add policy for parents to view fee structure items related to their children's fees
CREATE POLICY "Parents can view fee structure items for their children"
ON public.fee_structure_items
FOR SELECT
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.student_fees sf
    JOIN public.parents p ON p.student_id = sf.student_id
    WHERE sf.fee_structure_id = fee_structure_items.fee_structure_id
    AND p.user_id = auth.uid()
  )
);

-- 3. Add policy for parents to view fee structures for their children
CREATE POLICY "Parents can view fee structures for their children"
ON public.fee_structures
FOR SELECT
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.student_fees sf
    JOIN public.parents p ON p.student_id = sf.student_id
    WHERE sf.fee_structure_id = fee_structures.id
    AND p.user_id = auth.uid()
  )
);

-- 4. Add table to track notification history (prevent spam)
CREATE TABLE IF NOT EXISTS public.fee_notification_log (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_fee_id UUID NOT NULL REFERENCES public.student_fees(id) ON DELETE CASCADE,
  parent_email TEXT NOT NULL,
  notification_type TEXT NOT NULL CHECK (notification_type IN ('due', 'overdue', 'reminder')),
  sent_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  payment_link TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS on notification log
ALTER TABLE public.fee_notification_log ENABLE ROW LEVEL SECURITY;

-- Allow admins to manage notification logs
CREATE POLICY "Admins can manage notification logs"
ON public.fee_notification_log
FOR ALL
TO authenticated
USING (public.has_role(auth.uid(), 'admin'::app_role));

-- Allow parents to view their notification logs
CREATE POLICY "Parents can view their notification logs"
ON public.fee_notification_log
FOR SELECT
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.student_fees sf
    JOIN public.parents p ON p.student_id = sf.student_id
    WHERE sf.id = fee_notification_log.student_fee_id
    AND p.user_id = auth.uid()
  )
);

-- Create index for performance
CREATE INDEX IF NOT EXISTS idx_fee_notification_log_student_fee_id ON public.fee_notification_log(student_fee_id);
CREATE INDEX IF NOT EXISTS idx_fee_notification_log_sent_at ON public.fee_notification_log(sent_at);