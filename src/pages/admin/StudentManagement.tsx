import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { User } from "@supabase/supabase-js";
import DashboardLayout from "@/components/dashboard/DashboardLayout";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { StudentList } from "@/components/admin/students/StudentList";
import { ClassManagement } from "@/components/admin/students/ClassManagement";
import { BulkImport } from "@/components/admin/students/BulkImport";
import { TeacherManagement } from "@/components/admin/students/TeacherManagement";
import { useAdminAccess } from "@/hooks/useAdminAccess";

const StudentManagement = () => {
  const navigate = useNavigate();
  const { user, isLoading, accessError } = useAdminAccess();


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
          <h1 className="text-3xl font-bold text-foreground">Student Management</h1>
          <p className="text-muted-foreground mt-1">Manage students, classes, and records</p>
        </div>

        <Tabs defaultValue="students" className="w-full">
          <TabsList className="grid h-auto w-full max-w-3xl grid-cols-2 sm:grid-cols-4">
            <TabsTrigger value="students">Student Directory</TabsTrigger>
            <TabsTrigger value="classes">Class Management</TabsTrigger>
            <TabsTrigger value="teachers">Teacher Management</TabsTrigger>
            <TabsTrigger value="import">Bulk Import</TabsTrigger>
          </TabsList>
          <TabsContent value="students" className="mt-6">
            <StudentList />
          </TabsContent>
          <TabsContent value="classes" className="mt-6">
            <ClassManagement />
          </TabsContent>
          <TabsContent value="teachers" className="mt-6">
            <TeacherManagement />
          </TabsContent>
          <TabsContent value="import" className="mt-6">
            <BulkImport />
          </TabsContent>
        </Tabs>
      </div>
    </DashboardLayout>
  );
};

export default StudentManagement;
