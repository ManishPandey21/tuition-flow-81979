CREATE OR REPLACE FUNCTION public.get_branding_settings()
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT jsonb_build_object(
    'institute_name', institute_name, 'logo_url', logo_url,
    'logo_light_url', logo_light_url, 'logo_dark_url', logo_dark_url,
    'favicon_url', favicon_url, 'promo_video_url', promo_video_url,
    'watermark_text', watermark_text, 'institute_name_color', institute_name_color,
    'contact_info_color', contact_info_color, 'institute_name_font_size', institute_name_font_size,
    'contact_info_font_size', contact_info_font_size, 'use_logo_in_watermark', use_logo_in_watermark
  ) || CASE WHEN public.has_role(auth.uid(), 'admin') THEN
    jsonb_build_object('contact_person', contact_person, 'phone_number', phone_number)
    ELSE '{}'::jsonb END
  FROM public.settings ORDER BY created_at LIMIT 1;
$$;
REVOKE ALL ON FUNCTION public.get_branding_settings() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_branding_settings() TO anon, authenticated, service_role;
ALTER POLICY "Authenticated users can view settings" ON public.settings
TO authenticated USING (public.has_role(auth.uid(), 'admin'));

CREATE OR REPLACE FUNCTION public.can_view_school_event(p_audience text, p_class_id uuid, p_grade text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
 SELECT auth.uid() IS NOT NULL AND (
   public.has_role(auth.uid(), 'admin') OR public.has_role(auth.uid(), 'teacher') OR
   EXISTS (
     SELECT 1 FROM public.students s
     WHERE ((s.user_id = auth.uid() AND coalesce(p_audience, 'all') IN ('all', 'students', 'class'))
       OR (coalesce(p_audience, 'all') IN ('all', 'parents', 'class') AND EXISTS (
         SELECT 1 FROM public.parents p WHERE p.student_id = s.id AND p.user_id = auth.uid()
       )))
       AND (p_grade IS NULL OR p_grade = '' OR s.grade = p_grade)
       AND (p_class_id IS NULL OR EXISTS (
         SELECT 1 FROM public.student_classes sc WHERE sc.student_id = s.id AND sc.class_id = p_class_id
       ))
       AND (coalesce(p_audience, 'all') <> 'class' OR p_class_id IS NOT NULL)
   )
 );
$$;
REVOKE ALL ON FUNCTION public.can_view_school_event(text, uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.can_view_school_event(text, uuid, text) TO authenticated, service_role;
ALTER POLICY "Anyone can view events" ON public.school_events TO authenticated
USING (public.can_view_school_event(audience, class_id, grade));

CREATE OR REPLACE FUNCTION public.profile_photo_path(p_reference text)
RETURNS text LANGUAGE sql IMMUTABLE SET search_path = public
AS $$ SELECT CASE WHEN p_reference LIKE '%/storage/v1/object/%/profile-photos/%'
 THEN split_part(split_part(p_reference, '/profile-photos/', 2), '?', 1)
 ELSE p_reference END; $$;

CREATE OR REPLACE FUNCTION public.can_view_profile_photo(p_path text, p_owner text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
 SELECT auth.uid() IS NOT NULL AND (
   public.has_role(auth.uid(), 'admin') OR p_owner = auth.uid()::text OR
   split_part(p_path, '/', 1) = auth.uid()::text OR
   EXISTS (SELECT 1 FROM public.students s
     WHERE public.profile_photo_path(s.photo_url) = p_path AND (
       s.user_id = auth.uid() OR public.parent_has_access_to_student(auth.uid(), s.id) OR
       (public.has_role(auth.uid(), 'teacher') AND public.teacher_has_students_in_class(auth.uid(), s.id))
     )) OR
   EXISTS (SELECT 1 FROM public.teachers t
     WHERE t.user_id = auth.uid() AND public.profile_photo_path(t.photo_url) = p_path) OR
   EXISTS (SELECT 1 FROM public.profiles p
     WHERE p.id = auth.uid() AND public.profile_photo_path(p.avatar_url) = p_path)
 );
$$;
REVOKE ALL ON FUNCTION public.can_view_profile_photo(text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.can_view_profile_photo(text, text) TO authenticated, service_role;
ALTER POLICY "Authenticated users can view profile photos" ON storage.objects TO authenticated
USING (bucket_id = 'profile-photos' AND public.can_view_profile_photo(name, owner_id));
DROP POLICY IF EXISTS "Anyone can upload registration photos" ON storage.objects;

CREATE OR REPLACE FUNCTION public.validate_registration_photo_path()
RETURNS trigger LANGUAGE plpgsql SET search_path = public
AS $$
BEGIN
 IF NOT coalesce(public.has_role(auth.uid(), 'admin'), false)
    AND auth.role() IS DISTINCT FROM 'service_role'
    AND NEW.profile_photo_url IS NOT NULL
    AND NEW.profile_photo_url NOT LIKE ('student-self/' || NEW.id::text || '/%') THEN
   RAISE EXCEPTION 'Invalid registration photo location' USING ERRCODE = '42501';
 END IF;
 RETURN NEW;
END;
$$;
CREATE TRIGGER validate_registration_photo_path BEFORE INSERT ON public.student_registrations
FOR EACH ROW EXECUTE FUNCTION public.validate_registration_photo_path();