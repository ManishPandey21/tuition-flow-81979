-- Add board column to students table
ALTER TABLE public.students 
ADD COLUMN board TEXT CHECK (board IN ('CBSE', 'ICSE', 'IGCSE', 'IB'));