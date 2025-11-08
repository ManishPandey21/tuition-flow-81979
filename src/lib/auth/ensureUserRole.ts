import { supabase } from "@/integrations/supabase/client";
import { User } from "@supabase/supabase-js";

export type AppRole = "student" | "teacher" | "parent" | "admin";

const VALID_ROLES: readonly AppRole[] = ["student", "teacher", "parent", "admin"];

const normalizeRole = (role?: string | null): AppRole | undefined => {
  if (!role) return undefined;

  const lower = role.toLowerCase() as AppRole;
  return VALID_ROLES.includes(lower) ? lower : undefined;
};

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

  const metadataRole = normalizeRole(user.user_metadata?.role);
  const roleToEnsure = metadataRole ?? fallbackRole;

  if (!roleToEnsure) {
    return;
  }

  try {
    const { data, error } = await supabase.functions.invoke<{ role?: AppRole }>(
      "ensure-user-role",
      {
        body: { role: roleToEnsure },
      }
    );

    if (error) {
      console.error("Failed to ensure user role via edge function", error);
      return;
    }

    const ensuredRole = normalizeRole(data?.role);
    if (ensuredRole && ensuredRole !== metadataRole) {
      const { error: refreshError } = await supabase.auth.refreshSession();
      if (refreshError) {
        console.warn("Failed to refresh session after role update", refreshError);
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
        .upsert(
          { user_id: user.id, role: roleToEnsure },
          { onConflict: "user_id,role", ignoreDuplicates: false }
        );

      if (insertError) {
        console.error("Failed to upsert user role", insertError);
        return;
      }
    }

    if (metadataRole !== roleToEnsure) {
      const { error: metadataError } = await supabase.auth.updateUser({
        data: { ...(user.user_metadata ?? {}), role: roleToEnsure },
      });

      if (metadataError) {
        console.warn("Failed to normalize user metadata role", metadataError);
      }
    }
  } catch (err) {
    console.error("Unexpected error ensuring user role", err);
  }
};
