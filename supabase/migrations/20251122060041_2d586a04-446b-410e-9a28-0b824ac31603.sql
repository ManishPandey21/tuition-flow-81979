-- Add answer_image_url column to questions table
ALTER TABLE public.questions
ADD COLUMN answer_image_url TEXT;