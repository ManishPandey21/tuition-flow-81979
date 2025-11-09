-- Add board and grade columns to questions table
ALTER TABLE public.questions 
ADD COLUMN IF NOT EXISTS board text,
ADD COLUMN IF NOT EXISTS grade text;

-- Add board and grade columns to tests table
ALTER TABLE public.tests 
ADD COLUMN IF NOT EXISTS board text,
ADD COLUMN IF NOT EXISTS grade text;

-- Create index for better query performance
CREATE INDEX IF NOT EXISTS idx_questions_board_grade ON public.questions(board, grade);
CREATE INDEX IF NOT EXISTS idx_tests_board_grade ON public.tests(board, grade);