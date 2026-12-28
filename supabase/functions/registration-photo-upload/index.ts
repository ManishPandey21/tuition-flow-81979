import { createClient } from "https://esm.sh/@supabase/supabase-js@2.76.1";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { fileTypeFromBuffer } from "npm:file-type@21.3.4";
import { z } from "npm:zod@4.6.6";

const headers = {
  ...corsHeaders,
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
};

export const handler = async (req: Request): Promise<Response> => {
  if (req.method === "OPTIONS") return new Response(null, { headers });
  if (req.method !== "POST") return new Response(JSON.stringify({ error: "Method not allowed" }), { status: 405, headers });
  try {
    const contentType = req.headers.get('Content-Type')?.split(';')[0];
    if (!z.enum(['image/jpeg', 'image/png', 'image/webp']).safeParse(contentType).success) return new Response(JSON.stringify({ error: "Choose a JPG, PNG or WebP photo under 5MB" }), { status: 400, headers });
    const bytes = new Uint8Array(await req.arrayBuffer());
    const size = bytes.byteLength;
    const formats: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
    if (size <= 0 || size > 5 * 1024 * 1024) {
      return new Response(JSON.stringify({ error: "Choose a JPG, PNG or WebP photo under 5MB" }), { status: 400, headers });
    }
    const detected = await fileTypeFromBuffer(bytes);
    if (!detected || detected.mime !== contentType || !formats[detected.mime]) return new Response(JSON.stringify({ error: "Photo contents do not match its image type" }), { status: 400, headers });
    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const { data: allowed, error: limitError } = await admin.rpc("claim_registration_attempt", { p_kind: "photo", p_address: req.headers.get("cf-connecting-ip") });
    if (limitError) throw limitError;
    if (!allowed) return new Response(JSON.stringify({ error: "Too many photos have been uploaded. Try again in an hour, or register without a photo." }), { status: 429, headers });
    // Inspect actual bytes, then write one server-chosen object. No public upload token is issued.
    const registrationId = crypto.randomUUID();
    const path = `student-self/${registrationId}/${crypto.randomUUID()}.${formats[contentType]}`;
    const { error } = await admin.storage.from("profile-photos").upload(path, bytes, { contentType: detected.mime, upsert: false });
    if (error) throw error;
    return new Response(JSON.stringify({ registrationId, path }), { headers });
  } catch {
    return new Response(JSON.stringify({ error: "Unable to prepare photo upload" }), { status: 400, headers });
  }
};
if (import.meta.main) Deno.serve(handler);