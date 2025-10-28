import { useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Download, Users, TrendingUp, UserCheck, GraduationCap } from "lucide-react";
import { BarChart, Bar, LineChart, Line, PieChart, Pie, Cell, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend } from "recharts";
import { useToast } from "@/hooks/use-toast";

const AdministrativeReports = () => {
  const { toast } = useToast();

  // Fetch enrollment data
  const { data: enrollmentData = [] } = useQuery({
    queryKey: ['enrollment-report'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('students')
        .select('*')
        .order('created_at', { ascending: false });
      
      if (error) throw error;
      return data || [];
    }
  });

  // Fetch teacher data
  const { data: teacherData = [] } = useQuery({
    queryKey: ['teacher-report'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('teachers')
        .select('*');
      
      if (error) throw error;
      return data || [];
    }
  });

  // Fetch classes
  const { data: classData = [] } = useQuery({
    queryKey: ['class-report'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('classes')
        .select('*, student_classes(count)');
      
      if (error) throw error;
      return data || [];
    }
  });

  // Calculate metrics
  const activeStudents = enrollmentData.filter(s => s.enrollment_status === 'active').length;
  const totalTeachers = teacherData.length;
  const totalClasses = classData.length;

  // Enrollment by grade
  const enrollmentByGrade = enrollmentData.reduce((acc: any[], student) => {
    const grade = student.grade || 'Unknown';
    const existing = acc.find(item => item.grade === grade);
    if (existing) {
      existing.count += 1;
    } else {
      acc.push({ grade, count: 1 });
    }
    return acc;
  }, []);

  // Enrollment trend by month
  const enrollmentTrend = enrollmentData.reduce((acc: any[], student) => {
    const month = new Date(student.created_at).toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
    const existing = acc.find(item => item.month === month);
    if (existing) {
      existing.count += 1;
    } else {
      acc.push({ month, count: 1 });
    }
    return acc;
  }, []).slice(-6);

  const COLORS = ['hsl(var(--chart-1))', 'hsl(var(--chart-2))', 'hsl(var(--chart-3))', 'hsl(var(--chart-4))', 'hsl(var(--chart-5))'];

  const handleExport = (reportType: string) => {
    let csvContent = "";
    
    switch (reportType) {
      case 'enrollment':
        csvContent = "Student ID,Name,Grade,Enrollment Date,Status\n";
        enrollmentData.forEach(student => {
          csvContent += `${student.student_id},${student.full_name},${student.grade},${new Date(student.created_at).toLocaleDateString()},${student.enrollment_status}\n`;
        });
        break;
      case 'teachers':
        csvContent = "Name,Email,Phone,Joined Date\n";
        teacherData.forEach(teacher => {
          csvContent += `${teacher.full_name},${teacher.email},${teacher.phone || 'N/A'},${new Date(teacher.created_at).toLocaleDateString()}\n`;
        });
        break;
      case 'classes':
        csvContent = "Class Name,Grade,Section,Academic Year,Students\n";
        classData.forEach(cls => {
          csvContent += `${cls.name},${cls.grade},${cls.section},${cls.academic_year},${cls.student_classes?.length || 0}\n`;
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
      description: "Your administrative report has been downloaded.",
    });
  };

  return (
    <div className="space-y-6">
      {/* Summary Cards */}
      <div className="grid md:grid-cols-4 gap-4">
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <GraduationCap className="w-5 h-5 text-blue-500" />
              Active Students
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{activeStudents}</div>
            <p className="text-xs text-muted-foreground mt-1">Currently enrolled</p>
            <Button variant="outline" size="sm" className="mt-3" onClick={() => handleExport('enrollment')}>
              <Download className="w-4 h-4 mr-2" />
              Export
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <Users className="w-5 h-5 text-purple-500" />
              Total Teachers
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{totalTeachers}</div>
            <p className="text-xs text-muted-foreground mt-1">Teaching staff</p>
            <Button variant="outline" size="sm" className="mt-3" onClick={() => handleExport('teachers')}>
              <Download className="w-4 h-4 mr-2" />
              Export
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <UserCheck className="w-5 h-5 text-green-500" />
              Total Classes
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{totalClasses}</div>
            <p className="text-xs text-muted-foreground mt-1">Active classes</p>
            <Button variant="outline" size="sm" className="mt-3" onClick={() => handleExport('classes')}>
              <Download className="w-4 h-4 mr-2" />
              Export
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <TrendingUp className="w-5 h-5 text-orange-500" />
              Enrollment Growth
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">+{enrollmentTrend[enrollmentTrend.length - 1]?.count || 0}</div>
            <p className="text-xs text-muted-foreground mt-1">This month</p>
          </CardContent>
        </Card>
      </div>

      {/* Charts */}
      <div className="grid md:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle>Enrollment by Grade</CardTitle>
            <CardDescription>Student distribution across grades</CardDescription>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={300}>
              <PieChart>
                <Pie
                  data={enrollmentByGrade}
                  cx="50%"
                  cy="50%"
                  labelLine={false}
                  label={({ grade, percent }) => `${grade}: ${(percent * 100).toFixed(0)}%`}
                  outerRadius={80}
                  fill="#8884d8"
                  dataKey="count"
                >
                  {enrollmentByGrade.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Enrollment Trend</CardTitle>
            <CardDescription>New enrollments over time</CardDescription>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={300}>
              <LineChart data={enrollmentTrend}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="month" />
                <YAxis />
                <Tooltip />
                <Legend />
                <Line type="monotone" dataKey="count" stroke="hsl(var(--primary))" name="New Students" />
              </LineChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      {/* Detailed Tables */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle>Recent Enrollments</CardTitle>
              <CardDescription>Latest student registrations</CardDescription>
            </div>
            <Button onClick={() => handleExport('enrollment')}>
              <Download className="w-4 h-4 mr-2" />
              Export Full List
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          <div className="space-y-3">
            {enrollmentData.slice(0, 10).map(student => (
              <div key={student.id} className="flex items-center justify-between p-3 rounded-lg bg-muted">
                <div>
                  <p className="font-medium">{student.full_name}</p>
                  <p className="text-sm text-muted-foreground">
                    {student.student_id} • Grade {student.grade}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-sm font-medium">{student.enrollment_status}</p>
                  <p className="text-xs text-muted-foreground">
                    {new Date(student.created_at).toLocaleDateString()}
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

export default AdministrativeReports;
