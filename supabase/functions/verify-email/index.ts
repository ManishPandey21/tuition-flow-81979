import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.76.1";

// A verification link stops working this long after the last email was sent.
const LINK_LIFETIME = 7 * 24 * 60 * 60 * 1000;

// The platform shows HTML from a function as plain text, so the result is a page on the site.
const resultPage = "https://locuslearningcentre.com/verify-email";
const show = (status: "verified" | "waiting" | "expired" | "invalid" | "error", type?: string) => {
  const query = new URLSearchParams({ status, ...(type ? { type } : {}) });
  return new Response(null, { status: 303, headers: { Location: `${resultPage}?${query}`, "Cache-Control": "no-store" } });
};

export const handler = async (req: Request): Promise<Response> => {
  if (req.method !== "GET") return new Response(null, { status: 405, headers: { Allow: "GET" } });
  try {
    const params = new URL(req.url).searchParams;
    const token = params.get("token");
    const type = params.get("type");
    const id = params.get("id");
    const uuid = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
    if (!token || !id || !uuid.test(id) || (type !== "student" && type !== "parent")) return show("invalid");

    const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const { data: registration, error: findError } = await supabase
      .from("student_registrations")
      .select("student_verification_token, parent_verification_token, student_email_verified, parent_email_verified, verification_sent_at")
      .eq("id", id)
      .maybeSingle();
    if (findError) throw findError;
    if (!registration || registration[`${type}_verification_token`] !== token) return show("invalid");

    if (!registration[`${type}_email_verified`]) {
      const sentAt = Date.parse(registration.verification_sent_at ?? "");
      if (!(Date.now() - sentAt <= LINK_LIFETIME)) return show("expired");
      const { error: updateError } = await supabase
        .from("student_registrations")
        .update({ [`${type}_email_verified`]: true })
        .eq("id", id);
      if (updateError) throw updateError;
    }
    const otherVerified = type === "student" ? registration.parent_email_verified : registration.student_email_verified;
    return show(otherVerified ? "verified" : "waiting", type);
  } catch (error) {
    console.error("Error in verify-email:", error);
    return show("error");
  }
};

if (import.meta.main) serve(handler);
