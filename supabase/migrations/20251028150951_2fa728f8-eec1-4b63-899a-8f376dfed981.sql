-- Add class timing and weekdays columns to classes table
ALTER TABLE public.classes 
ADD COLUMN IF NOT EXISTS class_timings text,
ADD COLUMN IF NOT EXISTS weekdays text[];