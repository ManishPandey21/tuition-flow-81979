import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { z } from "https://deno.land/x/zod@v3.22.4/mod.ts";

type AppRole = "student" | "teacher" | "parent" | "admin";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const payloadSchema = z.object({
  role: z.string().min(1).optional(),
});

const normalizeRole = (role?: string | null): AppRole | undefined => {
  if (!role) return undefined;
  const lowered = role.toLowerCase() as AppRole;
  return ["student", "teacher", "parent", "admin"].includes(lowered) ? lowered : undefined;
};

export const handler = async (req: Request): Promise<Response> => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";

    if (!supabaseUrl || !anonKey || !serviceKey) {
      throw new Error("Supabase environment variables are not configured");
    }

    const authClient = createClient(supabaseUrl, anonKey, {
      global: {
        headers: { Authorization: req.headers.get("Authorization") ?? "" },
      },
    });

    const {
      data: { user },
      error: authError,
    } = await authClient.auth.getUser();

    if (authError || !user) {
      throw new Error("Unauthorized");
    }

    const adminClient = createClient(supabaseUrl, serviceKey);
    const { data: roles, error: roleError } = await adminClient.from("user_roles")
      .select("role").eq("user_id", user.id);
    if (roleError) throw new Error("Unable to verify account access");
    const normalizedRole = roles?.[0]?.role;
    if (!normalizedRole) return new Response(JSON.stringify({ error: "Account approval required" }), {
      status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
    // Read-only compatibility endpoint: requested roles and metadata never grant access.
    return new Response(
      JSON.stringify({ success: true, role: normalizedRole }),
      {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
        status: 200,
      },
    );
  } catch (error) {
    const message = error instanceof z.ZodError
      ? `Validation error: ${error.errors.map((issue) => issue.message).join(", ")}`
      : error instanceof Error
        ? error.message
        : "Unknown error";

    console.error("ensure-user-role error", error);

    return new Response(
      JSON.stringify({ error: message }),
      {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
        status: message === "Unauthorized" ? 401 : 400,
      },
    );
  }
};

if (import.meta.main) serve(handler);
