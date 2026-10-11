import { createClient } from "https://esm.sh/@supabase/supabase-js@2.76.1";

const headers = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers });
  if (req.method !== "POST") return new Response(JSON.stringify({ error: "Method not allowed" }), { status: 405, headers });
  try {
    const { contentType, size } = await req.json();
    const formats: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
    if (!formats[contentType] || !Number.isInteger(size) || size <= 0 || size > 5 * 1024 * 1024) {
      return new Response(JSON.stringify({ error: "Choose a JPG, PNG or WebP photo under 5MB" }), { status: 400, headers });
    }
    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    // Neither the registration ID nor the object path is supplied by the caller.
    // The upload token authorizes this one new object, without overwrite permission.
    const registrationId = crypto.randomUUID();
    const path = `student-self/${registrationId}/${crypto.randomUUID()}.${formats[contentType]}`;
    const { data, error } = await admin.storage.from("profile-photos").createSignedUploadUrl(path, { upsert: false });
    if (error || !data) throw error;
    return new Response(JSON.stringify({ registrationId, path, token: data.token }), { headers });
  } catch {
    return new Response(JSON.stringify({ error: "Unable to prepare photo upload" }), { status: 400, headers });
  }
});