-- Add promo_video_url column to settings table
ALTER TABLE public.settings 
ADD COLUMN IF NOT EXISTS promo_video_url TEXT;