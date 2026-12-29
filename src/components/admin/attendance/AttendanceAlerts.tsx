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
import { allRows } from "@/lib/allRows";
import { ATTENDANCE_RULE, attendanceByStudent } from "@/lib/attendance";
import { emailParents } from "@/lib/parentEmail";

type StudentAttendance = ReturnType<typeof attendanceByStudent>[number];

const AttendanceAlerts = () => {
  const [students, setStudents] = useState<StudentAttendance[]>([]);
  const [sendingTo, setSendingTo] = useState<string | null>(null);
  const [alertThreshold, setAlertThreshold] = useState(75);
  const [loading, setLoading] = useState(true);
  const { toast } = useToast();

  useEffect(() => {
    fetchLowAttendanceStudents();
  }, []);

  const lowAttendanceStudents = students
    .filter((student) => student.percentage < alertThreshold)
    .sort((a, b) => a.percentage - b.percentage);

  const fetchLowAttendanceStudents = async () => {
    setLoading(true);
    try {
      const records = await allRows((from, to) =>
        supabase.from("attendance_records").select("student_id, status, students!inner(full_name, student_id)")
          .order("id").range(from, to));
      setStudents(attendanceByStudent(records).filter((student) => student.counted > 0));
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

  const emailAlert = async (student: StudentAttendance) => {
    setSendingTo(student.studentId);
    try {
      const { sent, failed } = await emailParents(student.studentId, `Low attendance: ${student.studentName}`, [
        `The attendance of ${student.studentName} is now ${student.percentage}%, with ${student.absent} absent out of ${student.counted} counted days.`,
        "Please help them attend regularly, and contact us if there is a reason we should know about.",
      ]);
      toast({
        title: "Alert emailed",
        description: `Sent to ${sent} parent email address${sent === 1 ? "" : "es"} for ${student.studentName}${failed ? `. ${failed} could not be sent` : ""}.`,
      });
    } catch (error: any) {
      toast({
        title: "Alert not sent",
        description: error.message,
        variant: "destructive",
      });
    } finally {
      setSendingTo(null);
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
            Students with attendance below {alertThreshold}%. {ATTENDANCE_RULE}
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
                        {student.percentage}%
                      </span>
                    </TableCell>
                    <TableCell className="text-center">
                      <span className="text-red-700 font-semibold">{student.absent}</span>
                    </TableCell>
                    <TableCell className="text-center">{student.total}</TableCell>
                    <TableCell className="text-center">
                      {getSeverityBadge(student.percentage)}
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={sendingTo !== null}
                        onClick={() => emailAlert(student)}
                      >
                        <Bell className="h-3 w-3 mr-1" />
                        {sendingTo === student.studentId ? "Sending..." : "Email Parent"}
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
