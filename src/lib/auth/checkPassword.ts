import { createClient } from "@supabase/supabase-js";

/** Checks a password in a separate, unsaved session, so the current sign-in is left alone. */
export const isCurrentPassword = async (email: string, password: string) => {
  const checker = createClient(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: "password-check" },
  });
  const { error } = await checker.auth.signInWithPassword({ email, password });
  if (error && error.code !== "invalid_credentials") throw error;
  if (!error) await checker.auth.signOut({ scope: "local" });
  return !error;
};
