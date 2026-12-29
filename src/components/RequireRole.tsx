import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { Navigate, Outlet, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { clearUserData } from "@/lib/auth/clearUserSession";
import { supabase } from "@/integrations/supabase/client";
import { PageLoading } from "@/components/PageLoading";
import { Button } from "@/components/ui/button";
import type { AppRole } from "@/lib/auth/ensureUserRole";

const PortalRole = createContext<AppRole>("student");

/** The saved role this page was opened with. Decides which menu to show. */
export const usePortalRole = () => useContext(PortalRole);

const PRIORITY: AppRole[] = ["admin", "teacher", "staff", "parent", "student"];

/**
 * Sends people to the portal that matches their saved role, never their editable profile details.
 * This keeps visitors out of pages that can't work for them; the database rules are what protect the data.
 */
export const RequireRole = ({ roles }: { roles: AppRole[] }) => {
  const navigate = useNavigate();
  const [userId, setUserId] = useState<string | null | undefined>(undefined);

  useEffect(() => {
    let active = true;
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (active) setUserId(session?.user.id ?? null);
    });
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setUserId(session?.user.id ?? null);
    });
    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  const { data: saved, isError, refetch } = useQuery({
    queryKey: ["portal-roles", userId],
    queryFn: async () => {
      const { data, error } = await supabase.from("user_roles").select("role").eq("user_id", userId!);
      if (error) throw error;
      return PRIORITY.filter((role) => data.some((entry) => entry.role === role));
    },
    enabled: !!userId,
    staleTime: 5 * 60 * 1000,
  });

  if (userId === undefined) return <PageLoading />;
  if (userId === null) return <Navigate to={roles.length === 1 ? `/auth?role=${roles[0]}` : "/auth"} replace />;
  if (isError && !saved) {
    return (
      <Notice title="We couldn't check your account" text="Check your connection and try again.">
        <Button onClick={() => refetch()}>Try again</Button>
      </Notice>
    );
  }
  if (!saved) return <PageLoading />;
  if (saved.length === 0) {
    return (
      <Notice title="Your account isn't ready yet" text="The centre still has to approve it. Please contact the centre if you have been waiting.">
        <Button onClick={async () => { clearUserData(); await supabase.auth.signOut(); navigate("/"); }}>Sign out</Button>
      </Notice>
    );
  }
  const role = saved.find((entry) => roles.includes(entry));
  if (!role) return <Navigate to={`/dashboard/${saved[0]}`} replace />;
  return <PortalRole.Provider value={role}><Outlet /></PortalRole.Provider>;
};

const Notice = ({ title, text, children }: { title: string; text: string; children: ReactNode }) => (
  <main className="flex min-h-screen items-center justify-center bg-background p-4">
    <div className="max-w-md space-y-4 text-center">
      <h1 className="text-2xl font-bold">{title}</h1>
      <p className="text-muted-foreground">{text}</p>
      {children}
    </div>
  </main>
);
