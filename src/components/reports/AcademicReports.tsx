import { downloadExcel } from "@/lib/safeSpreadsheet";
import { useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Download, GraduationCap, TrendingUp, Calendar, Award } from "lucide-react";
import { BarChart, Bar, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend } from "recharts";
import { useToast } from "@/hooks/use-toast";
import { allRows } from "@/lib/allRows";
import { ATTENDANCE_RULE, summariseAttendance } from "@/lib/attendance";
import { average, averageBySubject, loadMarkedResults } from "@/lib/testResults";

const AcademicReports = () => {
  const { toast } = useToast();
  const [selectedClass, setSelectedClass] = useState("all");
  const [selectedSubject, setSelectedSubject] = useState("all");

  // Fetch classes
  const { data: classes = [] } = useQuery({
    queryKey: ['classes'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('classes')
        .select('*')
        .order('name');
      
      if (error) throw error;
      return data || [];
    }
  });

  const { data: allResults = [] } = useQuery({
    queryKey: ['marked-results-report'],
    queryFn: () => loadMarkedResults(),
  });

  const { data: allAttendance = [] } = useQuery({
    queryKey: ['attendance-report'],
    queryFn: () => allRows((from, to) =>
      supabase.from('attendance_records').select('*, students(full_name, student_id, grade)')
        .order('attendance_date', { ascending: false }).order('id').range(from, to)),
  });

  const subjects = [...new Set(allResults.map(result => result.subject))].sort();
  const results = allResults.filter(result =>
    (selectedClass === "all" || result.classId === selectedClass) &&
    (selectedSubject === "all" || result.subject === selectedSubject));
  const attendanceData = allAttendance.filter(record => selectedClass === "all" || record.class_id === selectedClass);

  const avgPerformance = Math.round(average(results.map(result => result.percentage)) * 10) / 10;
  const attendanceRate = summariseAttendance(attendanceData).percentage;
  const performanceBySubject = averageBySubject(results);
  const topResults = [...results].sort((a, b) => b.percentage - a.percentage).slice(0, 10);

  const handleExport = async (reportType: string) => {
    const exportRows: unknown[][] = [];
    
    switch (reportType) {
      case 'performance':
        exportRows.push(["Student ID", "Student Name", "Test", "Subject", "Score", "Percentage"]);
        results.forEach(result => {
          exportRows.push([result.studentCode, result.studentName, result.title, result.subject, result.obtained, `${result.percentage.toFixed(1)}%`]);
        });
        break;
      case 'attendance':
        exportRows.push(["Date", "Student ID", "Student Name", "Grade", "Status"]);
        attendanceData.forEach(record => {
          exportRows.push([record.attendance_date, record.students?.student_id, record.students?.full_name, record.students?.grade, record.status]);
        });
        break;
      case 'subject':
        exportRows.push(["Subject", "Average Score", "Total Tests"]);
        performanceBySubject.forEach(item => {
          exportRows.push([item.subject, `${item.average}%`, item.count]);
        });
        break;
    }

    await downloadExcel(exportRows, `${reportType}-report-${new Date().toISOString().split('T')[0]}.xlsx`);

    toast({
      title: "Export complete",
      description: "Your academic report has been downloaded.",
    });
  };

  return (
    <div className="space-y-6">
      {/* Controls */}
      <Card>
        <CardHeader>
          <CardTitle>Report Filters</CardTitle>
          <CardDescription>The subject filter applies to test results only</CardDescription>
        </CardHeader>
        <CardContent className="flex gap-4">
          <Select value={selectedClass} onValueChange={setSelectedClass}>
            <SelectTrigger className="w-48" aria-label="Select class">
              <SelectValue placeholder="Select class" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Classes</SelectItem>
              {classes.map(cls => (
                <SelectItem key={cls.id} value={cls.id}>{cls.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select value={selectedSubject} onValueChange={setSelectedSubject}>
            <SelectTrigger className="w-48" aria-label="Select subject">
              <SelectValue placeholder="Select subject" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Subjects</SelectItem>
              {subjects.map(subject => (
                <SelectItem key={subject} value={subject}>{subject}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </CardContent>
      </Card>

      {/* Summary Cards */}
      <div className="grid md:grid-cols-3 gap-4">
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <Award className="w-5 h-5 text-blue-700" />
              Average Performance
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{avgPerformance}%</div>
            <p className="text-xs text-muted-foreground mt-1">Marked results only</p>
            <Button variant="outline" size="sm" className="mt-3" onClick={() => handleExport('performance')}>
              <Download className="w-4 h-4 mr-2" />
              Export
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <Calendar className="w-5 h-5 text-green-700" />
              Attendance Rate
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-green-700">{attendanceRate}%</div>
            <p className="text-xs text-muted-foreground mt-1">{ATTENDANCE_RULE}</p>
            <Button variant="outline" size="sm" className="mt-3" onClick={() => handleExport('attendance')}>
              <Download className="w-4 h-4 mr-2" />
              Export
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <GraduationCap className="w-5 h-5 text-primary" />
              Marked Results
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{results.length}</div>
            <p className="text-xs text-muted-foreground mt-1">Online and offline</p>
            <Button variant="outline" size="sm" className="mt-3" onClick={() => handleExport('subject')}>
              <Download className="w-4 h-4 mr-2" />
              Export
            </Button>
          </CardContent>
        </Card>
      </div>

      {/* Subject Performance Chart */}
      <Card>
        <CardHeader>
          <CardTitle>Performance by Subject</CardTitle>
          <CardDescription>Average scores across different subjects</CardDescription>
        </CardHeader>
        <CardContent>
          <ResponsiveContainer width="100%" height={300}>
            <BarChart data={performanceBySubject}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="subject" />
              <YAxis />
              <Tooltip />
              <Legend />
              <Bar dataKey="average" fill="hsl(var(--primary))" name="Average Score %" />
            </BarChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>

      {/* Top Performers */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle>Top Test Results</CardTitle>
              <CardDescription>The ten highest marked results in this selection</CardDescription>
            </div>
            <Button onClick={() => handleExport('performance')}>
              <Download className="w-4 h-4 mr-2" />
              Export Full Report
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          <div className="space-y-3">
            {topResults.map((sub, idx) => (
                <div key={sub.id} className="flex items-center justify-between p-3 rounded-lg bg-muted">
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-full bg-primary text-primary-foreground flex items-center justify-center font-bold">
                      {idx + 1}
                    </div>
                    <div>
                      <p className="font-medium">{sub.studentName}</p>
                      <p className="text-sm text-muted-foreground">
                        {sub.studentCode} • {sub.title}
                      </p>
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="font-bold text-green-700">{sub.percentage.toFixed(1)}%</p>
                    <p className="text-xs text-muted-foreground">
                      {sub.obtained}/{sub.total} marks
                    </p>
                  </div>
                </div>
              ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
};

export default AcademicReports;
