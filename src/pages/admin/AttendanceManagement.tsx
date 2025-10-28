import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ArrowLeft } from "lucide-react";
import AttendanceMarking from "@/components/admin/attendance/AttendanceMarking";
import AttendanceView from "@/components/admin/attendance/AttendanceView";
import StudentAttendanceHistory from "@/components/admin/attendance/StudentAttendanceHistory";
import AttendanceReports from "@/components/admin/attendance/AttendanceReports";
import AttendanceStatistics from "@/components/admin/attendance/AttendanceStatistics";
import AttendanceAnalytics from "@/components/admin/attendance/AttendanceAnalytics";
import AttendanceRanking from "@/components/admin/attendance/AttendanceRanking";
import AttendanceAlerts from "@/components/admin/attendance/AttendanceAlerts";
import MonthlyReports from "@/components/admin/attendance/MonthlyReports";

const AttendanceManagement = () => {
  const [activeTab, setActiveTab] = useState("statistics");
  const navigate = useNavigate();

  return (
    <div className="min-h-screen">
      {/* Navbar */}
      <div className="bg-background border-b sticky top-0 z-10">
        <div className="container mx-auto px-6 py-4">
          <Button
            onClick={() => navigate("/dashboard/admin")}
            className="gap-2 bg-primary text-primary-foreground hover:bg-primary/90"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Dashboard
          </Button>
        </div>
      </div>

      {/* Main Content with side margins */}
      <div className="container mx-auto px-6 py-6 space-y-6">
        <div>
          <h1 className="text-3xl font-bold text-foreground">Attendance Management</h1>
          <p className="text-muted-foreground mt-2">
            Manage student attendance, view statistics, and generate reports
          </p>
        </div>

      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList className="grid w-full grid-cols-8">
          <TabsTrigger value="statistics">Dashboard</TabsTrigger>
          <TabsTrigger value="analytics">Analytics</TabsTrigger>
          <TabsTrigger value="marking">Mark</TabsTrigger>
          <TabsTrigger value="view">View</TabsTrigger>
          <TabsTrigger value="history">History</TabsTrigger>
          <TabsTrigger value="ranking">Ranking</TabsTrigger>
          <TabsTrigger value="alerts">Alerts</TabsTrigger>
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

        <TabsContent value="analytics" className="space-y-4">
          <AttendanceAnalytics />
        </TabsContent>

        <TabsContent value="ranking" className="space-y-4">
          <AttendanceRanking />
        </TabsContent>

        <TabsContent value="alerts" className="space-y-4">
          <AttendanceAlerts />
        </TabsContent>

        <TabsContent value="reports" className="space-y-4">
          <MonthlyReports />
        </TabsContent>
      </Tabs>
      </div>
    </div>
  );
};

export default AttendanceManagement;
