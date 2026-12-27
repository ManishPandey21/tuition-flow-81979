import { useState } from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import DashboardLayout from "@/components/dashboard/DashboardLayout";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import AttendanceMarking from "@/components/admin/attendance/AttendanceMarking";
import AttendanceView from "@/components/admin/attendance/AttendanceView";

const TeacherAttendanceManagement = () => {
  const [activeTab, setActiveTab] = useState("marking");
  const user = useCurrentUser();

  return (
    <DashboardLayout role="teacher" user={user}>
      <div className="space-y-6">
        <div>
          <h1 className="text-3xl font-bold text-foreground">Attendance Management</h1>
          <p className="text-muted-foreground mt-2">
            Mark and view student attendance for your classes
          </p>
        </div>

        <Tabs value={activeTab} onValueChange={setActiveTab}>
          <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="marking">Mark Attendance</TabsTrigger>
            <TabsTrigger value="view">View Attendance</TabsTrigger>
          </TabsList>

          <TabsContent value="marking" className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle>Mark Attendance</CardTitle>
                <CardDescription>
                  Mark daily attendance for students in your class
                </CardDescription>
              </CardHeader>
              <CardContent>
                <AttendanceMarking />
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="view" className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle>Class Attendance View</CardTitle>
                <CardDescription>
                  View attendance records by class and date
                </CardDescription>
              </CardHeader>
              <CardContent>
                <AttendanceView />
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>
    </DashboardLayout>
  );
};

export default TeacherAttendanceManagement;
