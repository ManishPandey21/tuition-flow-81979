import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useToast } from "@/hooks/use-toast";
import { format, startOfMonth, endOfMonth, startOfWeek, endOfWeek } from "date-fns";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { CalendarIcon, Download } from "lucide-react";
import { cn } from "@/lib/utils";
import { DateRange } from "react-day-picker";

interface Class {
  id: string;
  name: string;
  grade: string;
  section: string;
}

interface AttendanceReport {
  student_id: string;
  student_name: string;
  student_number: string;
  total_days: number;
  present: number;
  absent: number;
  late: number;
  excused: number;
  attendance_percentage: number;
}

const AttendanceReports = () => {
  const [classes, setClasses] = useState<Class[]>([]);
  const [selectedClass, setSelectedClass] = useState("");
  const [reportType, setReportType] = useState("monthly");
  const [dateRange, setDateRange] = useState<DateRange | undefined>();
  const [reportData, setReportData] = useState<AttendanceReport[]>([]);
  const [loading, setLoading] = useState(false);
  const { toast } = useToast();

  useEffect(() => {
    fetchClasses();
    // Set default date range to current month
    const today = new Date();
    setDateRange({
      from: startOfMonth(today),
      to: endOfMonth(today),
    });
  }, []);

  useEffect(() => {
    if (reportType === "weekly") {
      const today = new Date();
      setDateRange({
        from: startOfWeek(today),
        to: endOfWeek(today),
      });
    } else if (reportType === "monthly") {
      const today = new Date();
      setDateRange({
        from: startOfMonth(today),
        to: endOfMonth(today),
      });
    }
  }, [reportType]);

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

  const generateReport = async () => {
    if (!selectedClass || !dateRange?.from || !dateRange?.to) {
      toast({
        title: "Error",
        description: "Please select a class and date range",
        variant: "destructive",
      });
      return;
    }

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
        .gte("attendance_date", format(dateRange.from, "yyyy-MM-dd"))
        .lte("attendance_date", format(dateRange.to, "yyyy-MM-dd"))
        .in("student_id", studentIds);

      if (attendanceError) throw attendanceError;

      const report: AttendanceReport[] = studentData.map(sc => {
        const student = sc.students as any;
        const studentAttendance = attendanceData?.filter(a => a.student_id === student.id) || [];
        
        const total = studentAttendance.length;
        const present = studentAttendance.filter(a => a.status === "present" || a.status === "late").length;
        const absent = studentAttendance.filter(a => a.status === "absent").length;
        const late = studentAttendance.filter(a => a.status === "late").length;
        const excused = studentAttendance.filter(a => a.status === "excused").length;
        const percentage = total > 0 ? (present / total) * 100 : 0;

        return {
          student_id: student.id,
          student_name: student.full_name,
          student_number: student.student_id,
          total_days: total,
          present,
          absent,
          late,
          excused,
          attendance_percentage: Math.round(percentage * 10) / 10,
        };
      });

      setReportData(report);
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

  const exportToCSV = () => {
    if (reportData.length === 0) return;

    const headers = ["Student ID", "Student Name", "Total Days", "Present", "Absent", "Late", "Excused", "Attendance %"];
    const csvContent = [
      headers.join(","),
      ...reportData.map(row =>
        [
          row.student_number,
          row.student_name,
          row.total_days,
          row.present,
          row.absent,
          row.late,
          row.excused,
          row.attendance_percentage,
        ].join(",")
      ),
    ].join("\n");

    const blob = new Blob([csvContent], { type: "text/csv" });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `attendance_report_${format(new Date(), "yyyy-MM-dd")}.csv`;
    a.click();
    window.URL.revokeObjectURL(url);

    toast({
      title: "Success",
      description: "Report exported successfully",
    });
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="space-y-2">
          <Label>Class</Label>
          <Select value={selectedClass} onValueChange={setSelectedClass}>
            <SelectTrigger>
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
          <Label>Report Type</Label>
          <Select value={reportType} onValueChange={setReportType}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="daily">Daily</SelectItem>
              <SelectItem value="weekly">Weekly</SelectItem>
              <SelectItem value="monthly">Monthly</SelectItem>
              <SelectItem value="custom">Custom Range</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-2">
          <Label>Date Range</Label>
          <Popover>
            <PopoverTrigger asChild>
              <Button
                variant="outline"
                className={cn(
                  "w-full justify-start text-left font-normal",
                  !dateRange && "text-muted-foreground"
                )}
              >
                <CalendarIcon className="mr-2 h-4 w-4" />
                {dateRange?.from ? (
                  dateRange.to ? (
                    <>
                      {format(dateRange.from, "LLL dd, y")} -{" "}
                      {format(dateRange.to, "LLL dd, y")}
                    </>
                  ) : (
                    format(dateRange.from, "LLL dd, y")
                  )
                ) : (
                  <span>Pick a date</span>
                )}
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-auto p-0" align="start">
              <Calendar
                initialFocus
                mode="range"
                defaultMonth={dateRange?.from}
                selected={dateRange}
                onSelect={setDateRange}
                numberOfMonths={2}
              />
            </PopoverContent>
          </Popover>
        </div>
      </div>

      <div className="flex gap-2">
        <Button onClick={generateReport} disabled={loading}>
          {loading ? "Generating..." : "Generate Report"}
        </Button>
        {reportData.length > 0 && (
          <Button onClick={exportToCSV} variant="outline">
            <Download className="mr-2 h-4 w-4" />
            Export CSV
          </Button>
        )}
      </div>

      {reportData.length > 0 && (
        <div className="border rounded-lg overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Student ID</TableHead>
                <TableHead>Name</TableHead>
                <TableHead className="text-right">Total Days</TableHead>
                <TableHead className="text-right">Present</TableHead>
                <TableHead className="text-right">Absent</TableHead>
                <TableHead className="text-right">Late</TableHead>
                <TableHead className="text-right">Excused</TableHead>
                <TableHead className="text-right">Attendance %</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {reportData.map((row) => (
                <TableRow key={row.student_id}>
                  <TableCell className="font-medium">{row.student_number}</TableCell>
                  <TableCell>{row.student_name}</TableCell>
                  <TableCell className="text-right">{row.total_days}</TableCell>
                  <TableCell className="text-right">{row.present}</TableCell>
                  <TableCell className="text-right">{row.absent}</TableCell>
                  <TableCell className="text-right">{row.late}</TableCell>
                  <TableCell className="text-right">{row.excused}</TableCell>
                  <TableCell className="text-right">
                    <span
                      className={cn(
                        "font-semibold",
                        row.attendance_percentage >= 75
                          ? "text-green-600"
                          : row.attendance_percentage >= 50
                          ? "text-yellow-600"
                          : "text-red-600"
                      )}
                    >
                      {row.attendance_percentage}%
                    </span>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
};

export default AttendanceReports;
