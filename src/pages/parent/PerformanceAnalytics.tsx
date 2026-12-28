import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import DashboardLayout from "@/components/dashboard/DashboardLayout";
import { useToast } from "@/hooks/use-toast";
import { ensureUserRole } from "@/lib/auth/ensureUserRole";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, LineChart, Line } from "recharts";
import { TrendingUp, Award, BookOpen } from "lucide-react";

export default function PerformanceAnalytics() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState<any>(null);
  const [children, setChildren] = useState<any[]>([]);
  const [selectedChildId, setSelectedChildId] = useState<string | null>(null);
  const [testResults, setTestResults] = useState<any[]>([]);
  const [offlineScores, setOfflineScores] = useState<any[]>([]);
  const [academicHistory, setAcademicHistory] = useState<any[]>([]);

  useEffect(() => {
    checkAuth();
  }, []);

  useEffect(() => {
    if (selectedChildId) {
      fetchPerformanceData();
    }
  }, [selectedChildId]);

  const checkAuth = async () => {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) {
      navigate("/auth");
      return;
    }
    await ensureUserRole(session.user, "parent");
    setUser(session.user);
    await fetchChildren(session.user.id);
  };

  const fetchChildren = async (userId: string) => {
    try {
      const { data, error } = await supabase
        .from("parents")
        .select(`
          id,
          student_id,
          students:students!parents_student_id_fkey (
            id,
            student_id,
            full_name,
            grade
          )
        `)
        .eq("user_id", userId);

      if (error) throw error;

      if (data && data.length > 0) {
        setChildren(data);
        setSelectedChildId(data[0].student_id);
      } else {
        toast({ 
          title: "No children found", 
          description: "Please contact the school to link your account",
          variant: "destructive" 
        });
      }
    } catch (err: any) {
      toast({ 
        title: "Error loading data", 
        description: err.message || "Failed to fetch children information",
        variant: "destructive" 
      });
    } finally {
      setLoading(false);
    }
  };

  const fetchPerformanceData = async () => {
    setLoading(true);

    try {
      // Fetch test submissions
      const { data: tests, error: testsError } = await supabase
        .from("test_submissions")
        .select(`
          *,
          tests (
            title,
            subject,
            total_marks
          )
        `)
        .eq("student_id", selectedChildId)
        .order("submitted_at", { ascending: false });

      if (testsError) throw testsError;
      setTestResults(tests || []);

      // Fetch offline scores
      const { data: offline, error: offlineError } = await supabase
        .from("offline_test_scores")
        .select("*")
        .eq("student_id", selectedChildId)
        .order("created_at", { ascending: false });

      if (offlineError) throw offlineError;
      setOfflineScores(offline || []);

      // Fetch academic history
      const { data: history, error: historyError } = await supabase
        .from("academic_history")
        .select("*")
        .eq("student_id", selectedChildId)
        .order("academic_year", { ascending: true });

      if (historyError) throw historyError;
      setAcademicHistory(history || []);
    } catch (err: any) {
      toast({ 
        title: "Error loading performance data", 
        description: err.message || "Failed to fetch performance information",
        variant: "destructive" 
      });
    } finally {
      setLoading(false);
    }
  };

  const selectedChild = children.find((c) => c.student_id === selectedChildId);

  // Tests still waiting for marks don't count towards averages.
  const markedTests = testResults.filter((test) => test.obtained_marks != null && test.tests?.total_marks > 0);
  const percentOf = (test: any) => (test.obtained_marks / test.tests.total_marks) * 100;

  // Calculate subject-wise performance
  const subjectPerformance = markedTests.reduce((acc: any, test) => {
    const subject = test.tests?.subject || "Unknown";
    if (!acc[subject]) {
      acc[subject] = { subject, totalMarks: 0, obtainedMarks: 0, count: 0 };
    }
    acc[subject].totalMarks += test.tests.total_marks;
    acc[subject].obtainedMarks += test.obtained_marks;
    acc[subject].count += 1;
    return acc;
  }, {});

  const subjectData = Object.values(subjectPerformance).map((item: any) => ({
    subject: item.subject,
    percentage: Number(((item.obtainedMarks / item.totalMarks) * 100).toFixed(1)),
  }));

  // Calculate overall average
  const overallAverage = markedTests.length > 0
    ? (markedTests.reduce((sum, test) => sum + percentOf(test), 0) / markedTests.length).toFixed(1)
    : 0;

  if (loading) {
    return (
      <DashboardLayout role="parent" user={user}>
        <Skeleton className="h-10 w-48 mb-6" />
        <Skeleton className="h-96 w-full" />
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout role="parent" user={user}>
      <div className="mb-6">
        <h1 className="text-3xl font-bold">Performance Analytics</h1>
        <p className="text-muted-foreground">
          Detailed performance analysis for {selectedChild?.students?.full_name}
        </p>
      </div>

          {children.length > 1 && (
            <Card className="mb-6">
              <CardHeader>
                <CardTitle>Select Child</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="flex gap-2 flex-wrap">
                  {children.map((child) => (
                    <Button
                      key={child.student_id}
                      variant={selectedChildId === child.student_id ? "default" : "outline"}
                      onClick={() => setSelectedChildId(child.student_id)}
                    >
                      {child.students?.full_name}
                    </Button>
                  ))}
                </div>
              </CardContent>
            </Card>
          )}

          <div className="grid gap-6 md:grid-cols-3 mb-6">
            <Card>
              <CardHeader>
                <CardTitle className="text-sm font-medium flex items-center gap-2">
                  <TrendingUp className="h-4 w-4" />
                  Overall Average
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{overallAverage}%</div>
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle className="text-sm font-medium flex items-center gap-2">
                  <Award className="h-4 w-4" />
                  Tests Taken
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{testResults.length}</div>
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle className="text-sm font-medium flex items-center gap-2">
                  <BookOpen className="h-4 w-4" />
                  Latest GPA
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">
                  {academicHistory.length > 0 ? academicHistory[academicHistory.length - 1].gpa || "N/A" : "N/A"}
                </div>
              </CardContent>
            </Card>
          </div>

          <Card className="mb-6">
            <CardHeader>
              <CardTitle>Subject-wise Performance</CardTitle>
            </CardHeader>
            <CardContent>
              <ResponsiveContainer width="100%" height={300}>
                <BarChart data={subjectData}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="subject" />
                  <YAxis />
                  <Tooltip />
                  <Legend />
                  <Bar dataKey="percentage" fill="hsl(var(--primary))" name="Percentage" />
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>

          <Card className="mb-6">
            <CardHeader>
              <CardTitle>Academic Progress Over Time</CardTitle>
            </CardHeader>
            <CardContent>
              {academicHistory.length > 0 ? (
                <ResponsiveContainer width="100%" height={300}>
                  <LineChart data={academicHistory}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="academic_year" />
                    <YAxis />
                    <Tooltip />
                    <Legend />
                    <Line type="monotone" dataKey="gpa" stroke="hsl(var(--primary))" name="GPA" />
                  </LineChart>
                </ResponsiveContainer>
              ) : (
                <p className="text-muted-foreground text-center py-8">No academic history available</p>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Recent Test Results</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-3">
                {testResults.slice(0, 5).map((test) => (
                  <div key={test.id} className="flex items-center justify-between p-4 border rounded-lg">
                    <div>
                      <p className="font-medium">{test.tests?.title || "Test"}</p>
                      <p className="text-sm text-muted-foreground">{test.tests?.subject || "N/A"}</p>
                    </div>
                    <div className="text-right">
                      {markedTests.includes(test) ? (
                        <>
                          <p className="font-bold">{test.obtained_marks}/{test.tests.total_marks}</p>
                          <p className="text-sm text-muted-foreground">{percentOf(test).toFixed(1)}%</p>
                        </>
                      ) : (
                        <p className="text-sm text-muted-foreground">Not marked yet</p>
                      )}
                    </div>
                  </div>
                ))}
                {testResults.length === 0 && (
                  <p className="text-muted-foreground text-center py-8">No test results available</p>
                )}
              </div>
              </CardContent>
            </Card>
    </DashboardLayout>
  );
}
