DROP POLICY IF EXISTS "People open study files they can see" ON storage.objects;
CREATE POLICY "People open study files they can see" ON storage.objects FOR SELECT TO authenticated USING (
 bucket_id = 'study-files' AND (
  owner_id = (select auth.uid()::text) OR (
   (select auth.uid()) IS NOT NULL AND (
    public.has_role((select auth.uid()), 'admin') OR
    EXISTS (SELECT 1 FROM public.library_items i WHERE i.file_path = objects.name AND public.can_read_library_item(i.class_id, i.board, i.grade)) OR
    EXISTS (SELECT 1 FROM public.doubts d WHERE d.file_path = objects.name AND public.can_read_doubt(d.id)) OR
    EXISTS (SELECT 1 FROM public.doubt_replies r WHERE r.file_path = objects.name AND public.can_read_doubt(r.doubt_id))
   )
  )
 )
);