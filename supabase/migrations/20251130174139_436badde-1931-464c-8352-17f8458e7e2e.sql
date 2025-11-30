-- Create email_logs table for tracking sent emails
CREATE TABLE IF NOT EXISTS public.email_logs (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  sent_by UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  recipient_type TEXT NOT NULL CHECK (recipient_type IN ('single', 'class', 'grade', 'board', 'all')),
  recipient_filter JSONB, -- stores the filter details (class_id, grade, board, etc.)
  subject TEXT NOT NULL,
  body TEXT NOT NULL,
  recipients JSONB NOT NULL, -- array of {email, name, type: 'parent'|'student'}
  total_recipients INTEGER NOT NULL,
  cc TEXT[], -- array of CC emails
  bcc TEXT[], -- array of BCC emails
  attachments JSONB, -- array of {name, url, type: 'storage'|'direct'}
  template TEXT, -- template used if any
  status TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'sending', 'sent', 'failed', 'partially_sent')),
  delivery_stats JSONB DEFAULT '{"sent": 0, "delivered": 0, "opened": 0, "bounced": 0, "failed": 0}'::jsonb,
  maileroo_message_ids TEXT[], -- array of Maileroo message IDs for tracking
  error_message TEXT,
  sent_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Create index for faster queries
CREATE INDEX idx_email_logs_sent_by ON public.email_logs(sent_by);
CREATE INDEX idx_email_logs_sent_at ON public.email_logs(sent_at DESC);
CREATE INDEX idx_email_logs_status ON public.email_logs(status);
CREATE INDEX idx_email_logs_recipient_type ON public.email_logs(recipient_type);

-- Enable RLS
ALTER TABLE public.email_logs ENABLE ROW LEVEL SECURITY;

-- RLS Policies
CREATE POLICY "Admins can view all email logs"
  ON public.email_logs
  FOR SELECT
  USING (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Admins can insert email logs"
  ON public.email_logs
  FOR INSERT
  WITH CHECK (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Admins can update email logs"
  ON public.email_logs
  FOR UPDATE
  USING (has_role(auth.uid(), 'admin'::app_role));

-- Add trigger for updated_at
CREATE TRIGGER update_email_logs_updated_at
  BEFORE UPDATE ON public.email_logs
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

-- Create email_tracking_events table for detailed tracking
CREATE TABLE IF NOT EXISTS public.email_tracking_events (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  email_log_id UUID NOT NULL REFERENCES public.email_logs(id) ON DELETE CASCADE,
  recipient_email TEXT NOT NULL,
  event_type TEXT NOT NULL CHECK (event_type IN ('sent', 'delivered', 'opened', 'bounced', 'failed', 'clicked')),
  event_data JSONB, -- additional event details from Maileroo
  maileroo_message_id TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Create indexes for tracking events
CREATE INDEX idx_email_tracking_events_email_log_id ON public.email_tracking_events(email_log_id);
CREATE INDEX idx_email_tracking_events_recipient_email ON public.email_tracking_events(recipient_email);
CREATE INDEX idx_email_tracking_events_event_type ON public.email_tracking_events(event_type);
CREATE INDEX idx_email_tracking_events_created_at ON public.email_tracking_events(created_at DESC);

-- Enable RLS for tracking events
ALTER TABLE public.email_tracking_events ENABLE ROW LEVEL SECURITY;

-- RLS Policies for tracking events
CREATE POLICY "Admins can view all tracking events"
  ON public.email_tracking_events
  FOR SELECT
  USING (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "System can insert tracking events"
  ON public.email_tracking_events
  FOR INSERT
  WITH CHECK (true); -- Webhooks need to insert without auth