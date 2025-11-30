import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { User } from "@supabase/supabase-js";
import DashboardLayout from "@/components/dashboard/DashboardLayout";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Users, BookOpen, GraduationCap, BarChart3, DollarSign, TrendingUp, AlertCircle, CheckCircle, Calendar, FileText, Settings, UserCog, Download, Bell, Mail } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useQuery } from "@tanstack/react-query";
import { ensureUserRole } from "@/lib/auth/ensureUserRole";
import { BarChart, Bar, LineChart, Line, PieChart, Pie, Cell, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend } from "recharts";
import { toast } from "sonner";
import * as XLSX from 'xlsx';

const AdminDashboard = () => {
  const navigate = useNavigate();
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const checkAuth = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      
      if (!session) {
        navigate("/auth?role=admin");
        return;
      }
      
      await ensureUserRole(session.user, "admin");
      setUser(session.user);
      setIsLoading(false);
    };

    checkAuth();

    const { data: { subscription } } = supabase.auth.onAuthStateChange(async (event, session) => {
      if (!session) {
        navigate("/auth?role=admin");
      } else {
        await ensureUserRole(session.user, "admin");
        setUser(session.user);
      }
    });

    return () => subscription.unsubscribe();
  }, [navigate]);

  // Fetch total students
  const { data: totalStudents = 0 } = useQuery({
    queryKey: ['total-students'],
    queryFn: async () => {
      const { count, error } = await supabase
        .from('students')
        .select('*', { count: 'exact', head: true })
        .eq('enrollment_status', 'active');
      
      if (error) throw error;
      return count || 0;
    },
    enabled: !!user
  });

  // Fetch total teachers
  const { data: totalTeachers = 0 } = useQuery({
    queryKey: ['total-teachers'],
    queryFn: async () => {
      const { count, error } = await supabase
        .from('teachers')
        .select('*', { count: 'exact', head: true });
      
      if (error) throw error;
      return count || 0;
    },
    enabled: !!user
  });

  // Fetch total classes
  const { data: totalClasses = 0 } = useQuery({
    queryKey: ['total-classes'],
    queryFn: async () => {
      const { count, error } = await supabase
        .from('classes')
        .select('*', { count: 'exact', head: true });
      
      if (error) throw error;
      return count || 0;
    },
    enabled: !!user
  });

  // Fetch financial data
  const { data: financialData } = useQuery({
    queryKey: ['financial-data'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('fee_payments')
        .select('amount, payment_date');
      
      if (error) throw error;
      
      const totalRevenue = data?.reduce((sum, payment) => sum + Number(payment.amount), 0) || 0;
      const thisMonth = data?.filter(payment => {
        const paymentDate = new Date(payment.payment_date);
        const now = new Date();
        return paymentDate.getMonth() === now.getMonth() && paymentDate.getFullYear() === now.getFullYear();
      }).reduce((sum, payment) => sum + Number(payment.amount), 0) || 0;
      
      return { totalRevenue, thisMonth };
    },
    enabled: !!user
  });

  // Fetch fee defaulters count
  const { data: defaultersCount = 0 } = useQuery({
    queryKey: ['defaulters-count'],
    queryFn: async () => {
      const { data: studentFees, error } = await supabase
        .from('student_fees')
        .select('id, final_amount, student_id, fee_payments(amount)');
      
      if (error) throw error;
      
      const defaulters = studentFees?.filter(fee => {
        const totalPaid = fee.fee_payments?.reduce((sum: number, payment: any) => sum + Number(payment.amount), 0) || 0;
        return totalPaid < Number(fee.final_amount);
      }).length || 0;
      
      return defaulters;
    },
    enabled: !!user
  });

  // Fetch attendance statistics
  const { data: attendanceStats } = useQuery({
    queryKey: ['attendance-stats'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('attendance_records')
        .select('status');
      
      if (error) throw error;
      
      const total = data?.length || 0;
      const present = data?.filter(record => record.status === 'present').length || 0;
      const percentage = total > 0 ? Math.round((present / total) * 100) : 0;
      
      return { total, present, percentage };
    },
    enabled: !!user
  });

  // Fetch recent enrollments
  const { data: recentEnrollments = [] } = useQuery({
    queryKey: ['recent-enrollments'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('students')
        .select('id, full_name, grade, created_at')
        .order('created_at', { ascending: false })
        .limit(5);
      
      if (error) throw error;
      return data || [];
    },
    enabled: !!user
  });

  // Fetch enrollment trend data
  const { data: enrollmentTrend = [] } = useQuery({
    queryKey: ['enrollment-trend'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('students')
        .select('created_at, grade');
      
      if (error) throw error;
      
      // Group by month
      const monthMap = new Map();
      data?.forEach(student => {
        const date = new Date(student.created_at);
        const monthKey = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
        monthMap.set(monthKey, (monthMap.get(monthKey) || 0) + 1);
      });
      
      return Array.from(monthMap.entries())
        .sort()
        .slice(-6)
        .map(([month, count]) => ({ month, count }));
    },
    enabled: !!user
  });

  // Fetch grade distribution
  const { data: gradeDistribution = [] } = useQuery({
    queryKey: ['grade-distribution'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('students')
        .select('grade')
        .eq('enrollment_status', 'active');
      
      if (error) throw error;
      
      const gradeMap = new Map();
      data?.forEach(student => {
        const grade = student.grade || 'Unknown';
        gradeMap.set(grade, (gradeMap.get(grade) || 0) + 1);
      });
      
      return Array.from(gradeMap.entries()).map(([grade, count]) => ({ grade, count }));
    },
    enabled: !!user
  });

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin w-8 h-8 border-4 border-primary border-t-transparent rounded-full"></div>
      </div>
    );
  }

  const stats = [
    {
      title: "Total Students",
      value: totalStudents.toString(),
      icon: GraduationCap,
      description: "Active enrollments",
      color: "from-blue-500 to-indigo-600",
    },
    {
      title: "Total Teachers",
      value: totalTeachers.toString(),
      icon: Users,
      description: "Teaching staff",
      color: "from-purple-500 to-pink-600",
    },
    {
      title: "Total Classes",
      value: totalClasses.toString(),
      icon: BookOpen,
      description: "Active classes",
      color: "from-green-500 to-teal-600",
    },
    {
      title: "Monthly Revenue",
      value: `₹${(financialData?.thisMonth || 0).toLocaleString()}`,
      icon: DollarSign,
      description: "This month",
      color: "from-orange-500 to-red-600",
    },
  ];

  const quickActions = [
    {
      title: "Student Management",
      description: "Add, edit, and manage students",
      icon: GraduationCap,
      route: "/admin/students",
      color: "from-blue-500 to-indigo-600"
    },
    {
      title: "User Management",
      description: "Manage users and permissions",
      icon: UserCog,
      route: "/admin/users",
      color: "from-purple-500 to-pink-600"
    },
    {
      title: "Attendance",
      description: "Track and manage attendance",
      icon: Calendar,
      route: "/admin/attendance",
      color: "from-green-500 to-teal-600"
    },
    {
      title: "Fee Management",
      description: "Payments and collections",
      icon: DollarSign,
      route: "/admin/fees",
      color: "from-orange-500 to-red-600"
    },
    {
      title: "Test Management",
      description: "Create and manage tests",
      icon: FileText,
      route: "/admin/tests",
      color: "from-cyan-500 to-blue-600"
    },
    {
      title: "Email Communications",
      description: "Send bulk emails to parents & students",
      icon: Mail,
      route: "/admin/emails",
      color: "from-violet-500 to-purple-600"
    },
    {
      title: "Settings",
      description: "System configuration",
      icon: Settings,
      route: "/admin/settings",
      color: "from-pink-500 to-rose-600"
    }
  ];

  const COLORS = ['hsl(var(--chart-1))', 'hsl(var(--chart-2))', 'hsl(var(--chart-3))', 'hsl(var(--chart-4))', 'hsl(var(--chart-5))'];

  // Export handlers
  const handleExportPayments = async () => {
    try {
      toast.loading("Preparing payment report...");
      
      const { data, error } = await supabase
        .from('fee_payments')
        .select(`
          *,
          students:student_id (full_name, student_id, email, phone, grade),
          student_fees:student_fee_id (
            fee_structures:fee_structure_id (name)
          )
        `)
        .order('payment_date', { ascending: false });

      if (error) throw error;

      const exportData = data?.map(payment => ({
        'Transaction ID': payment.transaction_id || 'N/A',
        'Student ID': (payment.students as any)?.student_id || 'N/A',
        'Student Name': (payment.students as any)?.full_name || 'N/A',
        'Grade': (payment.students as any)?.grade || 'N/A',
        'Fee Type': (payment.student_fees as any)?.fee_structures?.name || 'N/A',
        'Amount': payment.amount,
        'Late Fee': payment.late_fee || 0,
        'Payment Method': payment.payment_method || 'N/A',
        'Payment Date': new Date(payment.payment_date).toLocaleDateString(),
        'Notes': payment.notes || ''
      })) || [];

      const ws = XLSX.utils.json_to_sheet(exportData);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, "Payment Reports");
      XLSX.writeFile(wb, `Payment_Report_${new Date().toISOString().split('T')[0]}.xlsx`);
      
      toast.dismiss();
      toast.success("Payment report exported successfully!");
    } catch (error) {
      toast.dismiss();
      toast.error("Failed to export payment report");
      console.error('Export error:', error);
    }
  };

  const handleExportAttendance = async () => {
    try {
      toast.loading("Preparing attendance data...");
      
      const { data, error } = await supabase
        .from('attendance_records')
        .select(`
          *,
          students:student_id (full_name, student_id, grade),
          classes:class_id (name, grade)
        `)
        .order('attendance_date', { ascending: false });

      if (error) throw error;

      const exportData = data?.map(record => ({
        'Date': new Date(record.attendance_date).toLocaleDateString(),
        'Student ID': (record.students as any)?.student_id || 'N/A',
        'Student Name': (record.students as any)?.full_name || 'N/A',
        'Grade': (record.students as any)?.grade || 'N/A',
        'Class': (record.classes as any)?.name || 'N/A',
        'Status': record.status,
        'Late Arrival': record.late_arrival_time || '',
        'Early Departure': record.early_departure_time || '',
        'Notes': record.notes || ''
      })) || [];

      const ws = XLSX.utils.json_to_sheet(exportData);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, "Attendance Data");
      XLSX.writeFile(wb, `Attendance_Data_${new Date().toISOString().split('T')[0]}.xlsx`);
      
      toast.dismiss();
      toast.success("Attendance data exported successfully!");
    } catch (error) {
      toast.dismiss();
      toast.error("Failed to export attendance data");
      console.error('Export error:', error);
    }
  };

  const handleExportStudents = async () => {
    try {
      toast.loading("Preparing student records...");
      
      const { data, error } = await supabase
        .from('students')
        .select(`
          *,
          student_classes (
            classes:class_id (name, grade, section)
          )
        `)
        .order('created_at', { ascending: false });

      if (error) throw error;

      const exportData = data?.map(student => ({
        'Student ID': student.student_id || 'N/A',
        'Full Name': student.full_name,
        'Email': student.email,
        'Phone': student.phone || '',
        'Grade': student.grade || '',
        'Board': student.board || '',
        'Date of Birth': student.date_of_birth ? new Date(student.date_of_birth).toLocaleDateString() : '',
        'Address': student.address || '',
        'Enrollment Status': student.enrollment_status || 'active',
        'Enrolled Date': new Date(student.created_at).toLocaleDateString(),
        'Current Class': (student.student_classes as any)?.[0]?.classes?.name || 'Not Assigned'
      })) || [];

      const ws = XLSX.utils.json_to_sheet(exportData);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, "Student Records");
      XLSX.writeFile(wb, `Student_Records_${new Date().toISOString().split('T')[0]}.xlsx`);
      
      toast.dismiss();
      toast.success("Student records exported successfully!");
    } catch (error) {
      toast.dismiss();
      toast.error("Failed to export student records");
      console.error('Export error:', error);
    }
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-screen">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
      </div>
    );
  }

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    const now = new Date();
    const diffTime = Math.abs(now.getTime() - date.getTime());
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    
    if (diffDays === 0) return 'Today';
    if (diffDays === 1) return 'Yesterday';
    if (diffDays < 7) return `${diffDays} days ago`;
    return date.toLocaleDateString();
  };

  return (
    <DashboardLayout role="admin" user={user}>
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-3xl font-bold text-foreground">Admin Dashboard</h2>
            <p className="text-muted-foreground mt-1">Institute overview and management</p>
          </div>
          <Button onClick={() => navigate("/announcements")}>
            <Bell className="w-4 h-4 mr-2" />
            Announcements
          </Button>
        </div>

        {/* Stats Overview */}
        <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6">
          {stats.map((stat) => {
            const Icon = stat.icon;
            return (
              <Card key={stat.title} className="shadow-soft hover:shadow-medium transition-smooth">
                <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
                  <CardTitle className="text-sm font-medium text-muted-foreground">
                    {stat.title}
                  </CardTitle>
                  <div className={`w-10 h-10 rounded-lg bg-gradient-to-br ${stat.color} flex items-center justify-center`}>
                    <Icon className="w-5 h-5 text-white" />
                  </div>
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold text-foreground">{stat.value}</div>
                  <p className="text-xs text-muted-foreground mt-1">{stat.description}</p>
                </CardContent>
              </Card>
            );
          })}
        </div>

        {/* Key Alerts */}
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
          <Card className="shadow-soft border-l-4 border-l-orange-500">
            <CardHeader className="pb-3">
              <CardTitle className="text-base flex items-center gap-2">
                <AlertCircle className="w-5 h-5 text-orange-500" />
                Fee Defaulters
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-2xl font-bold text-foreground">{defaultersCount}</div>
                  <p className="text-xs text-muted-foreground mt-1">Students with pending fees</p>
                </div>
                <Button variant="outline" size="sm" onClick={() => navigate("/admin/fees")}>
                  View
                </Button>
              </div>
            </CardContent>
          </Card>

          <Card className="shadow-soft border-l-4 border-l-green-500">
            <CardHeader className="pb-3">
              <CardTitle className="text-base flex items-center gap-2">
                <CheckCircle className="w-5 h-5 text-green-500" />
                Attendance Rate
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-2xl font-bold text-foreground">{attendanceStats?.percentage || 0}%</div>
                  <p className="text-xs text-muted-foreground mt-1">Overall attendance</p>
                </div>
                <Button variant="outline" size="sm" onClick={() => navigate("/admin/attendance")}>
                  View
                </Button>
              </div>
            </CardContent>
          </Card>

          <Card className="shadow-soft border-l-4 border-l-blue-500">
            <CardHeader className="pb-3">
              <CardTitle className="text-base flex items-center gap-2">
                <TrendingUp className="w-5 h-5 text-blue-500" />
                Total Revenue
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-2xl font-bold text-foreground">₹{(financialData?.totalRevenue || 0).toLocaleString()}</div>
                  <p className="text-xs text-muted-foreground mt-1">All time collections</p>
                </div>
                <Button variant="outline" size="sm" onClick={() => navigate("/admin/fees")}>
                  View
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Quick Actions */}
        <Card className="shadow-soft">
          <CardHeader>
            <CardTitle>Quick Actions</CardTitle>
            <CardDescription>Frequently used management tools</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
              {quickActions.map((action) => {
                const Icon = action.icon;
                return (
                  <button
                    key={action.title}
                    onClick={() => navigate(action.route)}
                    className="flex items-start gap-3 p-4 rounded-lg bg-muted hover:bg-secondary transition-smooth text-left"
                  >
                    <div className={`w-10 h-10 rounded-lg bg-gradient-to-br ${action.color} flex items-center justify-center flex-shrink-0`}>
                      <Icon className="w-5 h-5 text-white" />
                    </div>
                    <div>
                      <h4 className="font-semibold text-foreground">{action.title}</h4>
                      <p className="text-sm text-muted-foreground mt-1">{action.description}</p>
                    </div>
                  </button>
                );
              })}
            </div>
          </CardContent>
        </Card>

        <div className="grid md:grid-cols-2 gap-6">
          {/* Enrollment Trend */}
          <Card className="shadow-soft">
            <CardHeader>
              <CardTitle>Enrollment Trend</CardTitle>
              <CardDescription>Last 6 months</CardDescription>
            </CardHeader>
            <CardContent>
              {enrollmentTrend.length === 0 ? (
                <p className="text-sm text-muted-foreground">No enrollment data available</p>
              ) : (
                <ResponsiveContainer width="100%" height={250}>
                  <LineChart data={enrollmentTrend}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="month" />
                    <YAxis />
                    <Tooltip />
                    <Legend />
                    <Line type="monotone" dataKey="count" stroke="hsl(var(--primary))" name="New Students" />
                  </LineChart>
                </ResponsiveContainer>
              )}
            </CardContent>
          </Card>

          {/* Grade Distribution */}
          <Card className="shadow-soft">
            <CardHeader>
              <CardTitle>Grade Distribution</CardTitle>
              <CardDescription>Students by grade</CardDescription>
            </CardHeader>
            <CardContent>
              {gradeDistribution.length === 0 ? (
                <p className="text-sm text-muted-foreground">No grade data available</p>
              ) : (
                <ResponsiveContainer width="100%" height={250}>
                  <PieChart>
                    <Pie
                      data={gradeDistribution}
                      cx="50%"
                      cy="50%"
                      labelLine={false}
                      label={({ grade, percent }) => `${grade}: ${(percent * 100).toFixed(0)}%`}
                      outerRadius={80}
                      fill="#8884d8"
                      dataKey="count"
                    >
                      {gradeDistribution.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
              )}
            </CardContent>
          </Card>

          {/* Recent Enrollments */}
          <Card className="shadow-soft">
            <CardHeader>
              <CardTitle>Recent Enrollments</CardTitle>
              <CardDescription>Latest student registrations</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-3">
                {recentEnrollments.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No recent enrollments</p>
                ) : (
                  recentEnrollments.map((enrollment) => (
                    <div key={enrollment.id} className="flex items-center justify-between p-3 rounded-lg bg-muted hover:bg-secondary transition-base cursor-pointer" onClick={() => navigate(`/admin/students/${enrollment.id}`)}>
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded bg-gradient-primary flex items-center justify-center">
                          <GraduationCap className="w-4 h-4 text-white" />
                        </div>
                        <div>
                          <p className="font-medium text-foreground text-sm">{enrollment.full_name}</p>
                          <p className="text-xs text-muted-foreground">Grade {enrollment.grade}</p>
                        </div>
                      </div>
                      <span className="text-xs text-muted-foreground">{formatDate(enrollment.created_at)}</span>
                    </div>
                  ))
                )}
              </div>
              <Button variant="outline" className="w-full mt-4" onClick={() => navigate("/admin/students")}>
                View All Students
              </Button>
            </CardContent>
          </Card>

          {/* System Actions */}
          <Card className="shadow-soft">
            <CardHeader>
              <CardTitle>System Actions</CardTitle>
              <CardDescription>Data management tools</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-3">
                <Button variant="outline" className="w-full justify-start" onClick={handleExportPayments}>
                  <Download className="w-4 h-4 mr-2" />
                  Export Payment Reports
                </Button>
                <Button variant="outline" className="w-full justify-start" onClick={handleExportAttendance}>
                  <Download className="w-4 h-4 mr-2" />
                  Export Attendance Data
                </Button>
                <Button variant="outline" className="w-full justify-start" onClick={handleExportStudents}>
                  <Download className="w-4 h-4 mr-2" />
                  Export Student Records
                </Button>
                <Button variant="outline" className="w-full justify-start" onClick={() => navigate("/admin/tests")}>
                  <BarChart3 className="w-4 h-4 mr-2" />
                  View Performance Analytics
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Financial Summary */}
        <Card className="shadow-soft">
          <CardHeader>
            <div className="flex items-center justify-between">
              <div>
                <CardTitle>Financial Overview</CardTitle>
                <CardDescription>Revenue and collection status</CardDescription>
              </div>
              <Button variant="outline" onClick={() => navigate("/admin/fees")}>
                View Details
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            <div className="grid md:grid-cols-4 gap-4">
              <div className="p-4 rounded-lg bg-muted">
                <p className="text-sm text-muted-foreground">Total Revenue</p>
                <p className="text-2xl font-bold text-foreground mt-1">₹{(financialData?.totalRevenue || 0).toLocaleString()}</p>
              </div>
              <div className="p-4 rounded-lg bg-muted">
                <p className="text-sm text-muted-foreground">This Month</p>
                <p className="text-2xl font-bold text-foreground mt-1">₹{(financialData?.thisMonth || 0).toLocaleString()}</p>
              </div>
              <div className="p-4 rounded-lg bg-muted">
                <p className="text-sm text-muted-foreground">Defaulters</p>
                <p className="text-2xl font-bold text-orange-600 mt-1">{defaultersCount}</p>
              </div>
              <div className="p-4 rounded-lg bg-muted">
                <p className="text-sm text-muted-foreground">Collection Rate</p>
                <p className="text-2xl font-bold text-green-600 mt-1">
                  {totalStudents > 0 ? Math.round(((totalStudents - defaultersCount) / totalStudents) * 100) : 0}%
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </DashboardLayout>
  );
};

export default AdminDashboard;
