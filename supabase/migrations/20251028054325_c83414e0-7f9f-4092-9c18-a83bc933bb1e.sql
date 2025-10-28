-- Create enum for submission status
CREATE TYPE submission_status AS ENUM ('in_progress', 'submitted', 'graded');

-- Create test_submissions table to track student test attempts
CREATE TABLE public.test_submissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  test_id UUID NOT NULL REFERENCES public.tests(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  started_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
  submitted_at TIMESTAMP WITH TIME ZONE,
  status submission_status NOT NULL DEFAULT 'in_progress',
  total_marks INTEGER,
  obtained_marks NUMERIC,
  percentage NUMERIC,
  grade TEXT,
  remarks TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
  UNIQUE(test_id, student_id)
);

-- Create student_answers table to store individual answers
CREATE TABLE public.student_answers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  submission_id UUID NOT NULL REFERENCES public.test_submissions(id) ON DELETE CASCADE,
  question_id UUID NOT NULL REFERENCES public.questions(id) ON DELETE CASCADE,
  answer_text TEXT,
  selected_option TEXT,
  is_correct BOOLEAN,
  marks_obtained NUMERIC DEFAULT 0,
  marks_assigned NUMERIC,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
  UNIQUE(submission_id, question_id)
);

-- Create offline_test_scores table for manual score entry
CREATE TABLE public.offline_test_scores (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  test_id UUID NOT NULL REFERENCES public.tests(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  obtained_marks NUMERIC NOT NULL,
  total_marks INTEGER NOT NULL,
  percentage NUMERIC NOT NULL,
  grade TEXT,
  remarks TEXT,
  entered_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
  UNIQUE(test_id, student_id)
);

-- Enable RLS on all tables
ALTER TABLE public.test_submissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.student_answers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.offline_test_scores ENABLE ROW LEVEL SECURITY;

-- RLS Policies for test_submissions
CREATE POLICY "Students can view their own submissions"
  ON public.test_submissions FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.students
      WHERE students.id = test_submissions.student_id
      AND students.user_id = auth.uid()
    )
  );

CREATE POLICY "Students can create their own submissions"
  ON public.test_submissions FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.students
      WHERE students.id = test_submissions.student_id
      AND students.user_id = auth.uid()
    )
  );

CREATE POLICY "Students can update their in-progress submissions"
  ON public.test_submissions FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.students
      WHERE students.id = test_submissions.student_id
      AND students.user_id = auth.uid()
    )
  );

CREATE POLICY "Teachers can view all submissions"
  ON public.test_submissions FOR SELECT
  TO authenticated
  USING (has_role(auth.uid(), 'teacher'));

CREATE POLICY "Teachers can update submissions for grading"
  ON public.test_submissions FOR UPDATE
  TO authenticated
  USING (has_role(auth.uid(), 'teacher'));

CREATE POLICY "Admins can manage all submissions"
  ON public.test_submissions FOR ALL
  TO authenticated
  USING (has_role(auth.uid(), 'admin'));

-- RLS Policies for student_answers
CREATE POLICY "Students can view their own answers"
  ON public.student_answers FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.test_submissions ts
      JOIN public.students s ON s.id = ts.student_id
      WHERE ts.id = student_answers.submission_id
      AND s.user_id = auth.uid()
    )
  );

CREATE POLICY "Students can create their own answers"
  ON public.student_answers FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.test_submissions ts
      JOIN public.students s ON s.id = ts.student_id
      WHERE ts.id = student_answers.submission_id
      AND s.user_id = auth.uid()
      AND ts.status = 'in_progress'
    )
  );

CREATE POLICY "Students can update their answers while in progress"
  ON public.student_answers FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.test_submissions ts
      JOIN public.students s ON s.id = ts.student_id
      WHERE ts.id = student_answers.submission_id
      AND s.user_id = auth.uid()
      AND ts.status = 'in_progress'
    )
  );

CREATE POLICY "Teachers can view all answers"
  ON public.student_answers FOR SELECT
  TO authenticated
  USING (has_role(auth.uid(), 'teacher'));

CREATE POLICY "Teachers can update answers for grading"
  ON public.student_answers FOR UPDATE
  TO authenticated
  USING (has_role(auth.uid(), 'teacher'));

CREATE POLICY "Admins can manage all answers"
  ON public.student_answers FOR ALL
  TO authenticated
  USING (has_role(auth.uid(), 'admin'));

-- RLS Policies for offline_test_scores
CREATE POLICY "Students can view their own offline scores"
  ON public.offline_test_scores FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.students
      WHERE students.id = offline_test_scores.student_id
      AND students.user_id = auth.uid()
    )
  );

CREATE POLICY "Teachers can manage offline scores"
  ON public.offline_test_scores FOR ALL
  TO authenticated
  USING (has_role(auth.uid(), 'teacher'));

CREATE POLICY "Admins can manage all offline scores"
  ON public.offline_test_scores FOR ALL
  TO authenticated
  USING (has_role(auth.uid(), 'admin'));

-- Create indexes for performance
CREATE INDEX idx_test_submissions_test_id ON public.test_submissions(test_id);
CREATE INDEX idx_test_submissions_student_id ON public.test_submissions(student_id);
CREATE INDEX idx_test_submissions_status ON public.test_submissions(status);
CREATE INDEX idx_student_answers_submission_id ON public.student_answers(submission_id);
CREATE INDEX idx_student_answers_question_id ON public.student_answers(question_id);
CREATE INDEX idx_offline_test_scores_test_id ON public.offline_test_scores(test_id);
CREATE INDEX idx_offline_test_scores_student_id ON public.offline_test_scores(student_id);

-- Add triggers for updated_at
CREATE TRIGGER set_test_submissions_updated_at
  BEFORE UPDATE ON public.test_submissions
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_updated_at();

CREATE TRIGGER set_student_answers_updated_at
  BEFORE UPDATE ON public.student_answers
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_updated_at();

CREATE TRIGGER set_offline_test_scores_updated_at
  BEFORE UPDATE ON public.offline_test_scores
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_updated_at();