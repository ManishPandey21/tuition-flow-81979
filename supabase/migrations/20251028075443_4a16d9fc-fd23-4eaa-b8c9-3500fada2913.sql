-- Create report configurations table
CREATE TABLE IF NOT EXISTS public.report_configurations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  description TEXT,
  report_type TEXT NOT NULL CHECK (report_type IN ('financial', 'academic', 'administrative', 'custom')),
  category TEXT NOT NULL,
  filters JSONB DEFAULT '{}'::jsonb,
  columns JSONB DEFAULT '[]'::jsonb,
  chart_config JSONB DEFAULT '{}'::jsonb,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  is_public BOOLEAN DEFAULT false,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT now()
);

-- Create scheduled reports table
CREATE TABLE IF NOT EXISTS public.scheduled_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  report_config_id UUID REFERENCES public.report_configurations(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  schedule_type TEXT NOT NULL CHECK (schedule_type IN ('daily', 'weekly', 'monthly', 'custom')),
  cron_expression TEXT,
  recipients JSONB DEFAULT '[]'::jsonb,
  format TEXT NOT NULL CHECK (format IN ('pdf', 'excel', 'csv')) DEFAULT 'pdf',
  is_active BOOLEAN DEFAULT true,
  last_run_at TIMESTAMP WITH TIME ZONE,
  next_run_at TIMESTAMP WITH TIME ZONE,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT now()
);

-- Create report runs table (history)
CREATE TABLE IF NOT EXISTS public.report_runs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  report_config_id UUID REFERENCES public.report_configurations(id) ON DELETE CASCADE,
  scheduled_report_id UUID REFERENCES public.scheduled_reports(id) ON DELETE SET NULL,
  status TEXT NOT NULL CHECK (status IN ('pending', 'running', 'completed', 'failed')) DEFAULT 'pending',
  result_data JSONB,
  file_path TEXT,
  error_message TEXT,
  run_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  started_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
  completed_at TIMESTAMP WITH TIME ZONE
);

-- Enable RLS
ALTER TABLE public.report_configurations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.scheduled_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.report_runs ENABLE ROW LEVEL SECURITY;

-- RLS Policies for report_configurations
CREATE POLICY "Admins can manage all report configurations"
  ON public.report_configurations
  FOR ALL
  USING (has_role(auth.uid(), 'admin'));

CREATE POLICY "Users can view public report configurations"
  ON public.report_configurations
  FOR SELECT
  USING (is_public = true OR created_by = auth.uid());

CREATE POLICY "Teachers can create and manage their own reports"
  ON public.report_configurations
  FOR ALL
  USING (has_role(auth.uid(), 'teacher') AND created_by = auth.uid());

-- RLS Policies for scheduled_reports
CREATE POLICY "Admins can manage all scheduled reports"
  ON public.scheduled_reports
  FOR ALL
  USING (has_role(auth.uid(), 'admin'));

CREATE POLICY "Users can view their scheduled reports"
  ON public.scheduled_reports
  FOR SELECT
  USING (created_by = auth.uid());

CREATE POLICY "Teachers can manage their scheduled reports"
  ON public.scheduled_reports
  FOR ALL
  USING (has_role(auth.uid(), 'teacher') AND created_by = auth.uid());

-- RLS Policies for report_runs
CREATE POLICY "Admins can view all report runs"
  ON public.report_runs
  FOR SELECT
  USING (has_role(auth.uid(), 'admin'));

CREATE POLICY "Users can view their own report runs"
  ON public.report_runs
  FOR SELECT
  USING (run_by = auth.uid());

-- Create indexes for performance
CREATE INDEX idx_report_configurations_type ON public.report_configurations(report_type);
CREATE INDEX idx_report_configurations_created_by ON public.report_configurations(created_by);
CREATE INDEX idx_scheduled_reports_next_run ON public.scheduled_reports(next_run_at) WHERE is_active = true;
CREATE INDEX idx_report_runs_status ON public.report_runs(status);
CREATE INDEX idx_report_runs_config ON public.report_runs(report_config_id);

-- Create trigger for updated_at
CREATE TRIGGER update_report_configurations_updated_at
  BEFORE UPDATE ON public.report_configurations
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_updated_at();

CREATE TRIGGER update_scheduled_reports_updated_at
  BEFORE UPDATE ON public.scheduled_reports
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_updated_at();