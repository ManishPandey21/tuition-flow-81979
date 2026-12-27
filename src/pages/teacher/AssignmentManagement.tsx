import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import DashboardLayout from "@/components/dashboard/DashboardLayout";
import AssignmentCreation from "@/components/teacher/assignments/AssignmentCreation";
import type { AssignmentData } from "@/components/teacher/assignments/AssignmentCreation";
import AssignmentList from "@/components/teacher/assignments/AssignmentList";
import AssignmentCalendar from "@/components/teacher/assignments/AssignmentCalendar";
import { Calendar, List, Plus } from "lucide-react";
import { ensureUserRole } from "@/lib/auth/ensureUserRole";
import { Button } from "@/components/ui/button";

const AssignmentManagement = () => {
  const [activeTab, setActiveTab] = useState("list");
  const [user, setUser] = useState<any>(null);
  const [editingAssignment, setEditingAssignment] = useState<AssignmentData | null>(null);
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

  const handleEdit = (assignment: any) => {
    setEditingAssignment(assignment);
    setActiveTab("create");
  };

  const handleCreateSuccess = () => {
    setEditingAssignment(null);
    setActiveTab("list");
  };

  const handleCancelEdit = () => {
    setEditingAssignment(null);
    setActiveTab("list");
  };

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

        <Tabs value={activeTab} onValueChange={(val) => { setActiveTab(val); if (val !== "create") setEditingAssignment(null); }}>
          <TabsList className="h-auto max-w-full flex-wrap justify-start">
            <TabsTrigger value="list" className="flex items-center gap-2">
              <List className="h-4 w-4" />
              Assignments
            </TabsTrigger>
            <TabsTrigger value="create" className="flex items-center gap-2">
              <Plus className="h-4 w-4" />
              {editingAssignment ? "Edit Assignment" : "Create New"}
            </TabsTrigger>
            <TabsTrigger value="calendar" className="flex items-center gap-2">
              <Calendar className="h-4 w-4" />
              Calendar
            </TabsTrigger>
          </TabsList>

          <TabsContent value="list" className="mt-6">
            <AssignmentList onEdit={handleEdit} />
          </TabsContent>

          <TabsContent value="create" className="mt-6">
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle>{editingAssignment ? "Edit Assignment" : "Create Assignment"}</CardTitle>
                  {editingAssignment && (
                    <Button variant="outline" size="sm" onClick={handleCancelEdit}>
                      Cancel Edit
                    </Button>
                  )}
                </div>
              </CardHeader>
              <CardContent>
                <AssignmentCreation
                  key={editingAssignment?.id || "new"}
                  onSuccess={handleCreateSuccess}
                  editingAssignment={editingAssignment}
                  onCancelEdit={handleCancelEdit}
                />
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