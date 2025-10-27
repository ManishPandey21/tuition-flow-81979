import { useState } from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import AttendanceMarking from "@/components/admin/attendance/AttendanceMarking";
import AttendanceView from "@/components/admin/attendance/AttendanceView";
import StudentAttendanceHistory from "@/components/admin/attendance/StudentAttendanceHistory";
import AttendanceReports from "@/components/admin/attendance/AttendanceReports";
import AttendanceStatistics from "@/components/admin/attendance/AttendanceStatistics";

const AttendanceManagement = () => {
  const [activeTab, setActiveTab] = useState("statistics");

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold text-foreground">Attendance Management</h1>
        <p className="text-muted-foreground mt-2">
          Manage student attendance, view statistics, and generate reports
        </p>
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList className="grid w-full grid-cols-5">
          <TabsTrigger value="statistics">Dashboard</TabsTrigger>
          <TabsTrigger value="marking">Mark Attendance</TabsTrigger>
          <TabsTrigger value="view">Class View</TabsTrigger>
          <TabsTrigger value="history">Student History</TabsTrigger>
          <TabsTrigger value="reports">Reports</TabsTrigger>
        </TabsList>

        <TabsContent value="statistics" className="space-y-4">
          <AttendanceStatistics />
        </TabsContent>

        <TabsContent value="marking" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Mark Attendance</CardTitle>
              <CardDescription>
                Mark daily attendance for students in a class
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

        <TabsContent value="history" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Student Attendance History</CardTitle>
              <CardDescription>
                View individual student attendance records and statistics
              </CardDescription>
            </CardHeader>
            <CardContent>
              <StudentAttendanceHistory />
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="reports" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Attendance Reports</CardTitle>
              <CardDescription>
                Generate and export attendance reports
              </CardDescription>
            </CardHeader>
            <CardContent>
              <AttendanceReports />
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
};

export default AttendanceManagement;
