-- Create enum for question types
CREATE TYPE question_type AS ENUM ('mcq', 'descriptive', 'true_false');

-- Create enum for test status
CREATE TYPE test_status AS ENUM ('draft', 'scheduled', 'active', 'completed', 'archived');

-- Create tests table
CREATE TABLE tests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  description TEXT,
  subject TEXT NOT NULL,
  topic TEXT,
  duration_minutes INTEGER NOT NULL,
  total_marks INTEGER NOT NULL,
  passing_marks INTEGER NOT NULL,
  instructions TEXT,
  status test_status DEFAULT 'draft',
  scheduled_at TIMESTAMP WITH TIME ZONE,
  starts_at TIMESTAMP WITH TIME ZONE,
  ends_at TIMESTAMP WITH TIME ZONE,
  created_by UUID REFERENCES auth.users(id),
  class_id UUID REFERENCES classes(id),
  is_template BOOLEAN DEFAULT false,
  template_name TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT now()
);

-- Create questions table (question bank)
CREATE TABLE questions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  question_text TEXT NOT NULL,
  question_type question_type NOT NULL,
  subject TEXT NOT NULL,
  topic TEXT,
  marks INTEGER NOT NULL DEFAULT 1,
  options JSONB, -- For MCQ options: [{text: string, is_correct: boolean}]
  correct_answer TEXT, -- For true/false or descriptive answer key
  explanation TEXT,
  difficulty_level TEXT, -- easy, medium, hard
  created_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT now()
);

-- Create test_questions junction table
CREATE TABLE test_questions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  test_id UUID REFERENCES tests(id) ON DELETE CASCADE NOT NULL,
  question_id UUID REFERENCES questions(id) ON DELETE CASCADE NOT NULL,
  question_order INTEGER NOT NULL,
  marks INTEGER NOT NULL, -- Can override question marks
  created_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
  UNIQUE(test_id, question_id),
  UNIQUE(test_id, question_order)
);

-- Enable RLS
ALTER TABLE tests ENABLE ROW LEVEL SECURITY;
ALTER TABLE questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE test_questions ENABLE ROW LEVEL SECURITY;

-- RLS Policies for tests
CREATE POLICY "Admins can manage all tests"
  ON tests FOR ALL
  USING (has_role(auth.uid(), 'admin'));

CREATE POLICY "Teachers can manage their tests"
  ON tests FOR ALL
  USING (created_by = auth.uid() AND has_role(auth.uid(), 'teacher'));

CREATE POLICY "Students can view active tests for their class"
  ON tests FOR SELECT
  USING (
    status IN ('active', 'scheduled') 
    AND EXISTS (
      SELECT 1 FROM student_classes sc
      JOIN students s ON s.id = sc.student_id
      WHERE sc.class_id = tests.class_id
      AND s.user_id = auth.uid()
    )
  );

-- RLS Policies for questions
CREATE POLICY "Admins can manage all questions"
  ON questions FOR ALL
  USING (has_role(auth.uid(), 'admin'));

CREATE POLICY "Teachers can manage their questions"
  ON questions FOR ALL
  USING (created_by = auth.uid() AND has_role(auth.uid(), 'teacher'));

CREATE POLICY "Teachers can view all questions"
  ON questions FOR SELECT
  USING (has_role(auth.uid(), 'teacher'));

-- RLS Policies for test_questions
CREATE POLICY "Admins can manage test questions"
  ON test_questions FOR ALL
  USING (has_role(auth.uid(), 'admin'));

CREATE POLICY "Teachers can manage their test questions"
  ON test_questions FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM tests
      WHERE tests.id = test_questions.test_id
      AND tests.created_by = auth.uid()
    )
  );

CREATE POLICY "Students can view test questions for active tests"
  ON test_questions FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM tests t
      JOIN student_classes sc ON sc.class_id = t.class_id
      JOIN students s ON s.id = sc.student_id
      WHERE t.id = test_questions.test_id
      AND t.status = 'active'
      AND s.user_id = auth.uid()
    )
  );

-- Create indexes for performance
CREATE INDEX idx_tests_created_by ON tests(created_by);
CREATE INDEX idx_tests_class_id ON tests(class_id);
CREATE INDEX idx_tests_status ON tests(status);
CREATE INDEX idx_tests_subject ON tests(subject);
CREATE INDEX idx_questions_subject ON questions(subject);
CREATE INDEX idx_questions_topic ON questions(topic);
CREATE INDEX idx_questions_created_by ON questions(created_by);
CREATE INDEX idx_test_questions_test_id ON test_questions(test_id);
CREATE INDEX idx_test_questions_question_id ON test_questions(question_id);

-- Trigger for updated_at
CREATE TRIGGER update_tests_updated_at
  BEFORE UPDATE ON tests
  FOR EACH ROW
  EXECUTE FUNCTION handle_updated_at();

CREATE TRIGGER update_questions_updated_at
  BEFORE UPDATE ON questions
  FOR EACH ROW
  EXECUTE FUNCTION handle_updated_at();