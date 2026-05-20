import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { User } from "@supabase/supabase-js";
import DashboardLayout from "@/components/dashboard/DashboardLayout";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { StudentRegistrationForm } from "@/components/admin/StudentRegistrationForm";
import { TeacherRegistrationForm } from "@/components/admin/TeacherRegistrationForm";
import { ensureUserRole } from "@/lib/auth/ensureUserRole";
import { PendingApprovalsPage } from "@/components/admin/pending/PendingApprovalsPage";
import { ApprovedStudentsList } from "@/components/admin/pending/ApprovedStudentsList";
import { useQuery } from "@tanstack/react-query";

const UserManagement = () => {
  const navigate = useNavigate();
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const { data: pendingCount } = useQuery({
    queryKey: ["pending-registration-count"],
    queryFn: async () => {
      const { count } = await supabase
        .from("student_registrations")
        .select("id", { count: "exact", head: true })
        .eq("approval_status", "pending");
      return count || 0;
    },
  });

  useEffect(() => {
    const checkAuth = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      
      if (!session) {
        navigate("/auth?role=admin");
        return;
      }
      
      await ensureUserRole(session.user, "admin");
      setUser(session.user);
      setIsLoading(false);
    };

    checkAuth();

    const { data: { subscription } } = supabase.auth.onAuthStateChange(async (event, session) => {
      if (!session) {
        navigate("/auth?role=admin");
      } else {
        await ensureUserRole(session.user, "admin");
        setUser(session.user);
      }
    });

    return () => subscription.unsubscribe();
  }, [navigate]);

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin w-8 h-8 border-4 border-primary border-t-transparent rounded-full"></div>
      </div>
    );
  }

  return (
    <DashboardLayout role="admin" user={user}>
      <div className="space-y-6">
        <div>
          <h2 className="text-3xl font-bold text-foreground">User Management</h2>
          <p className="text-muted-foreground mt-1">Register and manage students and teachers</p>
        </div>

        <Tabs defaultValue="students" className="w-full">
          <TabsList className="grid w-full max-w-2xl grid-cols-4">
            <TabsTrigger value="students">Students</TabsTrigger>
            <TabsTrigger value="teachers">Teachers</TabsTrigger>
            <TabsTrigger value="pending">Pending ({pendingCount ?? 0})</TabsTrigger>
            <TabsTrigger value="approved">Approved</TabsTrigger>
          </TabsList>
          <TabsContent value="students" className="mt-6">
            <StudentRegistrationForm />
          </TabsContent>
          <TabsContent value="teachers" className="mt-6">
            <TeacherRegistrationForm />
          </TabsContent>
          <TabsContent value="pending" className="mt-6">
            <PendingApprovalsPage adminId={user?.id} />
          </TabsContent>
          <TabsContent value="approved" className="mt-6">
            <ApprovedStudentsList adminId={user?.id} />
          </TabsContent>
        </Tabs>
      </div>
    </DashboardLayout>
  );
};

export default UserManagement;