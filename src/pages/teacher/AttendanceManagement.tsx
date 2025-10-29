import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ArrowLeft } from "lucide-react";
import AttendanceMarking from "@/components/admin/attendance/AttendanceMarking";
import AttendanceView from "@/components/admin/attendance/AttendanceView";

const TeacherAttendanceManagement = () => {
  const [activeTab, setActiveTab] = useState("marking");
  const navigate = useNavigate();

  return (
    <div className="min-h-screen">
      {/* Navbar */}
      <div className="bg-background border-b sticky top-0 z-10">
        <div className="container mx-auto px-6 py-4">
          <Button
            onClick={() => navigate("/dashboard/teacher")}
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
    </div>
  );
};

export default TeacherAttendanceManagement;
