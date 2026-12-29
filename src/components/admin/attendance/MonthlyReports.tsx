import { downloadExcel } from "@/lib/safeSpreadsheet";
import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { format, subMonths } from "date-fns";
import { Download, Send } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { allRows } from "@/lib/allRows";
import { ATTENDANCE_RULE, attendanceByStudent, monthBounds } from "@/lib/attendance";
import { emailParents } from "@/lib/parentEmail";

type MonthlyReport = ReturnType<typeof attendanceByStudent>[number];

const MonthlyReports = () => {
  const [reports, setReports] = useState<MonthlyReport[]>([]);
  const [selectedMonth, setSelectedMonth] = useState("0");
  const [selectedClass, setSelectedClass] = useState<string>("all");
  const [classes, setClasses] = useState<any[]>([]);
  const [sendingTo, setSendingTo] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const { toast } = useToast();

  useEffect(() => {
    fetchClasses();
  }, []);

  useEffect(() => {
    fetchMonthlyReports();
  }, [selectedMonth, selectedClass]);

  const fetchClasses = async () => {
    try {
      const { data, error } = await supabase
        .from("classes")
        .select("id, name")
        .order("name");

      if (error) throw error;
      setClasses(data || []);
    } catch (error: any) {
      toast({
        title: "Error",
        description: error.message,
        variant: "destructive",
      });
    }
  };

  const fetchMonthlyReports = async () => {
    setLoading(true);
    try {
      const monthOffset = parseInt(selectedMonth);
      const targetDate = subMonths(new Date(), monthOffset);
      const { from: monthStart, to: monthEnd } = monthBounds(targetDate);

      const records = await allRows((from, to) => {
        let query = supabase.from("attendance_records")
          .select("student_id, status, students!inner(full_name, student_id)")
          .gte("attendance_date", monthStart).lte("attendance_date", monthEnd);
        if (selectedClass !== "all") query = query.eq("class_id", selectedClass);
        return query.order("id").range(from, to);
      });

      setReports(attendanceByStudent(records).sort((a, b) => a.studentName.localeCompare(b.studentName)));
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

  const sendReportToParent = async (report: MonthlyReport) => {
    setSendingTo(report.studentId);
    try {
      const monthName = format(subMonths(new Date(), parseInt(selectedMonth)), "MMMM yyyy");
      const { sent, failed } = await emailParents(report.studentId, `Attendance for ${monthName}: ${report.studentName}`, [
        `Here is the attendance of ${report.studentName} for ${monthName}.`,
        `Present: ${report.present}. Late: ${report.late}. Absent: ${report.absent}. Excused: ${report.excused}. Attendance: ${report.percentage}%.`,
        ATTENDANCE_RULE,
      ]);
      toast({
        title: "Report emailed",
        description: `Sent to ${sent} parent email address${sent === 1 ? "" : "es"} for ${report.studentName}${failed ? `. ${failed} could not be sent` : ""}.`,
      });
    } catch (error: any) {
      toast({
        title: "Report not sent",
        description: error.message,
        variant: "destructive",
      });
    } finally {
      setSendingTo(null);
    }
  };

  const exportToCSV = async () => {
    const monthOffset = parseInt(selectedMonth);
    const targetDate = subMonths(new Date(), monthOffset);
    const monthName = format(targetDate, "MMMM_yyyy");

    const headers = ["Student ID", "Name", "Total Days", "Present", "Absent", "Late", "Excused", "Attendance %"];
    const rows = reports.map((r) => [
      r.studentCode,
      r.studentName,
      r.total,
      r.present,
      r.absent,
      r.late,
      r.excused,
      `${r.percentage}%`,
    ]);

    await downloadExcel([headers, ...rows], `attendance_report_${monthName}.xlsx`);

    toast({
      title: "Export Successful",
      description: "Report has been downloaded as Excel",
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
        <div>
          <h2 className="text-2xl font-bold">Monthly Reports</h2>
          <p className="text-muted-foreground">Generate and send monthly attendance reports</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Select value={selectedMonth} onValueChange={setSelectedMonth}>
            <SelectTrigger className="w-full sm:w-[180px]" aria-label="Select month">
              <SelectValue placeholder="Select month" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="0">Current Month</SelectItem>
              <SelectItem value="1">Last Month</SelectItem>
              <SelectItem value="2">2 Months Ago</SelectItem>
              <SelectItem value="3">3 Months Ago</SelectItem>
            </SelectContent>
          </Select>
          <Select value={selectedClass} onValueChange={setSelectedClass}>
            <SelectTrigger className="w-full sm:w-[180px]" aria-label="Select class">
              <SelectValue placeholder="Select class" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Classes</SelectItem>
              {classes.map((cls) => (
                <SelectItem key={cls.id} value={cls.id}>
                  {cls.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button onClick={exportToCSV} variant="outline">
            <Download className="h-4 w-4 mr-2" />
            Export Excel
          </Button>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>
            {format(subMonths(new Date(), parseInt(selectedMonth)), "MMMM yyyy")} Report
          </CardTitle>
          <CardDescription>Detailed attendance report for the selected month. {ATTENDANCE_RULE}</CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Student ID</TableHead>
                <TableHead>Name</TableHead>
                <TableHead className="text-center">Total Days</TableHead>
                <TableHead className="text-center">Present</TableHead>
                <TableHead className="text-center">Absent</TableHead>
                <TableHead className="text-center">Late</TableHead>
                <TableHead className="text-center">Excused</TableHead>
                <TableHead className="text-center">Attendance %</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {reports.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={9} className="text-center py-8 text-muted-foreground">
                    No attendance records found for this period
                  </TableCell>
                </TableRow>
              ) : (
                reports.map((report) => (
                  <TableRow key={report.studentId}>
                    <TableCell className="font-mono text-sm">{report.studentCode}</TableCell>
                    <TableCell className="font-medium">{report.studentName}</TableCell>
                    <TableCell className="text-center">{report.total}</TableCell>
                    <TableCell className="text-center">
                      <span className="text-green-700 font-semibold">{report.present}</span>
                    </TableCell>
                    <TableCell className="text-center">
                      <span className="text-red-700 font-semibold">{report.absent}</span>
                    </TableCell>
                    <TableCell className="text-center">
                      <span className="text-yellow-800 font-semibold">{report.late}</span>
                    </TableCell>
                    <TableCell className="text-center">{report.excused}</TableCell>
                    <TableCell className="text-center">
                      <span
                        className={`text-lg font-bold ${
                          report.percentage >= 85
                            ? "text-green-700"
                            : report.percentage >= 75
                            ? "text-yellow-800"
                            : "text-red-700"
                        }`}
                      >
                        {report.percentage}%
                      </span>
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={sendingTo !== null}
                        onClick={() => sendReportToParent(report)}
                      >
                        <Send className="h-3 w-3 mr-1" />
                        {sendingTo === report.studentId ? "Sending..." : "Email Parent"}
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

export default MonthlyReports;
