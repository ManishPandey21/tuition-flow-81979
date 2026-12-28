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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useToast } from "@/hooks/use-toast";
import { ensureUserRole } from "@/lib/auth/ensureUserRole";
import {
  Users,
  Calendar,
  Award,
  TrendingUp,
  DollarSign,
  FileText,
  MessageSquare,
  Download,
  AlertCircle,
  CheckCircle,
  Clock,
  Megaphone,
  Repeat,
} from "lucide-react";
import { format, startOfMonth, endOfMonth } from "date-fns";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from "recharts";
import { OnlinePaymentWidget } from "@/components/parent/OnlinePaymentWidget";

const ParentDashboard = () => {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [selectedChildId, setSelectedChildId] = useState<string | null>(null);

  useEffect(() => {
    const checkAuth = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      
      if (!session) {
        navigate("/auth?role=parent");
        return;
      }
      
      // Verify user has parent role (but don't redirect, just show warning)
      const userRole = session.user.user_metadata?.role;
      if (userRole !== "parent") {
        toast({
          title: "Access Notice",
          description: "You're viewing this as a different role.",
        });
      }
      
      await ensureUserRole(session.user, "parent");
      setUser(session.user);
      setIsLoading(false);
    };

    checkAuth();

    const { data: { subscription } } = supabase.auth.onAuthStateChange(async (event, session) => {
      if (!session) {
        navigate("/auth?role=parent");
      } else {
        await ensureUserRole(session.user, "parent");
        setUser(session.user);
      }
    });

    return () => subscription.unsubscribe();
  }, [navigate]);

  // Fetch children data
  const { data: childrenData } = useQuery({
    queryKey: ["parent-children", user?.id],
    queryFn: async () => {
      if (!user?.id) return [];

      // Find children by parent user_id
      const { data, error } = await supabase
        .from("parents")
        .select(`
          id,
          student_id,
          students:students!parents_student_id_fkey (
            id,
            full_name,
            email,
            grade,
            date_of_birth
          )
        `)
        .eq("user_id", user.id);

      if (error) throw error;

      // Extract students from parent records - students is an object, not array
      const students = data
        ?.map(p => p.students)
        .filter((student): student is NonNullable<typeof student> => student !== null) 
        || [];

      return students;
    },
    enabled: !!user,
  });

  // Set first child as selected by default
  useEffect(() => {
    if (childrenData && childrenData.length > 0 && !selectedChildId) {
      setSelectedChildId(childrenData[0].id);
    }
  }, [childrenData, selectedChildId]);

  const selectedChild = childrenData?.find(c => c.id === selectedChildId);

  // Fetch attendance for selected child
  const { data: attendanceData } = useQuery({
    queryKey: ["child-attendance", selectedChildId],
    queryFn: async () => {
      if (!selectedChildId) return null;

      const start = startOfMonth(new Date());
      const end = endOfMonth(new Date());

      const { data, error } = await supabase
        .from("attendance_records")
        .select("status")
        .eq("student_id", selectedChildId)
        .gte("attendance_date", start.toISOString())
        .lte("attendance_date", end.toISOString());

      if (error) throw error;

      const total = data.length;
      const present = data.filter(r => r.status === "present").length;
      const percentage = total > 0 ? (present / total) * 100 : 0;

      return { total, present, percentage };
    },
    enabled: !!selectedChildId,
  });

  // Fetch fee status for selected child
  const { data: feeData } = useQuery({
    queryKey: ["child-fees", selectedChildId],
    queryFn: async () => {
      if (!selectedChildId) return null;

      const { data: fees, error } = await supabase
        .from("student_fees")
        .select(`
          *,
          fee_payments(amount)
        `)
        .eq("student_id", selectedChildId)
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
    enabled: !!selectedChildId,
  });

  const { data: recurringPayments } = useQuery({
    queryKey: ["child-recurring-payments", selectedChildId],
    queryFn: async () => {
      if (!selectedChildId) return [];

      const { data, error } = await supabase
        .from("recurring_payments")
        .select(`
          id,
          amount,
          frequency,
          next_payment_date,
          is_active,
          student_fees (
            id,
            fee_structure_items (
              fee_name
            )
          )
        `)
        .eq("student_id", selectedChildId)
        .eq("is_active", true)
        .gte("next_payment_date", new Date().toISOString().split('T')[0])
        .order("next_payment_date", { ascending: true })
        .limit(4);

      if (error) throw error;
      return data || [];
    },
    enabled: !!selectedChildId,
  });

  // Fetch test results for selected child
  const { data: testResults } = useQuery({
    queryKey: ["child-test-results", selectedChildId],
    queryFn: async () => {
      if (!selectedChildId) return [];

      const { data, error } = await supabase
        .from("test_submissions")
        .select(`
          *,
          tests(title, subject, total_marks)
        `)
        .eq("student_id", selectedChildId)
        .not("obtained_marks", "is", null)
        .order("submitted_at", { ascending: false })
        .limit(10);

      if (error) throw error;
      return data;
    },
    enabled: !!selectedChildId,
  });

  // Fetch assignments for selected child
  const { data: assignmentsData } = useQuery({
    queryKey: ["child-assignments", selectedChildId],
    queryFn: async () => {
      if (!selectedChildId) return { total: 0, pending: 0, completed: 0 };

      const { data: classes } = await supabase
        .from("student_classes")
        .select("class_id")
        .eq("student_id", selectedChildId);

      const classIds = classes?.map(c => c.class_id) || [];

      const { data: assignments, error } = await supabase
        .from("assignments")
        .select(`
          *,
          assignment_submissions!left(id, status, student_id)
        `)
        .in("class_id", classIds)
        .eq("status", "published");

      if (error) throw error;

      const total = assignments?.length || 0;
      const completed = assignments?.filter(a =>
        a.assignment_submissions?.some((s: any) => s.student_id === selectedChildId)
      ).length || 0;
      const pending = total - completed;

      return { total, pending, completed };
    },
    enabled: !!selectedChildId,
  });

  // Fetch announcements
  const { data: unreadAnnouncements } = useQuery({
    queryKey: ["parent-announcements", user?.id],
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
        .or("expires_at.is.null,expires_at.gt." + new Date().toISOString())
        .in("audience", ["all", "parents"]);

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

  const performanceData = testResults?.slice(0, 6).reverse().map((result: any) => ({
    name: result.tests?.subject?.substring(0, 8),
    score: result.percentage,
    marks: result.obtained_marks,
  }));

  return (
    <DashboardLayout role="parent" user={user}>
      <div className="space-y-6">
        {/* Header Section */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold text-foreground">Parent Dashboard</h1>
            <p className="text-muted-foreground mt-1">Track your child's academic progress and stay connected</p>
          </div>
          <Button onClick={() => navigate("/announcements")}>
            <Megaphone className="w-4 h-4 mr-2" />
            Announcements
          </Button>
        </div>

        {/* Children Selector */}
        {childrenData && childrenData.length > 0 && (
          <Card className="shadow-soft">
            <CardHeader>
              <CardTitle>Your Children</CardTitle>
              <CardDescription>Select a child to view their details</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="flex gap-4 flex-wrap">
                {childrenData.map((child: any) => (
                  <Button
                    key={child.id}
                    variant={selectedChildId === child.id ? "default" : "outline"}
                    onClick={() => setSelectedChildId(child.id)}
                    className="flex items-center gap-2"
                  >
                    <Users className="h-4 w-4" />
                    <div className="text-left">
                      <div className="font-medium">{child.full_name}</div>
                      <div className="text-xs">{child.grade}</div>
                    </div>
                  </Button>
                ))}
              </div>
            </CardContent>
          </Card>
        )}

        {selectedChild ? (
          <>
            {/* Quick Stats */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-6">
              <Card className="shadow-soft hover:shadow-medium transition-smooth">
                <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
                  <CardTitle className="text-sm font-medium text-muted-foreground">Attendance</CardTitle>
                  <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-blue-500 to-indigo-600 hidden sm:flex items-center justify-center">
                    <Calendar className="w-5 h-5 text-white" />
                  </div>
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold">
                    {attendanceData?.percentage.toFixed(1)}%
                  </div>
                  <Progress aria-label="Attendance this month" value={attendanceData?.percentage || 0} className="mt-2" />
                  <p className="text-xs text-muted-foreground mt-2">
                    {attendanceData?.present}/{attendanceData?.total} days this month
                  </p>
                </CardContent>
              </Card>

              <Card className="shadow-soft hover:shadow-medium transition-smooth">
                <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
                  <CardTitle className="text-sm font-medium text-muted-foreground">Fee Status</CardTitle>
                  <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-green-500 to-emerald-600 hidden sm:flex items-center justify-center">
                    <DollarSign className="w-5 h-5 text-white" />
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

              <Card className="shadow-soft hover:shadow-medium transition-smooth">
                <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
                  <CardTitle className="text-sm font-medium text-muted-foreground">Assignments</CardTitle>
                  <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-orange-500 to-red-600 hidden sm:flex items-center justify-center">
                    <FileText className="w-5 h-5 text-white" />
                  </div>
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold">
                    {assignmentsData?.pending || 0}
                  </div>
                  <p className="text-xs text-muted-foreground mt-2">
                    {assignmentsData?.completed} completed of {assignmentsData?.total}
                  </p>
                </CardContent>
              </Card>

              <Card className="relative shadow-soft hover:shadow-medium transition-smooth">
                <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
                  <CardTitle className="text-sm font-medium text-muted-foreground"><Link to="/announcements" className="card-link">Announcements</Link></CardTitle>
                  <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-purple-500 to-pink-600 hidden sm:flex items-center justify-center">
                    <Megaphone className="w-5 h-5 text-white" />
                  </div>
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold">
                    {unreadAnnouncements || 0}
                  </div>
                  <p className="text-xs text-muted-foreground mt-2">
                    Unread notifications
                  </p>
                </CardContent>
              </Card>

              <Card className="shadow-soft hover:shadow-medium transition-smooth">
                <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
                  <CardTitle className="text-sm font-medium text-muted-foreground">Upcoming Recurring Payments</CardTitle>
                  <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-cyan-500 to-sky-600 hidden sm:flex items-center justify-center">
                    <Repeat className="w-5 h-5 text-white" />
                  </div>
                </CardHeader>
                <CardContent>
                  {recurringPayments && recurringPayments.length > 0 ? (
                    <div className="space-y-3">
                      {recurringPayments.map((payment: any) => (
                        <div key={payment.id} className="flex items-center justify-between rounded-lg border border-border p-3 bg-muted/50">
                          <div className="flex-1">
                            <p className="text-sm font-medium text-foreground">
                              {payment.student_fees?.fee_structure_items?.fee_name || "Recurring Fee"}
                            </p>
                            <p className="text-xs text-muted-foreground capitalize">
                              {payment.frequency} • Due {format(new Date(payment.next_payment_date), "MMM dd, yyyy")}
                            </p>
                          </div>
                          <div className="text-right">
                            <div className="text-sm font-semibold text-primary">
                              ₹{Number(payment.amount || 0).toFixed(2)}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-sm text-muted-foreground">
                      No active recurring payments
                    </p>
                  )}
                </CardContent>
              </Card>
            </div>

            {/* Online Payment Widget */}
            {selectedChild && (
              <OnlinePaymentWidget 
                student={{
                  id: selectedChild.id,
                  full_name: selectedChild.full_name,
                  email: selectedChild.email || "",
                  phone: "", // Phone is not in the child data, will be auto-filled by widget
                }}
                onPaymentComplete={() => {
                  // Refresh fee data
                  window.location.reload();
                }}
              />
            )}

            {/* Quick Actions */}
            <Card className="shadow-soft">
              <CardHeader>
                <CardTitle>Quick Actions</CardTitle>
                <CardDescription>Frequently used tools and features</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-4">
                  <button
                    onClick={() => navigate("/messages")}
                    className="flex items-start gap-3 p-4 rounded-lg bg-muted hover:bg-secondary transition-smooth text-left"
                  >
                    <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center flex-shrink-0">
                      <MessageSquare className="w-5 h-5 text-white" />
                    </div>
                    <div>
                      <h3 className="font-semibold text-foreground">Message Teacher</h3>
                      <p className="text-sm text-muted-foreground mt-1">Send messages</p>
                    </div>
                  </button>
                  <button
                    onClick={() => navigate("/announcements")}
                    className="flex items-start gap-3 p-4 rounded-lg bg-muted hover:bg-secondary transition-smooth text-left"
                  >
                    <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-purple-500 to-pink-600 flex items-center justify-center flex-shrink-0">
                      <Megaphone className="w-5 h-5 text-white" />
                    </div>
                    <div>
                      <h3 className="font-semibold text-foreground">Announcements</h3>
                      <p className="text-sm text-muted-foreground mt-1">View updates</p>
                    </div>
                  </button>
                  <button
                    onClick={() => navigate("/parent/fees")}
                    className="flex items-start gap-3 p-4 rounded-lg bg-muted hover:bg-secondary transition-smooth text-left"
                  >
                    <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-green-500 to-teal-600 flex items-center justify-center flex-shrink-0">
                      <DollarSign className="w-5 h-5 text-white" />
                    </div>
                    <div>
                      <h3 className="font-semibold text-foreground">Fee Details</h3>
                      <p className="text-sm text-muted-foreground mt-1">View & pay fees</p>
                    </div>
                  </button>
                  <button
                    onClick={() => navigate("/parent/attendance")}
                    className="flex items-start gap-3 p-4 rounded-lg bg-muted hover:bg-secondary transition-smooth text-left"
                  >
                    <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-orange-500 to-red-600 flex items-center justify-center flex-shrink-0">
                      <Calendar className="w-5 h-5 text-white" />
                    </div>
                    <div>
                      <h3 className="font-semibold text-foreground">Attendance</h3>
                      <p className="text-sm text-muted-foreground mt-1">Track attendance</p>
                    </div>
                  </button>
                </div>
              </CardContent>
            </Card>

            <div className="grid md:grid-cols-2 gap-6">
              {/* Performance Chart */}
              <Card className="shadow-soft">
                <CardHeader>
                  <CardTitle>Academic Performance</CardTitle>
                  <CardDescription>Recent test scores</CardDescription>
                </CardHeader>
                <CardContent>
                  {performanceData && performanceData.length > 0 ? (
                    <ResponsiveContainer width="100%" height={250}>
                      <BarChart data={performanceData}>
                        <CartesianGrid strokeDasharray="3 3" />
                        <XAxis dataKey="name" />
                        <YAxis domain={[0, 100]} />
                        <Tooltip />
                        <Legend />
                        <Bar dataKey="score" fill="hsl(var(--primary))" name="Percentage" />
                      </BarChart>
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
                  <CardDescription>Latest scores and grades</CardDescription>
                </CardHeader>
                <CardContent>
                  <ScrollArea className="h-[250px]">
                    {testResults && testResults.length > 0 ? (
                      <div className="space-y-3">
                        {testResults.slice(0, 5).map((result: any) => (
                          <div key={result.id} className="p-3 rounded-lg border">
                            <div className="flex items-center justify-between mb-2">
                              <div className="flex-1">
                                <div className="font-medium">{result.tests?.title}</div>
                                <div className="text-sm text-muted-foreground">
                                  {result.tests?.subject}
                                </div>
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
                            <div className="flex items-center justify-between text-sm">
                              <span className="text-muted-foreground">
                                {result.obtained_marks}/{result.tests?.total_marks} marks
                              </span>
                              <span className="text-muted-foreground">
                                {format(new Date(result.submitted_at), "PPP")}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-center text-muted-foreground py-8">
                        No test results available
                      </p>
                    )}
                  </ScrollArea>
                </CardContent>
              </Card>

              {/* Attendance Details */}
              <Card className="shadow-soft">
                <CardHeader>
                  <CardTitle>Attendance Overview</CardTitle>
                  <CardDescription>Monthly attendance summary</CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="space-y-4">
                    <div className="flex items-center justify-between p-4 rounded-lg bg-green-50 dark:bg-green-900/20">
                      <div className="flex items-center gap-3">
                        <CheckCircle className="h-8 w-8 text-green-700" />
                        <div>
                          <div className="font-semibold">Present</div>
                          <div className="text-sm text-muted-foreground">Days attended</div>
                        </div>
                      </div>
                      <div className="text-2xl font-bold text-green-700">
                        {attendanceData?.present}
                      </div>
                    </div>

                    <div className="flex items-center justify-between p-4 rounded-lg bg-red-50 dark:bg-red-900/20">
                      <div className="flex items-center gap-3">
                        <AlertCircle className="h-8 w-8 text-red-700" />
                        <div>
                          <div className="font-semibold">Absent</div>
                          <div className="text-sm text-muted-foreground">Days missed</div>
                        </div>
                      </div>
                      <div className="text-2xl font-bold text-red-700">
                        {(attendanceData?.total || 0) - (attendanceData?.present || 0)}
                      </div>
                    </div>

                    {attendanceData && attendanceData.percentage < 75 && (
                      <div className="flex items-center gap-2 p-3 bg-orange-50 dark:bg-orange-900/20 rounded-lg">
                        <AlertCircle className="h-5 w-5 text-orange-700" />
                        <p className="text-sm text-orange-700">
                          Attendance is below 75%. Please ensure regular attendance.
                        </p>
                      </div>
                    )}
                  </div>
                </CardContent>
              </Card>

              {/* Homework Status */}
              <Card className="shadow-soft">
                <CardHeader>
                  <CardTitle>Homework Status</CardTitle>
                  <CardDescription>Assignment completion tracking</CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="space-y-4">
                    <div className="space-y-2">
                      <div className="flex justify-between text-sm">
                        <span>Completion Rate</span>
                        <span className="font-medium">
                          {assignmentsData?.total
                            ? Math.round((assignmentsData.completed / assignmentsData.total) * 100)
                            : 0}%
                        </span>
                      </div>
                      <Progress
                        aria-label="Homework completion rate"
                        value={
                          assignmentsData?.total
                            ? (assignmentsData.completed / assignmentsData.total) * 100
                            : 0
                        }
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-4 pt-4">
                      <div className="p-4 rounded-lg border">
                        <div className="text-2xl font-bold text-green-700">
                          {assignmentsData?.completed}
                        </div>
                        <div className="text-sm text-muted-foreground">Completed</div>
                      </div>
                      <div className="p-4 rounded-lg border">
                        <div className="text-2xl font-bold text-orange-700">
                          {assignmentsData?.pending}
                        </div>
                        <div className="text-sm text-muted-foreground">Pending</div>
                      </div>
                    </div>

                    {assignmentsData && assignmentsData.pending > 0 && (
                      <div className="flex items-center gap-2 p-3 bg-orange-50 dark:bg-orange-900/20 rounded-lg">
                        <Clock className="h-5 w-5 text-orange-700" />
                        <p className="text-sm text-orange-700">
                          {assignmentsData.pending} assignment{assignmentsData.pending > 1 ? "s" : ""} pending submission
                        </p>
                      </div>
                    )}
                  </div>
                </CardContent>
              </Card>
            </div>
          </>
        ) : (
          <Card>
            <CardContent className="py-12 text-center">
              <Users className="h-16 w-16 mx-auto mb-4 text-muted-foreground" />
              <h2 className="text-xl font-semibold mb-2">No Children Found</h2>
              <p className="text-muted-foreground">
                No student records are linked to your account. Please contact the school administration.
              </p>
            </CardContent>
          </Card>
        )}
      </div>
    </DashboardLayout>
  );
};

export default ParentDashboard;