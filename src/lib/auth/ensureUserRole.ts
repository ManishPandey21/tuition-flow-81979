import { supabase } from "@/integrations/supabase/client";
import { User } from "@supabase/supabase-js";

export type AppRole = "student" | "teacher" | "parent" | "admin";

/**
 * Guarantees that the authenticated user has a matching entry in the
 * `user_roles` table so RLS policies that rely on `has_role` do not block
 * queries. This is critical for legacy accounts that were created before the
 * role management tables existed.
 */
export const ensureUserRole = async (
  user: User | null,
  fallbackRole?: AppRole
) => {
  if (!user) return;

  const metadataRole = user.user_metadata?.role as AppRole | undefined;
  const roleToEnsure = metadataRole ?? fallbackRole;

  if (!roleToEnsure) {
    return;
  }

  try {
    const { data, error } = await supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", user.id)
      .eq("role", roleToEnsure)
      .maybeSingle();

    if (error && error.code !== "PGRST116") {
      console.error("Failed to verify user role", error);
      return;
    }

    if (!data) {
      const { error: insertError } = await supabase
        .from("user_roles")
        .upsert({ user_id: user.id, role: roleToEnsure }, { onConflict: "user_id,role" });

      if (insertError) {
        console.error("Failed to upsert user role", insertError);
      }
    }
  } catch (err) {
    console.error("Unexpected error ensuring user role", err);
  }
};
