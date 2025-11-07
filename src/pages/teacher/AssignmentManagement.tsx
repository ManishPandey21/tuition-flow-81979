import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import DashboardLayout from "@/components/dashboard/DashboardLayout";
import AssignmentCreation from "@/components/teacher/assignments/AssignmentCreation";
import AssignmentList from "@/components/teacher/assignments/AssignmentList";
import AssignmentCalendar from "@/components/teacher/assignments/AssignmentCalendar";
import { Calendar, List, Plus } from "lucide-react";
import { ensureUserRole } from "@/lib/auth/ensureUserRole";

const AssignmentManagement = () => {
  const [activeTab, setActiveTab] = useState("list");
  const [user, setUser] = useState<any>(null);
  const navigate = useNavigate();

  useEffect(() => {
    const checkAuth = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) {
        navigate("/auth?role=teacher");
        return;
      }
      await ensureUserRole(session.user, "teacher");
      setUser(session.user);
    };
    checkAuth();
  }, [navigate]);

  if (!user) {
    return <div>Loading...</div>;
  }

  return (
    <DashboardLayout role="teacher" user={user}>
      <div className="space-y-6">
        <div>
          <h1 className="text-3xl font-bold">Assignment Management</h1>
          <p className="text-muted-foreground mt-2">
            Create, manage, and track homework assignments
          </p>
        </div>

        <Tabs value={activeTab} onValueChange={setActiveTab}>
          <TabsList>
            <TabsTrigger value="list" className="flex items-center gap-2">
              <List className="h-4 w-4" />
              Assignments
            </TabsTrigger>
            <TabsTrigger value="create" className="flex items-center gap-2">
              <Plus className="h-4 w-4" />
              Create New
            </TabsTrigger>
            <TabsTrigger value="calendar" className="flex items-center gap-2">
              <Calendar className="h-4 w-4" />
              Calendar
            </TabsTrigger>
          </TabsList>

          <TabsContent value="list" className="mt-6">
            <AssignmentList />
          </TabsContent>

          <TabsContent value="create" className="mt-6">
            <Card>
              <CardHeader>
                <CardTitle>Create Assignment</CardTitle>
              </CardHeader>
              <CardContent>
                <AssignmentCreation onSuccess={() => setActiveTab("list")} />
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="calendar" className="mt-6">
            <AssignmentCalendar />
          </TabsContent>
        </Tabs>
      </div>
    </DashboardLayout>
  );
};

export default AssignmentManagement;