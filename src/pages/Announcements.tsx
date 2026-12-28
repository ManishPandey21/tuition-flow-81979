import { useState } from "react";
import DashboardLayout from "@/components/dashboard/DashboardLayout";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import AnnouncementList from "@/components/announcements/AnnouncementList";
import CreateAnnouncement from "@/components/announcements/CreateAnnouncement";
import { Megaphone, Plus } from "lucide-react";
import { usePortalRole } from "@/components/RequireRole";
import { useCurrentUser } from "@/hooks/useCurrentUser";

const Announcements = () => {
  const user = useCurrentUser();
  const role = usePortalRole();
  const [activeTab, setActiveTab] = useState("view");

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