import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";
import { format } from "date-fns";
import { Calendar } from "lucide-react";

interface Student {
  id: string;
  full_name: string;
  student_id: string;
}

interface AttendanceRecord {
  id: string;
  attendance_date: string;
  status: string;
  late_arrival_time: string | null;
  early_departure_time: string | null;
  notes: string | null;
  classes: {
    name: string;
  };
}

const StudentAttendanceHistory = () => {
  const [students, setStudents] = useState<Student[]>([]);
  const [selectedStudent, setSelectedStudent] = useState("");
  const [attendanceRecords, setAttendanceRecords] = useState<AttendanceRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const { toast } = useToast();

  useEffect(() => {
    fetchStudents();
  }, []);

  useEffect(() => {
    if (selectedStudent) {
      fetchAttendanceHistory();
    }
  }, [selectedStudent]);

  const fetchStudents = async () => {
    const { data, error } = await supabase
      .from("students")
      .select("id, full_name, student_id")
      .eq("enrollment_status", "active")
      .order("full_name");

    if (error) {
      toast({
        title: "Error",
        description: "Failed to fetch students",
        variant: "destructive",
      });
      return;
    }

    setStudents(data || []);
  };

  const fetchAttendanceHistory = async () => {
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from("attendance_records")
        .select(`
          *,
          classes (
            name
          )
        `)
        .eq("student_id", selectedStudent)
        .order("attendance_date", { ascending: false })
        .limit(100);

      if (error) throw error;

      setAttendanceRecords(data || []);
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

  const getStatusBadgeVariant = (status: string) => {
    switch (status) {
      case "present":
        return "default";
      case "absent":
        return "destructive";
      case "late":
        return "secondary";
      case "excused":
        return "outline";
      default:
        return "default";
    }
  };

  const calculateStats = () => {
    const total = attendanceRecords.length;
    const present = attendanceRecords.filter(r => r.status === "present" || r.status === "late").length;
    const absent = attendanceRecords.filter(r => r.status === "absent").length;
    const late = attendanceRecords.filter(r => r.status === "late").length;
    const attendancePercentage = total > 0 ? ((present / total) * 100).toFixed(1) : "0";

    return { total, present, absent, late, attendancePercentage };
  };

  const stats = calculateStats();

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <Label>Select Student</Label>
        <Select value={selectedStudent} onValueChange={setSelectedStudent}>
          <SelectTrigger aria-label="Select Student">
            <SelectValue placeholder="Select a student" />
          </SelectTrigger>
          <SelectContent>
            {students.map((student) => (
              <SelectItem key={student.id} value={student.id}>
                {student.student_id} - {student.full_name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {selectedStudent && attendanceRecords.length > 0 && (
        <>
          <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
            <Card>
              <CardHeader className="pb-3">
                <CardDescription>Total Days</CardDescription>
                <CardTitle className="text-3xl">{stats.total}</CardTitle>
              </CardHeader>
            </Card>
            <Card>
              <CardHeader className="pb-3">
                <CardDescription>Present</CardDescription>
                <CardTitle className="text-3xl text-green-700">{stats.present}</CardTitle>
              </CardHeader>
            </Card>
            <Card>
              <CardHeader className="pb-3">
                <CardDescription>Absent</CardDescription>
                <CardTitle className="text-3xl text-red-700">{stats.absent}</CardTitle>
              </CardHeader>
            </Card>
            <Card>
              <CardHeader className="pb-3">
                <CardDescription>Late</CardDescription>
                <CardTitle className="text-3xl text-yellow-800">{stats.late}</CardTitle>
              </CardHeader>
            </Card>
            <Card>
              <CardHeader className="pb-3">
                <CardDescription>Attendance %</CardDescription>
                <CardTitle className="text-3xl">{stats.attendancePercentage}%</CardTitle>
              </CardHeader>
            </Card>
          </div>

          <div className="border rounded-lg overflow-hidden">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Date</TableHead>
                  <TableHead>Class</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Late Arrival</TableHead>
                  <TableHead>Early Departure</TableHead>
                  <TableHead>Notes</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {attendanceRecords.map((record) => (
                  <TableRow key={record.id}>
                    <TableCell className="font-medium">
                      <div className="flex items-center gap-2">
                        <Calendar className="h-4 w-4" />
                        {format(new Date(record.attendance_date), "PPP")}
                      </div>
                    </TableCell>
                    <TableCell>{record.classes.name}</TableCell>
                    <TableCell>
                      <Badge variant={getStatusBadgeVariant(record.status)}>
                        {record.status}
                      </Badge>
                    </TableCell>
                    <TableCell>{record.late_arrival_time || "-"}</TableCell>
                    <TableCell>{record.early_departure_time || "-"}</TableCell>
                    <TableCell>{record.notes || "-"}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </>
      )}

      {!loading && selectedStudent && attendanceRecords.length === 0 && (
        <div className="text-center py-8 text-muted-foreground">
          No attendance records found for this student
        </div>
      )}
    </div>
  );
};

export default StudentAttendanceHistory;
