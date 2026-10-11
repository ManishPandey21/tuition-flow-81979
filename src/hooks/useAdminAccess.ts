import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { User } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";

export function useAdminAccess() {
  const navigate = useNavigate();
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setLoading] = useState(true);
  const [accessError, setAccessError] = useState("");
  useEffect(() => {
    let active = true;
    let generation = 0;
    const check = async (candidate: User | null) => {
      const current = ++generation;
      setUser(null);
      setLoading(true);
      if (!candidate) { navigate("/auth?role=admin", { replace: true }); return; }
      const { data, error } = await supabase.rpc("has_role", { _user_id: candidate.id, _role: "admin" });
      if (!active || current !== generation) return;
      setAccessError(error ? "Unable to verify administrator access. Please reload." : data ? "" : "Administrator access required.");
      setUser(!error && data ? candidate : null);
      setLoading(false);
    };
    void supabase.auth.getSession().then(({ data }) => check(data.session?.user ?? null));
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setTimeout(() => { if (active) void check(session?.user ?? null); }, 0);
    });
    return () => { active = false; subscription.unsubscribe(); };
  }, [navigate]);
  return { user, isLoading, accessError };
}