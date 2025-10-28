-- Create enum for assignment status
CREATE TYPE assignment_status AS ENUM ('draft', 'published', 'archived');

-- Create enum for difficulty level
CREATE TYPE difficulty_level AS ENUM ('easy', 'medium', 'hard');

-- Create assignments table
CREATE TABLE public.assignments (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT,
  instructions TEXT,
  subject TEXT NOT NULL,
  topic TEXT,
  class_id UUID REFERENCES public.classes(id) ON DELETE CASCADE,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  status assignment_status NOT NULL DEFAULT 'draft',
  difficulty_level difficulty_level,
  due_date TIMESTAMP WITH TIME ZONE NOT NULL,
  assigned_date TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
  is_recurring BOOLEAN DEFAULT FALSE,
  recurrence_pattern JSONB, -- stores recurrence rules like {frequency: 'weekly', days: [1,3,5]}
  total_marks INTEGER,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

-- Create assignment_attachments table for file uploads
CREATE TABLE public.assignment_attachments (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  assignment_id UUID NOT NULL REFERENCES public.assignments(id) ON DELETE CASCADE,
  file_name TEXT NOT NULL,
  file_path TEXT NOT NULL,
  file_size INTEGER,
  file_type TEXT,
  uploaded_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

-- Create assignment_submissions table for student submissions
CREATE TABLE public.assignment_submissions (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  assignment_id UUID NOT NULL REFERENCES public.assignments(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  submission_text TEXT,
  submission_date TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
  status TEXT DEFAULT 'submitted',
  marks_obtained NUMERIC,
  feedback TEXT,
  graded_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  graded_at TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
  UNIQUE(assignment_id, student_id)
);

-- Create submission_attachments table for student uploads
CREATE TABLE public.submission_attachments (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  submission_id UUID NOT NULL REFERENCES public.assignment_submissions(id) ON DELETE CASCADE,
  file_name TEXT NOT NULL,
  file_path TEXT NOT NULL,
  file_size INTEGER,
  file_type TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

-- Create storage bucket for assignment files
INSERT INTO storage.buckets (id, name, public) 
VALUES ('assignment-files', 'assignment-files', false);

-- RLS Policies for assignments
ALTER TABLE public.assignments ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Teachers can manage their assignments"
  ON public.assignments
  FOR ALL
  USING (created_by = auth.uid() AND has_role(auth.uid(), 'teacher'));

CREATE POLICY "Admins can manage all assignments"
  ON public.assignments
  FOR ALL
  USING (has_role(auth.uid(), 'admin'));

CREATE POLICY "Students can view published assignments for their class"
  ON public.assignments
  FOR SELECT
  USING (
    status = 'published' AND
    EXISTS (
      SELECT 1 FROM student_classes sc
      JOIN students s ON s.id = sc.student_id
      WHERE sc.class_id = assignments.class_id
      AND s.user_id = auth.uid()
    )
  );

-- RLS Policies for assignment_attachments
ALTER TABLE public.assignment_attachments ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Teachers can manage attachments for their assignments"
  ON public.assignment_attachments
  FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM assignments
      WHERE assignments.id = assignment_attachments.assignment_id
      AND assignments.created_by = auth.uid()
    )
  );

CREATE POLICY "Admins can manage all attachments"
  ON public.assignment_attachments
  FOR ALL
  USING (has_role(auth.uid(), 'admin'));

CREATE POLICY "Students can view attachments for their assignments"
  ON public.assignment_attachments
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM assignments a
      JOIN student_classes sc ON sc.class_id = a.class_id
      JOIN students s ON s.id = sc.student_id
      WHERE a.id = assignment_attachments.assignment_id
      AND a.status = 'published'
      AND s.user_id = auth.uid()
    )
  );

-- RLS Policies for assignment_submissions
ALTER TABLE public.assignment_submissions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Students can create their own submissions"
  ON public.assignment_submissions
  FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM students
      WHERE students.id = assignment_submissions.student_id
      AND students.user_id = auth.uid()
    )
  );

CREATE POLICY "Students can update their own submissions"
  ON public.assignment_submissions
  FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM students
      WHERE students.id = assignment_submissions.student_id
      AND students.user_id = auth.uid()
    )
  );

CREATE POLICY "Students can view their own submissions"
  ON public.assignment_submissions
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM students
      WHERE students.id = assignment_submissions.student_id
      AND students.user_id = auth.uid()
    )
  );

CREATE POLICY "Teachers can view submissions for their assignments"
  ON public.assignment_submissions
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM assignments
      WHERE assignments.id = assignment_submissions.assignment_id
      AND assignments.created_by = auth.uid()
    )
  );

CREATE POLICY "Teachers can update submissions for grading"
  ON public.assignment_submissions
  FOR UPDATE
  USING (has_role(auth.uid(), 'teacher'));

CREATE POLICY "Admins can manage all submissions"
  ON public.assignment_submissions
  FOR ALL
  USING (has_role(auth.uid(), 'admin'));

-- RLS Policies for submission_attachments
ALTER TABLE public.submission_attachments ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Students can manage attachments for their submissions"
  ON public.submission_attachments
  FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM assignment_submissions asub
      JOIN students s ON s.id = asub.student_id
      WHERE asub.id = submission_attachments.submission_id
      AND s.user_id = auth.uid()
    )
  );

CREATE POLICY "Teachers can view submission attachments"
  ON public.submission_attachments
  FOR SELECT
  USING (has_role(auth.uid(), 'teacher'));

CREATE POLICY "Admins can manage all submission attachments"
  ON public.submission_attachments
  FOR ALL
  USING (has_role(auth.uid(), 'admin'));

-- Storage policies for assignment files
CREATE POLICY "Teachers can upload assignment files"
  ON storage.objects
  FOR INSERT
  WITH CHECK (
    bucket_id = 'assignment-files' AND
    has_role(auth.uid(), 'teacher')
  );

CREATE POLICY "Teachers can update their assignment files"
  ON storage.objects
  FOR UPDATE
  USING (
    bucket_id = 'assignment-files' AND
    has_role(auth.uid(), 'teacher')
  );

CREATE POLICY "Teachers can delete their assignment files"
  ON storage.objects
  FOR DELETE
  USING (
    bucket_id = 'assignment-files' AND
    has_role(auth.uid(), 'teacher')
  );

CREATE POLICY "Students can upload submission files"
  ON storage.objects
  FOR INSERT
  WITH CHECK (
    bucket_id = 'assignment-files' AND
    has_role(auth.uid(), 'student')
  );

CREATE POLICY "Users can view assignment files"
  ON storage.objects
  FOR SELECT
  USING (bucket_id = 'assignment-files');

-- Create indexes for better performance
CREATE INDEX idx_assignments_class_id ON public.assignments(class_id);
CREATE INDEX idx_assignments_created_by ON public.assignments(created_by);
CREATE INDEX idx_assignments_due_date ON public.assignments(due_date);
CREATE INDEX idx_assignments_status ON public.assignments(status);
CREATE INDEX idx_assignment_attachments_assignment_id ON public.assignment_attachments(assignment_id);
CREATE INDEX idx_assignment_submissions_assignment_id ON public.assignment_submissions(assignment_id);
CREATE INDEX idx_assignment_submissions_student_id ON public.assignment_submissions(student_id);
CREATE INDEX idx_submission_attachments_submission_id ON public.submission_attachments(submission_id);

-- Create triggers for updated_at
CREATE TRIGGER update_assignments_updated_at
  BEFORE UPDATE ON public.assignments
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_updated_at();

CREATE TRIGGER update_assignment_submissions_updated_at
  BEFORE UPDATE ON public.assignment_submissions
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_updated_at();