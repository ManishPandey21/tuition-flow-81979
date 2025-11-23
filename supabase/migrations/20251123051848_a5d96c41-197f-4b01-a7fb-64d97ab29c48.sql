-- Create curriculum_subjects table
CREATE TABLE public.curriculum_subjects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  board TEXT NOT NULL CHECK (board IN ('CBSE', 'ICSE', 'IGCSE', 'IB', 'State Board')),
  grade TEXT NOT NULL,
  subject_name TEXT NOT NULL,
  subject_code TEXT,
  description TEXT,
  is_active BOOLEAN DEFAULT true,
  display_order INTEGER DEFAULT 0,
  created_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
  CONSTRAINT unique_subject_per_board_grade UNIQUE (board, grade, subject_name)
);

-- Create curriculum_topics table
CREATE TABLE public.curriculum_topics (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  subject_id UUID REFERENCES public.curriculum_subjects(id) ON DELETE CASCADE NOT NULL,
  topic_name TEXT NOT NULL,
  chapter_number TEXT,
  description TEXT,
  learning_outcomes TEXT[],
  is_active BOOLEAN DEFAULT true,
  display_order INTEGER DEFAULT 0,
  created_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT now()
);

-- Create indexes for performance
CREATE INDEX idx_curriculum_subjects_board_grade ON public.curriculum_subjects(board, grade, is_active);
CREATE INDEX idx_curriculum_topics_subject_id ON public.curriculum_topics(subject_id, is_active);

-- Enable RLS
ALTER TABLE public.curriculum_subjects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.curriculum_topics ENABLE ROW LEVEL SECURITY;

-- RLS Policies for curriculum_subjects
CREATE POLICY "Admins can manage all subjects"
ON public.curriculum_subjects
FOR ALL
USING (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Teachers can view subjects"
ON public.curriculum_subjects
FOR SELECT
USING (has_role(auth.uid(), 'teacher'::app_role) OR has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Students can view subjects"
ON public.curriculum_subjects
FOR SELECT
USING (has_role(auth.uid(), 'student'::app_role));

CREATE POLICY "Parents can view subjects"
ON public.curriculum_subjects
FOR SELECT
USING (has_role(auth.uid(), 'parent'::app_role));

-- RLS Policies for curriculum_topics
CREATE POLICY "Admins can manage all topics"
ON public.curriculum_topics
FOR ALL
USING (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Teachers can view topics"
ON public.curriculum_topics
FOR SELECT
USING (has_role(auth.uid(), 'teacher'::app_role) OR has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Students can view topics"
ON public.curriculum_topics
FOR SELECT
USING (has_role(auth.uid(), 'student'::app_role));

CREATE POLICY "Parents can view topics"
ON public.curriculum_topics
FOR SELECT
USING (has_role(auth.uid(), 'parent'::app_role));

-- Create trigger for updated_at
CREATE TRIGGER update_curriculum_subjects_updated_at
BEFORE UPDATE ON public.curriculum_subjects
FOR EACH ROW
EXECUTE FUNCTION public.handle_updated_at();

CREATE TRIGGER update_curriculum_topics_updated_at
BEFORE UPDATE ON public.curriculum_topics
FOR EACH ROW
EXECUTE FUNCTION public.handle_updated_at();