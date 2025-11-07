import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { User } from "@supabase/supabase-js";
import DashboardLayout from "@/components/dashboard/DashboardLayout";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Users, Calendar, FileText, BarChart3, TrendingUp, BookOpen, MessageSquare, ClipboardCheck, GraduationCap, Bell, CheckCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useQuery } from "@tanstack/react-query";
import { ensureUserRole } from "@/lib/auth/ensureUserRole";
import { LineChart, Line, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend } from "recharts";

const TeacherDashboard = () => {
  const navigate = useNavigate();
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const checkAuth = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      
      if (!session) {
        navigate("/auth?role=teacher");
        return;
      }
      
      await ensureUserRole(session.user, "teacher");
      setUser(session.user);
      setIsLoading(false);
    };

    checkAuth();

    const { data: { subscription } } = supabase.auth.onAuthStateChange(async (event, session) => {
      if (!session) {
        navigate("/auth?role=teacher");
      } else {
        await ensureUserRole(session.user, "teacher");
        setUser(session.user);
      }
    });

    return () => subscription.unsubscribe();
  }, [navigate]);

  // Fetch teacher's classes
  const { data: classes = [] } = useQuery({
    queryKey: ['teacher-classes', user?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('classes')
        .select('*')
        .order('name');
      
      if (error) throw error;
      return data || [];
    },
    enabled: !!user
  });

  // Fetch total students count
  const { data: totalStudents = 0 } = useQuery({
    queryKey: ['total-students', user?.id],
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

  // Fetch pending grading count
  const { data: pendingGrading = 0 } = useQuery({
    queryKey: ['pending-grading', user?.id],
    queryFn: async () => {
      const { count, error } = await supabase
        .from('assignment_submissions')
        .select('*', { count: 'exact', head: true })
        .eq('status', 'submitted');
      
      if (error) throw error;
      return count || 0;
    },
    enabled: !!user
  });

  // Fetch recent test submissions
  const { data: recentActivity = [] } = useQuery({
    queryKey: ['recent-activity', user?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('test_submissions')
        .select('*, tests(title), students(full_name)')
        .order('submitted_at', { ascending: false })
        .limit(5);
      
      if (error) throw error;
      return data || [];
    },
    enabled: !!user
  });

  // Fetch announcements
  const { data: announcements = [] } = useQuery({
    queryKey: ['teacher-announcements', user?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('announcements')
        .select('*')
        .eq('created_by', user?.id || '')
        .order('created_at', { ascending: false })
        .limit(3);
      
      if (error) throw error;
      return data || [];
    },
    enabled: !!user
  });

  // Fetch performance data for chart
  const { data: performanceData = [] } = useQuery({
    queryKey: ['class-performance', user?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('test_submissions')
        .select('percentage, tests(subject)')
        .eq('status', 'submitted');
      
      if (error) throw error;
      
      // Calculate average by subject
      const subjectMap = new Map();
      data?.forEach(item => {
        const subject = item.tests?.subject || 'Unknown';
        if (!subjectMap.has(subject)) {
          subjectMap.set(subject, { subject, scores: [], average: 0 });
        }
        subjectMap.get(subject).scores.push(item.percentage || 0);
      });
      
      return Array.from(subjectMap.values()).map(item => ({
        subject: item.subject,
        average: Math.round(item.scores.reduce((a, b) => a + b, 0) / item.scores.length)
      }));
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
      title: "Total Classes",
      value: classes.length.toString(),
      icon: BookOpen,
      description: "Active classes",
      color: "from-blue-500 to-indigo-600",
    },
    {
      title: "Total Students",
      value: totalStudents.toString(),
      icon: Users,
      description: "Enrolled students",
      color: "from-purple-500 to-pink-600",
    },
    {
      title: "Pending Grading",
      value: pendingGrading.toString(),
      icon: FileText,
      description: "Assignments to review",
      color: "from-orange-500 to-red-600",
    },
    {
      title: "Announcements",
      value: announcements.length.toString(),
      icon: Bell,
      description: "Posted this week",
      color: "from-green-500 to-teal-600",
    },
  ];

  const quickActions = [
    {
      title: "Mark Attendance",
      description: "Record student attendance",
      icon: ClipboardCheck,
      route: "/teacher/attendance",
      color: "from-blue-500 to-indigo-600"
    },
    {
      title: "Manage Tests",
      description: "Create and grade tests",
      icon: FileText,
      route: "/admin/tests",
      color: "from-purple-500 to-pink-600"
    },
    {
      title: "Assignments",
      description: "Create and track homework",
      icon: BookOpen,
      route: "/teacher/assignments",
      color: "from-orange-500 to-red-600"
    },
    {
      title: "Grade Book",
      description: "Enter and view grades",
      icon: GraduationCap,
      route: "/teacher/grade-submission",
      color: "from-green-500 to-teal-600"
    },
    {
      title: "Messages",
      description: "Communicate with parents",
      icon: MessageSquare,
      route: "/messages",
      color: "from-pink-500 to-rose-600"
    },
    {
      title: "Analytics",
      description: "View class performance",
      icon: BarChart3,
      route: "/teacher/class-analytics",
      color: "from-cyan-500 to-blue-600"
    }
  ];

  return (
    <DashboardLayout role="teacher" user={user}>
      <div className="space-y-6">
        <div>
          <h2 className="text-3xl font-bold text-foreground">Welcome back, {user?.user_metadata?.full_name || "Teacher"}!</h2>
          <p className="text-muted-foreground mt-1">Here's an overview of your teaching activities</p>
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

        {/* Quick Actions */}
        <Card className="shadow-soft">
          <CardHeader>
            <CardTitle>Quick Actions</CardTitle>
            <CardDescription>Commonly used tools and features</CardDescription>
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
          {/* My Classes */}
          <Card className="shadow-soft">
            <CardHeader>
              <CardTitle>My Classes</CardTitle>
              <CardDescription>Your assigned classes</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-3">
                {classes.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No classes assigned yet</p>
                ) : (
                  classes.slice(0, 5).map((classItem) => (
                    <div key={classItem.id} className="flex items-center justify-between p-3 rounded-lg bg-muted hover:bg-secondary transition-base cursor-pointer">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded bg-gradient-primary flex items-center justify-center">
                          <BookOpen className="w-4 h-4 text-white" />
                        </div>
                        <div>
                          <span className="font-medium text-foreground block">{classItem.name}</span>
                          <span className="text-xs text-muted-foreground">{classItem.grade} - {classItem.section}</span>
                        </div>
                      </div>
                      <Badge variant="outline">{classItem.academic_year}</Badge>
                    </div>
                  ))
                )}
              </div>
              {classes.length > 5 && (
                <Button variant="outline" className="w-full mt-4" onClick={() => navigate("/admin/students")}>
                  View All Classes
                </Button>
              )}
            </CardContent>
          </Card>

          {/* Recent Activity */}
          <Card className="shadow-soft">
            <CardHeader>
              <CardTitle>Recent Activity</CardTitle>
              <CardDescription>Latest test submissions</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-3">
                {recentActivity.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No recent activity</p>
                ) : (
                  recentActivity.map((item) => (
                    <div key={item.id} className="flex items-center justify-between p-3 rounded-lg bg-muted hover:bg-secondary transition-base">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded bg-gradient-to-br from-green-500 to-teal-600 flex items-center justify-center">
                          <CheckCircle className="w-4 h-4 text-white" />
                        </div>
                        <div>
                          <span className="font-medium text-foreground block text-sm">{item.students?.full_name}</span>
                          <span className="text-xs text-muted-foreground">{item.tests?.title}</span>
                        </div>
                      </div>
                      <Badge variant="secondary">{item.percentage}%</Badge>
                    </div>
                  ))
                )}
              </div>
            </CardContent>
          </Card>

          {/* Performance Chart */}
          <Card className="shadow-soft md:col-span-2">
            <CardHeader>
              <CardTitle>Subject Performance Overview</CardTitle>
              <CardDescription>Average scores by subject</CardDescription>
            </CardHeader>
            <CardContent>
              {performanceData.length === 0 ? (
                <p className="text-sm text-muted-foreground">No performance data available yet</p>
              ) : (
                <ResponsiveContainer width="100%" height={300}>
                  <BarChart data={performanceData}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="subject" />
                    <YAxis />
                    <Tooltip />
                    <Legend />
                    <Bar dataKey="average" fill="hsl(var(--primary))" name="Average Score %" />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </CardContent>
          </Card>

          {/* Recent Announcements */}
          <Card className="shadow-soft">
            <CardHeader>
              <CardTitle>Recent Announcements</CardTitle>
              <CardDescription>Your latest announcements</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-3">
                {announcements.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No announcements posted</p>
                ) : (
                  announcements.map((announcement) => (
                    <div key={announcement.id} className="p-3 rounded-lg bg-muted hover:bg-secondary transition-base">
                      <h4 className="font-semibold text-foreground text-sm">{announcement.title}</h4>
                      <p className="text-xs text-muted-foreground mt-1 line-clamp-2">{announcement.content}</p>
                      <div className="flex items-center gap-2 mt-2">
                        <Badge variant="outline" className="text-xs">{announcement.audience}</Badge>
                        <span className="text-xs text-muted-foreground">
                          {new Date(announcement.created_at).toLocaleDateString()}
                        </span>
                      </div>
                    </div>
                  ))
                )}
              </div>
              <Button variant="outline" className="w-full mt-4" onClick={() => navigate("/announcements")}>
                View All Announcements
              </Button>
            </CardContent>
          </Card>

          {/* Pending Tasks */}
          <Card className="shadow-soft">
            <CardHeader>
              <CardTitle>Pending Tasks</CardTitle>
              <CardDescription>Items requiring attention</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-3">
                {pendingGrading > 0 && (
                  <div className="flex items-center justify-between p-3 rounded-lg bg-muted hover:bg-secondary transition-base cursor-pointer" onClick={() => navigate("/teacher/grading")}>
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded bg-gradient-to-br from-orange-500 to-red-600 flex items-center justify-center">
                        <FileText className="w-4 h-4 text-white" />
                      </div>
                      <span className="font-medium text-foreground">Grade Assignments</span>
                    </div>
                    <Badge variant="destructive">{pendingGrading}</Badge>
                  </div>
                )}
                <div className="flex items-center justify-between p-3 rounded-lg bg-muted hover:bg-secondary transition-base cursor-pointer" onClick={() => navigate("/teacher/attendance")}>
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center">
                      <ClipboardCheck className="w-4 h-4 text-white" />
                    </div>
                    <span className="font-medium text-foreground">Mark Today's Attendance</span>
                  </div>
                  <Badge>Today</Badge>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </DashboardLayout>
  );
};

export default TeacherDashboard;
