-- Create school_events table
CREATE TABLE public.school_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  description TEXT,
  event_date DATE NOT NULL,
  event_type TEXT NOT NULL,
  audience TEXT DEFAULT 'all',
  class_id UUID REFERENCES public.classes(id),
  grade TEXT,
  created_by UUID REFERENCES public.profiles(id),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Enable RLS
ALTER TABLE public.school_events ENABLE ROW LEVEL SECURITY;

-- RLS Policies for school_events
CREATE POLICY "Anyone can view events"
ON public.school_events FOR SELECT
USING (true);

CREATE POLICY "Admins and teachers can manage events"
ON public.school_events FOR ALL
USING (
  has_role(auth.uid(), 'admin'::app_role) OR 
  has_role(auth.uid(), 'teacher'::app_role)
);

-- Create report_cards table
CREATE TABLE public.report_cards (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  term TEXT NOT NULL,
  academic_year TEXT NOT NULL,
  file_path TEXT,
  overall_percentage NUMERIC,
  overall_grade TEXT,
  class_rank INTEGER,
  teacher_remarks TEXT,
  principal_remarks TEXT,
  generated_date DATE DEFAULT CURRENT_DATE,
  generated_by UUID REFERENCES public.profiles(id),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Enable RLS
ALTER TABLE public.report_cards ENABLE ROW LEVEL SECURITY;

-- RLS Policies for report_cards
CREATE POLICY "Students and parents can view own report cards"
ON public.report_cards FOR SELECT
USING (
  EXISTS (
    SELECT 1 FROM students 
    WHERE students.id = report_cards.student_id 
    AND students.user_id = auth.uid()
  )
  OR
  EXISTS (
    SELECT 1 FROM parents
    WHERE parents.student_id = report_cards.student_id
    AND parents.user_id = auth.uid()
  )
);

CREATE POLICY "Admins and teachers can manage report cards"
ON public.report_cards FOR ALL
USING (
  has_role(auth.uid(), 'admin'::app_role) OR 
  has_role(auth.uid(), 'teacher'::app_role)
);

-- Create event_reminders table
CREATE TABLE public.event_reminders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  event_id UUID NOT NULL REFERENCES public.school_events(id) ON DELETE CASCADE,
  remind_before_days INTEGER DEFAULT 1,
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(user_id, event_id)
);

-- Enable RLS
ALTER TABLE public.event_reminders ENABLE ROW LEVEL SECURITY;

-- RLS Policies for event_reminders
CREATE POLICY "Users can manage their own reminders"
ON public.event_reminders FOR ALL
USING (user_id = auth.uid());

-- Create storage bucket for report cards
INSERT INTO storage.buckets (id, name, public)
VALUES ('report-cards', 'report-cards', false)
ON CONFLICT (id) DO NOTHING;

-- Storage policies for report cards
CREATE POLICY "Authenticated users can view report cards"
ON storage.objects FOR SELECT
USING (
  bucket_id = 'report-cards' AND
  auth.role() = 'authenticated'
);

CREATE POLICY "Admins and teachers can upload report cards"
ON storage.objects FOR INSERT
WITH CHECK (
  bucket_id = 'report-cards' AND
  (
    EXISTS (
      SELECT 1 FROM public.user_roles
      WHERE user_id = auth.uid()
      AND role IN ('admin'::app_role, 'teacher'::app_role)
    )
  )
);

-- Add trigger for updated_at on school_events
CREATE TRIGGER update_school_events_updated_at
BEFORE UPDATE ON public.school_events
FOR EACH ROW
EXECUTE FUNCTION public.handle_updated_at();

-- Add trigger for updated_at on report_cards
CREATE TRIGGER update_report_cards_updated_at
BEFORE UPDATE ON public.report_cards
FOR EACH ROW
EXECUTE FUNCTION public.handle_updated_at();