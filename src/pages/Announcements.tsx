import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import DashboardLayout from "@/components/dashboard/DashboardLayout";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import AnnouncementList from "@/components/announcements/AnnouncementList";
import CreateAnnouncement from "@/components/announcements/CreateAnnouncement";
import { Megaphone, Plus } from "lucide-react";
import { ensureUserRole, AppRole } from "@/lib/auth/ensureUserRole";

const Announcements = () => {
  const navigate = useNavigate();
  const [user, setUser] = useState<any>(null);
  const [role, setRole] = useState<AppRole>("student");
  const [activeTab, setActiveTab] = useState("view");

  useEffect(() => {
    const checkAuth = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) {
        navigate("/auth");
        return;
      }
      const fallbackRole = (session.user.user_metadata?.role || "student") as AppRole;
      await ensureUserRole(session.user, fallbackRole);
      setUser(session.user);

      // Check user role
      const { data: roleData } = await supabase
        .from("user_roles")
        .select("role")
        .eq("user_id", session.user.id)
        .single();

      setRole((roleData?.role as AppRole | null) || fallbackRole);
    };
    checkAuth();
  }, [navigate]);

  if (!user) {
    return <div>Loading...</div>;
  }

  const canCreate = role === "admin" || role === "teacher";

  return (
    <DashboardLayout role={role} user={user}>
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold">Announcements</h1>
            <p className="text-muted-foreground mt-2">
              Important notices and updates
            </p>
          </div>
        </div>

        <Tabs value={activeTab} onValueChange={setActiveTab}>
          <TabsList>
            <TabsTrigger value="view" className="flex items-center gap-2">
              <Megaphone className="h-4 w-4" />
              View Announcements
            </TabsTrigger>
            {canCreate && (
              <TabsTrigger value="create" className="flex items-center gap-2">
                <Plus className="h-4 w-4" />
                Create Announcement
              </TabsTrigger>
            )}
          </TabsList>

          <TabsContent value="view" className="mt-6">
            <AnnouncementList />
          </TabsContent>

          {canCreate && (
            <TabsContent value="create" className="mt-6">
              <CreateAnnouncement onSuccess={() => setActiveTab("view")} />
            </TabsContent>
          )}
        </Tabs>
      </div>
    </DashboardLayout>
  );
};

export default Announcements;