import { useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Download, GraduationCap, TrendingUp, Calendar, Award } from "lucide-react";
import { BarChart, Bar, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend } from "recharts";
import { useToast } from "@/hooks/use-toast";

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

  // Fetch test submissions
  const { data: testSubmissions = [] } = useQuery({
    queryKey: ['test-submissions-report'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('test_submissions')
        .select('*, tests(title, subject, class_id), students(full_name, student_id)')
        .eq('status', 'submitted');
      
      if (error) throw error;
      return data || [];
    }
  });

  // Fetch attendance data
  const { data: attendanceData = [] } = useQuery({
    queryKey: ['attendance-report'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('attendance_records')
        .select('*, students(full_name, student_id, grade)');
      
      if (error) throw error;
      return data || [];
    }
  });

  // Calculate metrics
  const avgPerformance = testSubmissions.length > 0
    ? Math.round(testSubmissions.reduce((sum, sub) => sum + (sub.percentage || 0), 0) / testSubmissions.length)
    : 0;

  const attendanceRate = attendanceData.length > 0
    ? Math.round((attendanceData.filter(a => a.status === 'present').length / attendanceData.length) * 100)
    : 0;

  // Performance by subject
  const performanceBySubject = testSubmissions.reduce((acc: any[], sub) => {
    const subject = sub.tests?.subject || 'Unknown';
    const existing = acc.find(item => item.subject === subject);
    if (existing) {
      existing.total += sub.percentage || 0;
      existing.count += 1;
      existing.avg = Math.round(existing.total / existing.count);
    } else {
      acc.push({
        subject,
        total: sub.percentage || 0,
        count: 1,
        avg: sub.percentage || 0
      });
    }
    return acc;
  }, []);

  const handleExport = (reportType: string) => {
    let csvContent = "";
    
    switch (reportType) {
      case 'performance':
        csvContent = "Student ID,Student Name,Test,Subject,Score,Percentage\n";
        testSubmissions.forEach(sub => {
          csvContent += `${sub.students?.student_id},${sub.students?.full_name},${sub.tests?.title},${sub.tests?.subject},${sub.obtained_marks},${sub.percentage}%\n`;
        });
        break;
      case 'attendance':
        csvContent = "Date,Student ID,Student Name,Grade,Status\n";
        attendanceData.forEach(record => {
          csvContent += `${new Date(record.attendance_date).toLocaleDateString()},${record.students?.student_id},${record.students?.full_name},${record.students?.grade},${record.status}\n`;
        });
        break;
      case 'subject':
        csvContent = "Subject,Average Score,Total Tests\n";
        performanceBySubject.forEach(item => {
          csvContent += `${item.subject},${item.avg}%,${item.count}\n`;
        });
        break;
    }

    const blob = new Blob([csvContent], { type: 'text/csv' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${reportType}-report-${new Date().toISOString().split('T')[0]}.csv`;
    a.click();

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
          <CardDescription>Filter academic reports by class and subject</CardDescription>
        </CardHeader>
        <CardContent className="flex gap-4">
          <Select value={selectedClass} onValueChange={setSelectedClass}>
            <SelectTrigger className="w-48">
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
            <SelectTrigger className="w-48">
              <SelectValue placeholder="Select subject" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Subjects</SelectItem>
              <SelectItem value="mathematics">Mathematics</SelectItem>
              <SelectItem value="science">Science</SelectItem>
              <SelectItem value="english">English</SelectItem>
              <SelectItem value="social_studies">Social Studies</SelectItem>
            </SelectContent>
          </Select>
        </CardContent>
      </Card>

      {/* Summary Cards */}
      <div className="grid md:grid-cols-3 gap-4">
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <Award className="w-5 h-5 text-blue-500" />
              Average Performance
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{avgPerformance}%</div>
            <p className="text-xs text-muted-foreground mt-1">Across all tests</p>
            <Button variant="outline" size="sm" className="mt-3" onClick={() => handleExport('performance')}>
              <Download className="w-4 h-4 mr-2" />
              Export
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <Calendar className="w-5 h-5 text-green-500" />
              Attendance Rate
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-green-600">{attendanceRate}%</div>
            <p className="text-xs text-muted-foreground mt-1">Overall attendance</p>
            <Button variant="outline" size="sm" className="mt-3" onClick={() => handleExport('attendance')}>
              <Download className="w-4 h-4 mr-2" />
              Export
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <GraduationCap className="w-5 h-5 text-purple-500" />
              Total Tests
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{testSubmissions.length}</div>
            <p className="text-xs text-muted-foreground mt-1">Submissions recorded</p>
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
              <Bar dataKey="avg" fill="hsl(var(--primary))" name="Average Score %" />
            </BarChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>

      {/* Top Performers */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle>Top Performing Students</CardTitle>
              <CardDescription>Based on recent test results</CardDescription>
            </div>
            <Button onClick={() => handleExport('performance')}>
              <Download className="w-4 h-4 mr-2" />
              Export Full Report
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          <div className="space-y-3">
            {testSubmissions
              .sort((a, b) => (b.percentage || 0) - (a.percentage || 0))
              .slice(0, 10)
              .map((sub, idx) => (
                <div key={sub.id} className="flex items-center justify-between p-3 rounded-lg bg-muted">
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-full bg-primary text-primary-foreground flex items-center justify-center font-bold">
                      {idx + 1}
                    </div>
                    <div>
                      <p className="font-medium">{sub.students?.full_name}</p>
                      <p className="text-sm text-muted-foreground">
                        {sub.students?.student_id} • {sub.tests?.title}
                      </p>
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="font-bold text-green-600">{sub.percentage}%</p>
                    <p className="text-xs text-muted-foreground">
                      {sub.obtained_marks} marks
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
