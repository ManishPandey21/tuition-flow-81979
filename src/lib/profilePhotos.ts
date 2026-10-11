import { supabase } from "@/integrations/supabase/client";

/** Accept legacy storage URLs and current paths; downloads always use RLS-checked signed URLs. */
export async function getProfilePhotoUrl(reference?: string | null): Promise<string | null> {
  if (!reference) return null;
  let path = reference;
  if (/^https?:\/\//i.test(reference)) {
    const url = new URL(reference);
    const prefix = "/profile-photos/";
    const index = url.pathname.indexOf(prefix);
    if (index < 0) return null;
    path = decodeURIComponent(url.pathname.slice(index + prefix.length));
  }
  const { data, error } = await supabase.storage.from("profile-photos").createSignedUrl(path, 300);
  return error ? null : data.signedUrl;
}