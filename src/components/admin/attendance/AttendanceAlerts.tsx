import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { AlertTriangle, Bell, Check, Settings } from "lucide-react";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";

interface AlertConfig {
  id?: string;
  student_id: string;
  alert_type: string;
  threshold: number;
  is_active: boolean;
}

interface LowAttendanceStudent {
  studentId: string;
  studentName: string;
  studentCode: string;
  attendancePercentage: number;
  absentDays: number;
  totalDays: number;
}

const AttendanceAlerts = () => {
  const [lowAttendanceStudents, setLowAttendanceStudents] = useState<LowAttendanceStudent[]>([]);
  const [alertThreshold, setAlertThreshold] = useState(75);
  const [loading, setLoading] = useState(true);
  const { toast } = useToast();

  useEffect(() => {
    fetchLowAttendanceStudents();
  }, [alertThreshold]);

  const fetchLowAttendanceStudents = async () => {
    setLoading(true);
    try {
      // Get all students with their attendance records
      const { data: students, error: studentsError } = await supabase
        .from("students")
        .select(`
          id,
          full_name,
          student_id,
          attendance_records(status, attendance_date)
        `);

      if (studentsError) throw studentsError;

      const lowAttendance: LowAttendanceStudent[] = [];

      students?.forEach((student: any) => {
        const records = student.attendance_records || [];
        const totalDays = records.length;
        const presentDays = records.filter(
          (r: any) => r.status === "present" || r.status === "late"
        ).length;
        const absentDays = records.filter((r: any) => r.status === "absent").length;
        const percentage = totalDays > 0 ? Math.round((presentDays / totalDays) * 100) : 100;

        if (percentage < alertThreshold && totalDays > 0) {
          lowAttendance.push({
            studentId: student.id,
            studentName: student.full_name,
            studentCode: student.student_id,
            attendancePercentage: percentage,
            absentDays,
            totalDays,
          });
        }
      });

      lowAttendance.sort((a, b) => a.attendancePercentage - b.attendancePercentage);
      setLowAttendanceStudents(lowAttendance);
    } catch (error: any) {
      toast({
        title: "Error",
        description: error.message,
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  const sendNotificationToParent = async (studentId: string, studentName: string, percentage: number) => {
    try {
      // Get student's parent information
      const { data: parents, error: parentsError } = await supabase
        .from("parents")
        .select("*")
        .eq("student_id", studentId);

      if (parentsError) throw parentsError;

      if (!parents || parents.length === 0) {
        toast({
          title: "No Parent Found",
          description: "No parent contact information found for this student.",
          variant: "destructive",
        });
        return;
      }

      // Get student's user_id to send notification
      const { data: student } = await supabase
        .from("students")
        .select("user_id")
        .eq("id", studentId)
        .single();

      if (student?.user_id) {
        await supabase.from("notifications").insert({
          user_id: student.user_id,
          type: "attendance_alert",
          title: "Low Attendance Alert",
          message: `Attendance for ${studentName} has dropped to ${percentage}%. Please ensure regular attendance.`,
          metadata: {
            student_id: studentId,
            attendance_percentage: percentage,
          },
        });
      }

      toast({
        title: "Notification Sent",
        description: `Alert sent to parent of ${studentName}`,
      });
    } catch (error: any) {
      toast({
        title: "Error",
        description: error.message,
        variant: "destructive",
      });
    }
  };

  const getSeverityBadge = (percentage: number) => {
    if (percentage < 50) return <Badge variant="destructive">Critical</Badge>;
    if (percentage < 65) return <Badge className="bg-orange-700">High</Badge>;
    return <Badge className="bg-yellow-700">Medium</Badge>;
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h2 className="text-2xl font-bold">Attendance Alerts</h2>
          <p className="text-muted-foreground">Monitor and manage low attendance cases</p>
        </div>
        <Dialog>
          <DialogTrigger asChild>
            <Button variant="outline">
              <Settings className="h-4 w-4 mr-2" />
              Alert Settings
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Alert Configuration</DialogTitle>
              <DialogDescription>
                Set the attendance threshold for triggering alerts
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4 py-4">
              <div className="space-y-2">
                <Label htmlFor="threshold">Alert Threshold (%)</Label>
                <Input
                  id="threshold"
                  type="number"
                  min="0"
                  max="100"
                  value={alertThreshold}
                  onChange={(e) => setAlertThreshold(Number(e.target.value))}
                />
                <p className="text-sm text-muted-foreground">
                  Alert will be triggered when attendance falls below this percentage
                </p>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      </div>

      {lowAttendanceStudents.length > 0 && (
        <Alert variant="destructive">
          <AlertTriangle className="h-4 w-4" />
          <AlertTitle>Low Attendance Warning</AlertTitle>
          <AlertDescription>
            {lowAttendanceStudents.length} student(s) have attendance below {alertThreshold}%
          </AlertDescription>
        </Alert>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Students with Low Attendance</CardTitle>
          <CardDescription>
            Students with attendance below {alertThreshold}%
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Student ID</TableHead>
                <TableHead>Name</TableHead>
                <TableHead className="text-center">Attendance %</TableHead>
                <TableHead className="text-center">Absent Days</TableHead>
                <TableHead className="text-center">Total Days</TableHead>
                <TableHead className="text-center">Severity</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {lowAttendanceStudents.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className="text-center py-8">
                    <div className="flex flex-col items-center gap-2 text-muted-foreground">
                      <Check className="h-8 w-8 text-green-700" />
                      <p>No students with low attendance</p>
                    </div>
                  </TableCell>
                </TableRow>
              ) : (
                lowAttendanceStudents.map((student) => (
                  <TableRow key={student.studentId}>
                    <TableCell className="font-mono text-sm">{student.studentCode}</TableCell>
                    <TableCell className="font-medium">{student.studentName}</TableCell>
                    <TableCell className="text-center">
                      <span className="text-lg font-bold text-red-700">
                        {student.attendancePercentage}%
                      </span>
                    </TableCell>
                    <TableCell className="text-center">
                      <span className="text-red-700 font-semibold">{student.absentDays}</span>
                    </TableCell>
                    <TableCell className="text-center">{student.totalDays}</TableCell>
                    <TableCell className="text-center">
                      {getSeverityBadge(student.attendancePercentage)}
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          sendNotificationToParent(
                            student.studentId,
                            student.studentName,
                            student.attendancePercentage
                          )
                        }
                      >
                        <Bell className="h-3 w-3 mr-1" />
                        Notify Parent
                      </Button>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
};

export default AttendanceAlerts;
