import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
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
  IndianRupee,
  CheckCircle,
  AlertCircle,
  MessageSquare,
  Megaphone,
  Clock,
  Target,
} from "lucide-react";
import { summariseFees } from "@/lib/feeBalance";
import { format } from "date-fns";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import { monthBounds, summariseAttendance } from "@/lib/attendance";
import { loadMarkedResults } from "@/lib/testResults";
import { TodayCard } from "@/components/calendar/TodayCard";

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
        .select("final_amount, fee_payments(amount)")
        .eq("student_id", studentData.id);

      if (error) throw error;
      return summariseFees(fees || []);
    },
    enabled: !!studentData,
  });

  // Fetch attendance summary
  const { data: attendanceData } = useQuery({
    queryKey: ["student-attendance-summary", studentData?.id],
    queryFn: async () => {
      if (!studentData) return null;
      
      const { from, to } = monthBounds(new Date());
      
      const { data, error } = await supabase
        .from("attendance_records")
        .select("status")
        .eq("student_id", studentData.id)
        .gte("attendance_date", from)
        .lte("attendance_date", to);
      
      if (error) throw error;
      
      return summariseAttendance(data);
    },
    enabled: !!studentData,
  });

  // Fetch upcoming tests
  const { data: upcomingTests } = useQuery({
    queryKey: ["student-upcoming-tests", studentData?.id],
    queryFn: async () => {
      if (!studentData) return [];
      const { data: classes, error: classError } = await supabase
        .from("student_classes")
        .select("class_id")
        .eq("student_id", studentData.id);
      if (classError) throw classError;
      const classIds = classes?.map(c => c.class_id) || [];
      
      const now = new Date().toISOString();
      const [tests, taken] = await Promise.all([
        supabase
          .from("tests")
          .select("id, title, subject, total_marks, status, starts_at, scheduled_at, ends_at")
          .in("class_id", classIds)
          .in("status", ["active", "scheduled"])
          .or(`ends_at.is.null,ends_at.gt.${now}`)
          .order("starts_at", { nullsFirst: true }),
        supabase.from("test_submissions").select("test_id, status").eq("student_id", studentData.id),
      ]);
      if (tests.error) throw tests.error;
      if (taken.error) throw taken.error;

      return tests.data
        .filter((test) => !taken.data.some((s) => s.test_id === test.id && s.status !== "in_progress"))
        .map((test) => ({
          ...test,
          opens: test.starts_at ?? test.scheduled_at,
          isOpen: test.status === "active" && (!test.starts_at || new Date(test.starts_at) <= new Date()),
          started: taken.data.some((s) => s.test_id === test.id),
        }))
        .slice(0, 5);
    },
    enabled: !!studentData,
  });

  // Fetch pending assignments
  const { data: pendingAssignments } = useQuery({
    queryKey: ["student-pending-assignments", studentData?.id],
    queryFn: async () => {
      if (!studentData) return [];
      
      const { data, error } = await supabase
        .from("assignments")
        .select(`
          *,
          assignment_submissions!left(id, status)
        `)
        .eq("status", "published")
        .eq("assignment_submissions.student_id", studentData.id)
        .order("due_date");
      
      if (error) throw error;
      
      // Filter out submitted assignments
      return data?.filter(a => !a.assignment_submissions || a.assignment_submissions.length === 0).slice(0, 5) || [];
    },
    enabled: !!studentData,
  });

  // Fetch recent test results
  const { data: recentResults } = useQuery({
    queryKey: ["student-recent-results", studentData?.id],
    queryFn: async () => {
      if (!studentData) return [];
      
      return (await loadMarkedResults({ studentIds: [studentData.id] })).reverse().slice(0, 10);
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

  const performanceData = recentResults?.slice(0, 6).reverse().map((result) => ({
    name: result.subject,
    score: result.percentage,
  }));

  return (
    <DashboardLayout role="student" user={user}>
      <div className="space-y-6">
        {/* Welcome Section */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold text-foreground">
              Welcome back, {user?.user_metadata?.full_name || studentData?.full_name || "Student"}!
            </h1>
            <p className="text-muted-foreground mt-1">
              Here's your academic overview and upcoming tasks
            </p>
          </div>
        </div>

        {/* Quick Stats */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-6">
          <Card className="shadow-soft hover:shadow-medium transition-smooth">
            <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
              <CardTitle className="text-sm font-medium text-muted-foreground">Attendance</CardTitle>
              <div className="w-10 h-10 rounded-lg bg-secondary hidden sm:flex items-center justify-center">
                <Calendar className="w-5 h-5 text-primary" />
              </div>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">
                {(attendanceData?.percentage ?? 0).toFixed(1)}%
              </div>
              <Progress aria-label="Attendance this month" value={attendanceData?.percentage || 0} className="mt-2" />
              <p className="text-xs text-muted-foreground mt-2">
                {attendanceData?.attended ?? 0} of {attendanceData?.counted ?? 0} days this month
              </p>
            </CardContent>
          </Card>

          <Card className="shadow-soft hover:shadow-medium transition-smooth">
            <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
              <CardTitle className="text-sm font-medium text-muted-foreground">Fee Status</CardTitle>
              <div className="w-10 h-10 rounded-lg bg-secondary hidden sm:flex items-center justify-center">
                <IndianRupee className="w-5 h-5 text-primary" />
              </div>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">
                {feeData?.status === "paid" ? (
                  <Badge className="bg-green-700">Paid</Badge>
                ) : feeData?.status === "pending" ? (
                  <Badge className="bg-orange-700">Pending</Badge>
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

          <Card className="relative shadow-soft hover:shadow-medium transition-smooth">
            <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
              <CardTitle className="text-sm font-medium text-muted-foreground"><Link to="/student/assignments" className="card-link">Pending Assignments</Link></CardTitle>
              <div className="w-10 h-10 rounded-lg bg-secondary hidden sm:flex items-center justify-center">
                <FileText className="w-5 h-5 text-primary" />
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

          <Card className="relative shadow-soft hover:shadow-medium transition-smooth">
            <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
              <CardTitle className="text-sm font-medium text-muted-foreground"><Link to="/announcements" className="card-link">Unread Announcements</Link></CardTitle>
              <div className="w-10 h-10 rounded-lg bg-secondary hidden sm:flex items-center justify-center">
                <Megaphone className="w-5 h-5 text-primary" />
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

        <TodayCard />

        {/* Quick Actions */}
        <Card className="shadow-soft">
          <CardHeader>
            <CardTitle>Quick Actions</CardTitle>
            <CardDescription>Commonly used tools and features</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
              <button
                onClick={() => navigate("/student/assignments")}
                className="flex items-start gap-3 p-4 rounded-lg bg-muted hover:bg-secondary transition-smooth text-left"
              >
                <div className="w-10 h-10 rounded-lg bg-primary flex items-center justify-center flex-shrink-0">
                  <FileText className="w-5 h-5 text-primary-foreground" />
                </div>
                <div>
                  <h3 className="font-semibold text-foreground">Assignments</h3>
                  <p className="text-sm text-muted-foreground mt-1">View and submit</p>
                </div>
              </button>
              <button
                onClick={() => navigate("/student/practice")}
                className="flex items-start gap-3 p-4 rounded-lg bg-muted hover:bg-secondary transition-smooth text-left"
              >
                <div className="w-10 h-10 rounded-lg bg-primary flex items-center justify-center flex-shrink-0">
                  <Target className="w-5 h-5 text-primary-foreground" />
                </div>
                <div>
                  <h3 className="font-semibold text-foreground">Practice</h3>
                  <p className="text-sm text-muted-foreground mt-1">Work on weak topics</p>
                </div>
              </button>
              <button
                onClick={() => navigate("/student/performance")}
                className="flex items-start gap-3 p-4 rounded-lg bg-muted hover:bg-secondary transition-smooth text-left"
              >
                <div className="w-10 h-10 rounded-lg bg-primary flex items-center justify-center flex-shrink-0">
                  <TrendingUp className="w-5 h-5 text-primary-foreground" />
                </div>
                <div>
                  <h3 className="font-semibold text-foreground">Performance</h3>
                  <p className="text-sm text-muted-foreground mt-1">Track progress</p>
                </div>
              </button>
              <button
                onClick={() => navigate("/messages")}
                className="flex items-start gap-3 p-4 rounded-lg bg-muted hover:bg-secondary transition-smooth text-left"
              >
                <div className="w-10 h-10 rounded-lg bg-primary flex items-center justify-center flex-shrink-0">
                  <MessageSquare className="w-5 h-5 text-primary-foreground" />
                </div>
                <div>
                  <h3 className="font-semibold text-foreground">Messages</h3>
                  <p className="text-sm text-muted-foreground mt-1">Chat with teachers</p>
                </div>
              </button>
              <button
                onClick={() => navigate("/announcements")}
                className="flex items-start gap-3 p-4 rounded-lg bg-muted hover:bg-secondary transition-smooth text-left"
              >
                <div className="w-10 h-10 rounded-lg bg-primary flex items-center justify-center flex-shrink-0">
                  <Megaphone className="w-5 h-5 text-primary-foreground" />
                </div>
                <div>
                  <h3 className="font-semibold text-foreground">Announcements</h3>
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
                    <Line type="monotone" dataKey="score" stroke="hsl(var(--chart-1))" strokeWidth={2} />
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
                    {recentResults.slice(0, 5).map((result) => (
                      <div key={result.id} className="flex items-center gap-3 p-3 rounded-lg bg-muted">
                        <div className="w-8 h-8 rounded bg-primary flex items-center justify-center flex-shrink-0">
                          <Award className="w-4 h-4 text-primary-foreground" />
                        </div>
                        <div className="flex-1">
                          <div className="font-medium">{result.title}</div>
                          <div className="text-sm text-muted-foreground">
                            {result.subject}
                          </div>
                        </div>
                        <div className="text-right">
                          <div className="font-bold text-lg">
                            {result.obtained}/{result.total}
                          </div>
                          <Badge
                            className={
                              result.percentage >= 80
                                ? "bg-green-700"
                                : result.percentage >= 60
                                ? "bg-blue-700"
                                : "bg-orange-700"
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
              <CardTitle>Tests</CardTitle>
              <CardDescription>Open now and coming up</CardDescription>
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
                          {test.isOpen
                            ? test.ends_at ? `Open until ${format(new Date(test.ends_at), "PPp")}` : "Open now"
                            : test.opens ? `Opens ${format(new Date(test.opens), "PPp")}` : "Date to be announced"}
                        </div>
                        {test.isOpen && (
                          <Button asChild size="sm" className="mt-3">
                            <Link to={`/student/test/${test.id}`}>{test.started ? "Continue test" : "Take test"}</Link>
                          </Button>
                        )}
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
                      <Link
                        key={assignment.id}
                        to={`/student/assignment/${assignment.id}`}
                        className="block p-3 rounded-lg border hover:bg-muted transition-colors"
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
                          <AlertCircle className="h-4 w-4 text-orange-700" />
                          <span className="text-muted-foreground">
                            Due {format(new Date(assignment.due_date), "PPP")}
                          </span>
                        </div>
                      </Link>
                    ))}
                  </div>
                ) : (
                  <div className="text-center py-8">
                    <CheckCircle className="h-12 w-12 mx-auto mb-4 text-green-700" />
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