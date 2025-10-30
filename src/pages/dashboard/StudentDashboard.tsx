import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { User } from "@supabase/supabase-js";
import { useQuery } from "@tanstack/react-query";
import DashboardLayout from "@/components/dashboard/DashboardLayout";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  BookOpen,
  Calendar,
  FileText,
  Award,
  TrendingUp,
  DollarSign,
  CheckCircle,
  AlertCircle,
  MessageSquare,
  Megaphone,
  Clock,
  Target,
} from "lucide-react";
import { format, startOfMonth, endOfMonth } from "date-fns";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";

const StudentDashboard = () => {
  const navigate = useNavigate();
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const checkAuth = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      
      if (!session) {
        navigate("/auth?role=student");
        return;
      }
      
      setUser(session.user);
      setIsLoading(false);
    };

    checkAuth();

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (!session) {
        navigate("/auth?role=student");
      } else {
        setUser(session.user);
      }
    });

    return () => subscription.unsubscribe();
  }, [navigate]);

  // Fetch student profile
  const { data: studentData } = useQuery({
    queryKey: ["student-dashboard-profile", user?.id],
    queryFn: async () => {
      if (!user) return null;
      const { data, error } = await supabase
        .from("students")
        .select("*")
        .eq("user_id", user.id)
        .single();
      if (error) throw error;
      return data;
    },
    enabled: !!user,
  });

  // Fetch fee status
  const { data: feeData } = useQuery({
    queryKey: ["student-fee-status", studentData?.id],
    queryFn: async () => {
      if (!studentData) return null;
      const { data: fees, error } = await supabase
        .from("student_fees")
        .select(`
          *,
          fee_payments(amount)
        `)
        .eq("student_id", studentData.id)
        .order("created_at", { ascending: false })
        .limit(1)
        .single();
      
      if (error && error.code !== "PGRST116") throw error;
      
      if (!fees) return { total: 0, paid: 0, pending: 0, status: "none" };
      
      const totalPaid = fees.fee_payments?.reduce((sum: number, p: any) => sum + parseFloat(p.amount), 0) || 0;
      const pending = fees.final_amount - totalPaid;
      
      return {
        total: fees.final_amount,
        paid: totalPaid,
        pending: pending,
        status: pending > 0 ? "pending" : "paid",
      };
    },
    enabled: !!studentData,
  });

  // Fetch attendance summary
  const { data: attendanceData } = useQuery({
    queryKey: ["student-attendance-summary", studentData?.id],
    queryFn: async () => {
      if (!studentData) return null;
      
      const start = startOfMonth(new Date());
      const end = endOfMonth(new Date());
      
      const { data, error } = await supabase
        .from("attendance_records")
        .select("status")
        .eq("student_id", studentData.id)
        .gte("attendance_date", start.toISOString())
        .lte("attendance_date", end.toISOString());
      
      if (error) throw error;
      
      const total = data.length;
      const present = data.filter(r => r.status === "present").length;
      const percentage = total > 0 ? (present / total) * 100 : 0;
      
      return { total, present, percentage };
    },
    enabled: !!studentData,
  });

  // Fetch upcoming tests
  const { data: upcomingTests } = useQuery({
    queryKey: ["student-upcoming-tests", studentData?.id],
    queryFn: async () => {
      if (!studentData) return [];
      
      const { data: classes } = await supabase
        .from("student_classes")
        .select("class_id")
        .eq("student_id", studentData.id);
      
      const classIds = classes?.map(c => c.class_id) || [];
      
      const { data, error } = await supabase
        .from("tests")
        .select("*")
        .in("class_id", classIds)
        .eq("status", "active")
        .gte("starts_at", new Date().toISOString())
        .order("starts_at")
        .limit(5);
      
      if (error) throw error;
      return data;
    },
    enabled: !!studentData,
  });

  // Fetch pending assignments
  const { data: pendingAssignments } = useQuery({
    queryKey: ["student-pending-assignments", studentData?.id],
    queryFn: async () => {
      if (!studentData) return [];
      
      const { data: classes } = await supabase
        .from("student_classes")
        .select("class_id")
        .eq("student_id", studentData.id);
      
      const classIds = classes?.map(c => c.class_id) || [];
      
      const { data, error } = await supabase
        .from("assignments")
        .select(`
          *,
          assignment_submissions!left(id, status)
        `)
        .in("class_id", classIds)
        .eq("status", "published")
        .gte("due_date", new Date().toISOString())
        .order("due_date")
        .limit(5);
      
      if (error) throw error;
      
      // Filter out submitted assignments
      return data?.filter(a => !a.assignment_submissions || a.assignment_submissions.length === 0) || [];
    },
    enabled: !!studentData,
  });

  // Fetch recent test results
  const { data: recentResults } = useQuery({
    queryKey: ["student-recent-results", studentData?.id],
    queryFn: async () => {
      if (!studentData) return [];
      
      const { data, error } = await supabase
        .from("test_submissions")
        .select(`
          *,
          tests(title, subject, total_marks)
        `)
        .eq("student_id", studentData.id)
        .not("obtained_marks", "is", null)
        .order("submitted_at", { ascending: false })
        .limit(10);
      
      if (error) throw error;
      return data;
    },
    enabled: !!studentData,
  });

  // Fetch unread announcements
  const { data: unreadAnnouncements } = useQuery({
    queryKey: ["student-unread-announcements", user?.id],
    queryFn: async () => {
      if (!user) return 0;
      
      const { data: reads } = await supabase
        .from("announcement_reads")
        .select("announcement_id")
        .eq("user_id", user.id);
      
      const readIds = reads?.map(r => r.announcement_id) || [];
      
      let query = supabase
        .from("announcements")
        .select("id", { count: "exact", head: true })
        .or("expires_at.is.null,expires_at.gt." + new Date().toISOString());
      
      if (readIds.length > 0) {
        query = query.not("id", "in", `(${readIds.join(",")})`);
      }
      
      const { count } = await query;
      
      return count || 0;
    },
    enabled: !!user,
  });

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin w-8 h-8 border-4 border-primary border-t-transparent rounded-full"></div>
      </div>
    );
  }

  const performanceData = recentResults?.slice(0, 6).reverse().map((result: any) => ({
    name: result.tests?.subject,
    score: result.percentage,
  }));

  return (
    <DashboardLayout role="student" user={user}>
      <div className="space-y-6">
        {/* Welcome Section */}
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-3xl font-bold text-foreground">
              Welcome back, {user?.user_metadata?.full_name || studentData?.full_name || "Student"}!
            </h2>
            <p className="text-muted-foreground mt-1">
              Here's your academic overview and upcoming tasks
            </p>
          </div>
        </div>

        {/* Quick Stats */}
        <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6">
          <Card className="shadow-soft hover:shadow-medium transition-smooth">
            <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
              <CardTitle className="text-sm font-medium text-muted-foreground">Attendance</CardTitle>
              <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center">
                <Calendar className="w-5 h-5 text-white" />
              </div>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">
                {attendanceData?.percentage.toFixed(1)}%
              </div>
              <Progress value={attendanceData?.percentage || 0} className="mt-2" />
              <p className="text-xs text-muted-foreground mt-2">
                {attendanceData?.present}/{attendanceData?.total} days this month
              </p>
            </CardContent>
          </Card>

          <Card className="shadow-soft hover:shadow-medium transition-smooth">
            <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
              <CardTitle className="text-sm font-medium text-muted-foreground">Fee Status</CardTitle>
              <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-green-500 to-emerald-600 flex items-center justify-center">
                <DollarSign className="w-5 h-5 text-white" />
              </div>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">
                {feeData?.status === "paid" ? (
                  <Badge className="bg-green-500">Paid</Badge>
                ) : feeData?.status === "pending" ? (
                  <Badge className="bg-orange-500">Pending</Badge>
                ) : (
                  <Badge>N/A</Badge>
                )}
              </div>
              {feeData && feeData.status !== "none" && (
                <p className="text-xs text-muted-foreground mt-2">
                  ₹{feeData.pending} pending of ₹{feeData.total}
                </p>
              )}
            </CardContent>
          </Card>

          <Card 
            className="shadow-soft hover:shadow-medium transition-smooth cursor-pointer"
            onClick={() => navigate("/student/assignments")}
          >
            <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
              <CardTitle className="text-sm font-medium text-muted-foreground">Pending Assignments</CardTitle>
              <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-orange-500 to-red-600 flex items-center justify-center">
                <FileText className="w-5 h-5 text-white" />
              </div>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">
                {pendingAssignments?.length || 0}
              </div>
              <p className="text-xs text-muted-foreground mt-2">
                Due soon
              </p>
            </CardContent>
          </Card>

          <Card 
            className="shadow-soft hover:shadow-medium transition-smooth cursor-pointer"
            onClick={() => navigate("/announcements")}
          >
            <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
              <CardTitle className="text-sm font-medium text-muted-foreground">Unread Announcements</CardTitle>
              <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-purple-500 to-pink-600 flex items-center justify-center">
                <Megaphone className="w-5 h-5 text-white" />
              </div>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">
                {unreadAnnouncements || 0}
              </div>
              <p className="text-xs text-muted-foreground mt-2">
                New updates
              </p>
            </CardContent>
          </Card>
        </div>

        {/* Quick Actions */}
        <Card className="shadow-soft">
          <CardHeader>
            <CardTitle>Quick Actions</CardTitle>
            <CardDescription>Commonly used tools and features</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-4">
              <button
                onClick={() => navigate("/student/assignments")}
                className="flex items-start gap-3 p-4 rounded-lg bg-muted hover:bg-secondary transition-smooth text-left"
              >
                <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center flex-shrink-0">
                  <FileText className="w-5 h-5 text-white" />
                </div>
                <div>
                  <h4 className="font-semibold text-foreground">Assignments</h4>
                  <p className="text-sm text-muted-foreground mt-1">View and submit</p>
                </div>
              </button>
              <button
                onClick={() => navigate("/student/performance")}
                className="flex items-start gap-3 p-4 rounded-lg bg-muted hover:bg-secondary transition-smooth text-left"
              >
                <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-purple-500 to-pink-600 flex items-center justify-center flex-shrink-0">
                  <TrendingUp className="w-5 h-5 text-white" />
                </div>
                <div>
                  <h4 className="font-semibold text-foreground">Performance</h4>
                  <p className="text-sm text-muted-foreground mt-1">Track progress</p>
                </div>
              </button>
              <button
                onClick={() => navigate("/messages")}
                className="flex items-start gap-3 p-4 rounded-lg bg-muted hover:bg-secondary transition-smooth text-left"
              >
                <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-green-500 to-teal-600 flex items-center justify-center flex-shrink-0">
                  <MessageSquare className="w-5 h-5 text-white" />
                </div>
                <div>
                  <h4 className="font-semibold text-foreground">Messages</h4>
                  <p className="text-sm text-muted-foreground mt-1">Chat with teachers</p>
                </div>
              </button>
              <button
                onClick={() => navigate("/announcements")}
                className="flex items-start gap-3 p-4 rounded-lg bg-muted hover:bg-secondary transition-smooth text-left"
              >
                <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-orange-500 to-red-600 flex items-center justify-center flex-shrink-0">
                  <Megaphone className="w-5 h-5 text-white" />
                </div>
                <div>
                  <h4 className="font-semibold text-foreground">Announcements</h4>
                  <p className="text-sm text-muted-foreground mt-1">Read updates</p>
                </div>
              </button>
            </div>
          </CardContent>
        </Card>

        <div className="grid md:grid-cols-2 gap-6">
          {/* Performance Chart */}
          <Card className="shadow-soft">
            <CardHeader>
              <CardTitle>Performance Trend</CardTitle>
              <CardDescription>Recent test scores</CardDescription>
            </CardHeader>
            <CardContent>
              {performanceData && performanceData.length > 0 ? (
                <ResponsiveContainer width="100%" height={200}>
                  <LineChart data={performanceData}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="name" />
                    <YAxis domain={[0, 100]} />
                    <Tooltip />
                    <Line type="monotone" dataKey="score" stroke="#8884d8" strokeWidth={2} />
                  </LineChart>
                </ResponsiveContainer>
              ) : (
                <p className="text-center text-muted-foreground py-8">
                  No test results yet
                </p>
              )}
            </CardContent>
          </Card>

          {/* Recent Test Results */}
          <Card className="shadow-soft">
            <CardHeader>
              <CardTitle>Recent Test Results</CardTitle>
              <CardDescription>Latest scores</CardDescription>
            </CardHeader>
            <CardContent>
              <ScrollArea className="h-[200px]">
                {recentResults && recentResults.length > 0 ? (
                  <div className="space-y-3">
                    {recentResults.slice(0, 5).map((result: any) => (
                      <div key={result.id} className="flex items-center gap-3 p-3 rounded-lg bg-muted">
                        <div className="w-8 h-8 rounded bg-gradient-to-br from-green-500 to-teal-600 flex items-center justify-center flex-shrink-0">
                          <Award className="w-4 h-4 text-white" />
                        </div>
                        <div className="flex-1">
                          <div className="font-medium">{result.tests?.title}</div>
                          <div className="text-sm text-muted-foreground">
                            {result.tests?.subject}
                          </div>
                        </div>
                        <div className="text-right">
                          <div className="font-bold text-lg">
                            {result.obtained_marks}/{result.tests?.total_marks}
                          </div>
                          <Badge
                            className={
                              result.percentage >= 80
                                ? "bg-green-500"
                                : result.percentage >= 60
                                ? "bg-blue-500"
                                : "bg-orange-500"
                            }
                          >
                            {result.percentage.toFixed(1)}%
                          </Badge>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-center text-muted-foreground py-8">
                    No test results yet
                  </p>
                )}
              </ScrollArea>
            </CardContent>
          </Card>

          {/* Upcoming Tests */}
          <Card className="shadow-soft">
            <CardHeader>
              <CardTitle>Upcoming Tests</CardTitle>
              <CardDescription>Scheduled assessments</CardDescription>
            </CardHeader>
            <CardContent>
              <ScrollArea className="h-[250px]">
                {upcomingTests && upcomingTests.length > 0 ? (
                  <div className="space-y-3">
                    {upcomingTests.map((test: any) => (
                      <div key={test.id} className="p-3 rounded-lg border">
                        <div className="flex items-start justify-between">
                          <div className="flex-1">
                            <div className="font-medium">{test.title}</div>
                            <div className="text-sm text-muted-foreground">
                              {test.subject}
                            </div>
                          </div>
                          <Badge variant="outline">
                            {test.total_marks} marks
                          </Badge>
                        </div>
                        <div className="flex items-center gap-2 mt-2 text-sm text-muted-foreground">
                          <Clock className="h-4 w-4" />
                          {format(new Date(test.starts_at), "PPp")}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-center text-muted-foreground py-8">
                    No upcoming tests
                  </p>
                )}
              </ScrollArea>
            </CardContent>
          </Card>

          {/* Pending Assignments */}
          <Card>
            <CardHeader>
              <CardTitle>Pending Assignments</CardTitle>
              <CardDescription>Due soon</CardDescription>
            </CardHeader>
            <CardContent>
              <ScrollArea className="h-[250px]">
                {pendingAssignments && pendingAssignments.length > 0 ? (
                  <div className="space-y-3">
                    {pendingAssignments.map((assignment: any) => (
                      <div
                        key={assignment.id}
                        className="p-3 rounded-lg border cursor-pointer hover:bg-muted transition-colors"
                        onClick={() => navigate(`/student/assignment/${assignment.id}`)}
                      >
                        <div className="flex items-start justify-between">
                          <div className="flex-1">
                            <div className="font-medium">{assignment.title}</div>
                            <div className="text-sm text-muted-foreground">
                              {assignment.subject}
                            </div>
                          </div>
                          {assignment.difficulty_level && (
                            <Badge variant="outline">
                              {assignment.difficulty_level}
                            </Badge>
                          )}
                        </div>
                        <div className="flex items-center gap-2 mt-2 text-sm">
                          <AlertCircle className="h-4 w-4 text-orange-500" />
                          <span className="text-muted-foreground">
                            Due {format(new Date(assignment.due_date), "PPP")}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-center py-8">
                    <CheckCircle className="h-12 w-12 mx-auto mb-4 text-green-500" />
                    <p className="text-muted-foreground">All caught up!</p>
                  </div>
                )}
              </ScrollArea>
            </CardContent>
          </Card>
        </div>
      </div>
    </DashboardLayout>
  );
};

export default StudentDashboard;