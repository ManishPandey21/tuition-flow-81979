import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { format, startOfMonth, endOfMonth, subMonths } from "date-fns";
import { Download, FileText, Send } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

interface MonthlyReport {
  studentId: string;
  studentName: string;
  studentCode: string;
  totalDays: number;
  presentDays: number;
  absentDays: number;
  lateDays: number;
  percentage: number;
}

const MonthlyReports = () => {
  const [reports, setReports] = useState<MonthlyReport[]>([]);
  const [selectedMonth, setSelectedMonth] = useState("0");
  const [selectedClass, setSelectedClass] = useState<string>("all");
  const [classes, setClasses] = useState<any[]>([]);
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
      const monthStart = format(startOfMonth(targetDate), "yyyy-MM-dd");
      const monthEnd = format(endOfMonth(targetDate), "yyyy-MM-dd");

      let query = supabase
        .from("attendance_records")
        .select(`
          student_id,
          status,
          students!inner(
            id,
            full_name,
            student_id
          )
        `)
        .gte("attendance_date", monthStart)
        .lte("attendance_date", monthEnd);

      if (selectedClass !== "all") {
        query = query.eq("class_id", selectedClass);
      }

      const { data: records, error } = await query;

      if (error) throw error;

      const studentMap = new Map<string, any>();
      records?.forEach((record: any) => {
        const studentId = record.student_id;
        if (!studentMap.has(studentId)) {
          studentMap.set(studentId, {
            studentId,
            studentName: record.students.full_name,
            studentCode: record.students.student_id,
            totalDays: 0,
            presentDays: 0,
            absentDays: 0,
            lateDays: 0,
          });
        }
        const stats = studentMap.get(studentId);
        stats.totalDays++;
        if (record.status === "present") stats.presentDays++;
        else if (record.status === "absent") stats.absentDays++;
        else if (record.status === "late") stats.lateDays++;
      });

      const reportsData: MonthlyReport[] = Array.from(studentMap.values()).map((stats) => ({
        ...stats,
        percentage:
          stats.totalDays > 0
            ? Math.round(((stats.presentDays + stats.lateDays) / stats.totalDays) * 100)
            : 0,
      }));

      setReports(reportsData);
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

  const sendReportToParent = async (studentId: string, studentName: string) => {
    try {
      const { data: student } = await supabase
        .from("students")
        .select("user_id")
        .eq("id", studentId)
        .single();

      if (student?.user_id) {
        const monthOffset = parseInt(selectedMonth);
        const targetDate = subMonths(new Date(), monthOffset);
        const monthName = format(targetDate, "MMMM yyyy");

        await supabase.from("notifications").insert({
          user_id: student.user_id,
          type: "monthly_report",
          title: `Monthly Attendance Report - ${monthName}`,
          message: `The attendance report for ${studentName} for ${monthName} is now available. Please check the dashboard for details.`,
          metadata: {
            student_id: studentId,
            report_month: monthName,
          },
        });

        toast({
          title: "Report Sent",
          description: `Monthly report sent to parent of ${studentName}`,
        });
      }
    } catch (error: any) {
      toast({
        title: "Error",
        description: error.message,
        variant: "destructive",
      });
    }
  };

  const exportToCSV = () => {
    const monthOffset = parseInt(selectedMonth);
    const targetDate = subMonths(new Date(), monthOffset);
    const monthName = format(targetDate, "MMMM_yyyy");

    const headers = ["Student ID", "Name", "Total Days", "Present", "Absent", "Late", "Attendance %"];
    const rows = reports.map((r) => [
      r.studentCode,
      r.studentName,
      r.totalDays,
      r.presentDays,
      r.absentDays,
      r.lateDays,
      `${r.percentage}%`,
    ]);

    const csvContent =
      "data:text/csv;charset=utf-8," +
      [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");

    const link = document.createElement("a");
    link.setAttribute("href", encodeURI(csvContent));
    link.setAttribute("download", `attendance_report_${monthName}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    toast({
      title: "Export Successful",
      description: "Report has been downloaded as CSV",
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h2 className="text-2xl font-bold">Monthly Reports</h2>
          <p className="text-muted-foreground">Generate and send monthly attendance reports</p>
        </div>
        <div className="flex gap-2">
          <Select value={selectedMonth} onValueChange={setSelectedMonth}>
            <SelectTrigger className="w-[180px]">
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
            <SelectTrigger className="w-[180px]">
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
            Export CSV
          </Button>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>
            {format(subMonths(new Date(), parseInt(selectedMonth)), "MMMM yyyy")} Report
          </CardTitle>
          <CardDescription>Detailed attendance report for the selected month</CardDescription>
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
                <TableHead className="text-center">Attendance %</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {reports.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={8} className="text-center py-8 text-muted-foreground">
                    No attendance records found for this period
                  </TableCell>
                </TableRow>
              ) : (
                reports.map((report) => (
                  <TableRow key={report.studentId}>
                    <TableCell className="font-mono text-sm">{report.studentCode}</TableCell>
                    <TableCell className="font-medium">{report.studentName}</TableCell>
                    <TableCell className="text-center">{report.totalDays}</TableCell>
                    <TableCell className="text-center">
                      <span className="text-green-600 font-semibold">{report.presentDays}</span>
                    </TableCell>
                    <TableCell className="text-center">
                      <span className="text-red-600 font-semibold">{report.absentDays}</span>
                    </TableCell>
                    <TableCell className="text-center">
                      <span className="text-yellow-600 font-semibold">{report.lateDays}</span>
                    </TableCell>
                    <TableCell className="text-center">
                      <span
                        className={`text-lg font-bold ${
                          report.percentage >= 85
                            ? "text-green-600"
                            : report.percentage >= 75
                            ? "text-yellow-600"
                            : "text-red-600"
                        }`}
                      >
                        {report.percentage}%
                      </span>
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => sendReportToParent(report.studentId, report.studentName)}
                      >
                        <Send className="h-3 w-3 mr-1" />
                        Send to Parent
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
