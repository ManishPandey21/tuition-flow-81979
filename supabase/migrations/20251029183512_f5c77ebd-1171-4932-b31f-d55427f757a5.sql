-- Drop the old foreign keys that point to auth.users
ALTER TABLE public.announcements
DROP CONSTRAINT IF EXISTS announcements_created_by_fkey;

ALTER TABLE public.announcement_reads
DROP CONSTRAINT IF EXISTS announcement_reads_user_id_fkey;

-- Add new foreign keys pointing to profiles instead
ALTER TABLE public.announcements
ADD CONSTRAINT announcements_created_by_fkey
FOREIGN KEY (created_by)
REFERENCES public.profiles(id)
ON DELETE CASCADE;

ALTER TABLE public.announcement_reads
ADD CONSTRAINT announcement_reads_user_id_fkey
FOREIGN KEY (user_id)
REFERENCES public.profiles(id)
ON DELETE CASCADE;