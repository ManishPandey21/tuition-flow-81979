import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { User } from "@supabase/supabase-js";
import DashboardLayout from "@/components/dashboard/DashboardLayout";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { StudentRegistrationForm } from "@/components/admin/StudentRegistrationForm";
import { TeacherRegistrationForm } from "@/components/admin/TeacherRegistrationForm";
import { useAdminAccess } from "@/hooks/useAdminAccess";
import { PendingApprovalsPage } from "@/components/admin/pending/PendingApprovalsPage";
import { ApprovedStudentsList } from "@/components/admin/pending/ApprovedStudentsList";
import { StaffAccounts } from "@/components/admin/StaffAccounts";
import { useQuery } from "@tanstack/react-query";

const UserManagement = () => {
  const navigate = useNavigate();
  const { user, isLoading, accessError } = useAdminAccess();
  const { data: pendingCount } = useQuery({
    enabled: !!user,
    queryKey: ["pending-registration-count"],
    queryFn: async () => {
      const { count, error } = await supabase
        .from("student_registrations")
        .select("id", { count: "exact", head: true })
        .eq("approval_status", "pending");
      if (error) throw error;
      return count || 0;
    },
  });

  if (accessError) return <div role="alert" className="p-8 text-destructive">{accessError}</div>;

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
          <h1 className="text-3xl font-bold text-foreground">User Management</h1>
          <p className="text-muted-foreground mt-1">Register and manage students, teachers and staff</p>
        </div>

        <Tabs defaultValue="students" className="w-full">
          <TabsList className="grid h-auto w-full max-w-3xl grid-cols-2 sm:grid-cols-5">
            <TabsTrigger value="students">Students</TabsTrigger>
            <TabsTrigger value="teachers">Teachers</TabsTrigger>
            <TabsTrigger value="staff">Staff</TabsTrigger>
            <TabsTrigger value="pending">Pending ({pendingCount ?? 0})</TabsTrigger>
            <TabsTrigger value="approved">Approved</TabsTrigger>
          </TabsList>
          <TabsContent value="students" className="mt-6">
            <StudentRegistrationForm />
          </TabsContent>
          <TabsContent value="teachers" className="mt-6">
            <TeacherRegistrationForm />
          </TabsContent>
          <TabsContent value="staff" className="mt-6">
            <StaffAccounts />
          </TabsContent>
          <TabsContent value="pending" className="mt-6">
            <PendingApprovalsPage />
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