import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useToast } from "@/hooks/use-toast";
import { format } from "date-fns";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { CalendarIcon, Check, X } from "lucide-react";
import { cn } from "@/lib/utils";

interface Class {
  id: string;
  name: string;
  grade: string;
  section: string;
}

interface Student {
  id: string;
  full_name: string;
  student_id: string;
  status?: "present" | "absent" | "late" | "excused";
  late_arrival_time?: string;
  early_departure_time?: string;
  notes?: string;
}

const AttendanceMarking = () => {
  const [classes, setClasses] = useState<Class[]>([]);
  const [selectedClass, setSelectedClass] = useState("");
  const [selectedDate, setSelectedDate] = useState<Date>(new Date());
  const [students, setStudents] = useState<Student[]>([]);
  const [loading, setLoading] = useState(false);
  const { toast } = useToast();

  useEffect(() => {
    fetchClasses();
  }, []);

  useEffect(() => {
    if (selectedClass && selectedDate) {
      fetchStudentsWithAttendance();
    }
  }, [selectedClass, selectedDate]);

  const fetchClasses = async () => {
    const { data, error } = await supabase
      .from("classes")
      .select("*")
      .order("name");

    if (error) {
      toast({
        title: "Error",
        description: "Failed to fetch classes",
        variant: "destructive",
      });
      return;
    }

    setClasses(data || []);
  };

  const fetchStudentsWithAttendance = async () => {
    setLoading(true);
    try {
      const { data: studentData, error: studentError } = await supabase
        .from("student_classes")
        .select(`
          student_id,
          students (
            id,
            full_name,
            student_id
          )
        `)
        .eq("class_id", selectedClass);

      if (studentError) throw studentError;

      const studentIds = studentData.map(sc => sc.student_id);

      const { data: attendanceData, error: attendanceError } = await supabase
        .from("attendance_records")
        .select("*")
        .eq("class_id", selectedClass)
        .eq("attendance_date", format(selectedDate, "yyyy-MM-dd"))
        .in("student_id", studentIds);

      if (attendanceError) throw attendanceError;

      const studentsWithAttendance = studentData
        .filter(sc => sc.students) // Filter out null students
        .map(sc => {
        const student = sc.students as any;
        const attendance = attendanceData?.find(a => a.student_id === student.id);
        
        return {
          id: student.id,
          full_name: student.full_name,
          student_id: student.student_id,
          status: attendance?.status || "present",
          late_arrival_time: attendance?.late_arrival_time || "",
          early_departure_time: attendance?.early_departure_time || "",
          notes: attendance?.notes || "",
        };
      });

      setStudents(studentsWithAttendance);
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

  const updateStudentStatus = (studentId: string, field: string, value: any) => {
    setStudents(prev =>
      prev.map(s =>
        s.id === studentId ? { ...s, [field]: value } : s
      )
    );
  };

  const markAllPresent = () => {
    setStudents(prev =>
      prev.map(s => ({ ...s, status: "present" as const }))
    );
  };

  const saveAttendance = async () => {
    setLoading(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      
      const attendanceRecords = students.map(student => ({
        student_id: student.id,
        class_id: selectedClass,
        attendance_date: format(selectedDate, "yyyy-MM-dd"),
        status: student.status,
        late_arrival_time: student.late_arrival_time || null,
        early_departure_time: student.early_departure_time || null,
        notes: student.notes || null,
        marked_by: user?.id,
      }));

      const { error } = await supabase
        .from("attendance_records")
        .upsert(attendanceRecords, {
          onConflict: "student_id,class_id,attendance_date",
        });

      if (error) throw error;

      toast({
        title: "Success",
        description: "Attendance saved successfully",
      });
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

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="space-y-2">
          <Label>Class</Label>
          <Select value={selectedClass} onValueChange={setSelectedClass}>
            <SelectTrigger aria-label="Class">
              <SelectValue placeholder="Select a class" />
            </SelectTrigger>
            <SelectContent>
              {classes.map((cls) => (
                <SelectItem key={cls.id} value={cls.id}>
                  {cls.name} - {cls.grade} {cls.section}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-2">
          <Label>Date</Label>
          <Popover>
            <PopoverTrigger asChild>
              <Button
                variant="outline"
                className={cn(
                  "w-full justify-start text-left font-normal",
                  !selectedDate && "text-muted-foreground"
                )}
              >
                <CalendarIcon className="mr-2 h-4 w-4" />
                {selectedDate ? format(selectedDate, "PPP") : "Pick a date"}
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-auto p-0">
              <Calendar
                mode="single"
                selected={selectedDate}
                onSelect={(date) => date && setSelectedDate(date)}
                disabled={{ after: new Date() }}
                initialFocus
              />
            </PopoverContent>
          </Popover>
        </div>

        <div className="flex items-end">
          <Button onClick={markAllPresent} variant="outline" className="w-full">
            <Check className="mr-2 h-4 w-4" />
            Mark All Present
          </Button>
        </div>
      </div>

      {students.length > 0 && (
        <>
          <div className="border rounded-lg overflow-hidden">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Student ID</TableHead>
                  <TableHead>Name</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Late Arrival</TableHead>
                  <TableHead>Early Departure</TableHead>
                  <TableHead>Notes</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {students.map((student) => (
                  <TableRow key={student.id}>
                    <TableCell className="font-medium">{student.student_id}</TableCell>
                    <TableCell>{student.full_name}</TableCell>
                    <TableCell>
                      <Select
                        value={student.status}
                        onValueChange={(value) =>
                          updateStudentStatus(student.id, "status", value)
                        }
                      >
                        <SelectTrigger className="w-32" aria-label={`Attendance for ${student.full_name}`}>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="present">Present</SelectItem>
                          <SelectItem value="absent">Absent</SelectItem>
                          <SelectItem value="late">Late</SelectItem>
                          <SelectItem value="excused">Excused</SelectItem>
                        </SelectContent>
                      </Select>
                    </TableCell>
                    <TableCell>
                      <Input
                        type="time"
                        value={student.late_arrival_time}
                        onChange={(e) =>
                          updateStudentStatus(student.id, "late_arrival_time", e.target.value)
                        }
                        className="w-32"
                        disabled={student.status !== "late"}
                      />
                    </TableCell>
                    <TableCell>
                      <Input
                        type="time"
                        value={student.early_departure_time}
                        onChange={(e) =>
                          updateStudentStatus(student.id, "early_departure_time", e.target.value)
                        }
                        className="w-32"
                      />
                    </TableCell>
                    <TableCell>
                      <Textarea
                        value={student.notes}
                        onChange={(e) =>
                          updateStudentStatus(student.id, "notes", e.target.value)
                        }
                        placeholder="Optional notes"
                        className="min-w-[200px]"
                        rows={1}
                      />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          <div className="flex justify-end">
            <Button onClick={saveAttendance} disabled={loading}>
              {loading ? "Saving..." : "Save Attendance"}
            </Button>
          </div>
        </>
      )}
    </div>
  );
};

export default AttendanceMarking;
