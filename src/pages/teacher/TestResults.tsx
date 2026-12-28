import { csvRow, downloadExcel } from "@/lib/safeSpreadsheet";
import { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import DashboardLayout from "@/components/dashboard/DashboardLayout";
import { usePortalRole } from "@/components/RequireRole";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import { useToast } from "@/hooks/use-toast";
import { ArrowLeft, FileText, Download } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { average } from "@/lib/testResults";

interface Submission {
  id: string;
  student_id: string;
  status: string;
  obtained_marks: number;
  total_marks: number;
  percentage: number;
  grade: string;
  students: {
    full_name: string;
    student_id: string;
  };
}

const STATUS_LABELS: Record<string, string> = {
  in_progress: "In progress",
  submitted: "Awaiting marking",
  graded: "Marked",
  offline: "Offline",
};

const isMarked = (submission: Submission) => submission.status === "graded" || submission.status === "offline";

const SCORE_BANDS = [
  { label: "90-100%", from: 90, to: Infinity },
  { label: "80-89%", from: 80, to: 90 },
  { label: "70-79%", from: 70, to: 80 },
  { label: "60-69%", from: 60, to: 70 },
  { label: "Below 60%", from: -Infinity, to: 60 },
];

interface TestStats {
  totalStudents: number;
  marked: number;
  waiting: number;
  inProgress: number;
  averageScore: number;
  highestScore: number;
  lowestScore: number;
}

export default function TestResults() {
  const { testId } = useParams();
  const navigate = useNavigate();
  const { toast } = useToast();
  const user = useCurrentUser();
  const role = usePortalRole();
  const testList = `/${role}/tests`;

  const [test, setTest] = useState<any>(null);
  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [stats, setStats] = useState<TestStats>({
    totalStudents: 0,
    marked: 0,
    waiting: 0,
    inProgress: 0,
    averageScore: 0,
    highestScore: 0,
    lowestScore: 0,
  });
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    if (testId) {
      loadTestResults();
    }
  }, [testId]);

  const loadTestResults = async () => {
    try {
      // Get test details
      const { data: testData, error: testError } = await supabase
        .from("tests")
        .select("*, classes(name)")
        .eq("id", testId)
        .single();

      if (testError) throw testError;
      setTest(testData);

      // Get submissions
      const { data: submissionsData, error: submissionsError } = await supabase
        .from("test_submissions")
        .select(`
          *,
          students(full_name, student_id)
        `)
        .eq("test_id", testId)
        .order("submitted_at", { ascending: false, nullsFirst: false });

      if (submissionsError) throw submissionsError;

      const { data: offlineData, error: offlineError } = await supabase
        .from("offline_test_scores")
        .select("*, students(full_name, student_id)")
        .eq("test_id", testId);
      if (offlineError) throw offlineError;

      const results: Submission[] = [
        ...submissionsData,
        ...offlineData.map((score) => ({ ...score, status: "offline" })),
      ];
      setSubmissions(results);

      // Calculate statistics
      const scores = results.filter(isMarked).map((s) => Number(s.percentage ?? 0));

      setStats({
        totalStudents: new Set(results.map((s) => s.student_id)).size,
        marked: scores.length,
        waiting: results.filter((s) => s.status === "submitted").length,
        inProgress: results.filter((s) => s.status === "in_progress").length,
        averageScore: average(scores),
        highestScore: scores.length > 0 ? Math.max(...scores) : 0,
        lowestScore: scores.length > 0 ? Math.min(...scores) : 0,
      });

    } catch (error: any) {
      toast({
        title: "Error",
        description: error.message,
        variant: "destructive",
      });
    } finally {
      setIsLoading(false);
    }
  };

  const getGradeBadgeVariant = (grade: string) => {
    if (!grade) return "secondary";
    if (grade === "A" || grade === "A+") return "default";
    if (grade === "B" || grade === "B+") return "secondary";
    return "outline";
  };

  const exportResults = () => {
    const csv = [
      ["Student ID", "Student Name", "Status", "Obtained Marks", "Total Marks", "Percentage", "Grade"],
      ...submissions.map((s) => [
        s.students.student_id,
        s.students.full_name,
        STATUS_LABELS[s.status] ?? s.status,
        s.obtained_marks ?? "-",
        s.total_marks,
        s.percentage != null ? `${s.percentage.toFixed(2)}%` : "-",
        s.grade || "-",
      ]),
    ];

    const csvContent = csv.map(csvRow).join("\n");
    const blob = new Blob([csvContent], { type: "text/csv" });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${test?.title}_results.csv`;
    a.click();
  };

  if (isLoading) {
    return <DashboardLayout role={role} user={user}><p role="status" className="text-muted-foreground">Loading...</p></DashboardLayout>;
  }

  if (!test) {
    return (
      <DashboardLayout role={role} user={user}>
        <h1 className="text-3xl font-bold">Test not found</h1>
        <p className="mt-2 text-muted-foreground">It may have been deleted, or it belongs to a class you don't teach.</p>
        <Button className="mt-4" onClick={() => navigate(testList)}>Back to tests</Button>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout role={role} user={user}>
    <div>
      <div className="flex items-center gap-4 mb-6">
        <Button aria-label="Go back" variant="ghost" size="icon" onClick={() => navigate(testList)}>
          <ArrowLeft className="h-4 w-4" />
        </Button>
        <div className="flex-1">
          <h1 className="text-3xl font-bold">{test?.title}</h1>
          <p className="text-muted-foreground">
            {test?.subject} • {test?.classes?.name}
          </p>
        </div>
        <Button onClick={exportResults}>
          <Download className="mr-2 h-4 w-4" />
          Export Results
        </Button>
      </div>

      <Tabs defaultValue="overview" className="space-y-6">
        <TabsList>
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="submissions">Submissions</TabsTrigger>
          <TabsTrigger value="analytics">Analytics</TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="space-y-6">
          <div className="grid gap-4 md:grid-cols-3">
            <Card>
              <CardHeader>
                <CardTitle className="text-sm font-medium">Students Who Took It</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{stats.totalStudents}</div>
                <p className="text-xs text-muted-foreground">
                  {stats.marked} marked, {stats.waiting} awaiting marking, {stats.inProgress} in progress
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-sm font-medium">Average Score</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{stats.averageScore.toFixed(2)}%</div>
                <p className="text-xs text-muted-foreground">Marked results only</p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-sm font-medium">Score Range</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">
                  {stats.lowestScore.toFixed(0)}% - {stats.highestScore.toFixed(0)}%
                </div>
                <p className="text-xs text-muted-foreground">Lowest to highest</p>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="submissions">
          <Card>
            <CardHeader>
              <CardTitle>Student Submissions</CardTitle>
              <CardDescription>
                View and manage individual student submissions
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Student ID</TableHead>
                    <TableHead>Student Name</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Marks</TableHead>
                    <TableHead>Percentage</TableHead>
                    <TableHead>Grade</TableHead>
                    <TableHead>Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {submissions.map((submission) => (
                    <TableRow key={submission.id}>
                      <TableCell>{submission.students.student_id}</TableCell>
                      <TableCell>{submission.students.full_name}</TableCell>
                      <TableCell>
                        <Badge
                          variant={
                            submission.status === "submitted"
                              ? "default"
                              : submission.status === "graded"
                              ? "secondary"
                              : "outline"
                          }
                        >
                          {STATUS_LABELS[submission.status] ?? submission.status}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        {submission.obtained_marks !== null
                          ? `${submission.obtained_marks}/${submission.total_marks}`
                          : "-"}
                      </TableCell>
                      <TableCell>
                        {submission.percentage !== null
                          ? `${submission.percentage.toFixed(2)}%`
                          : "-"}
                      </TableCell>
                      <TableCell>
                        {submission.grade && (
                          <Badge variant={getGradeBadgeVariant(submission.grade)}>
                            {submission.grade}
                          </Badge>
                        )}
                      </TableCell>
                      <TableCell>
                        <Button aria-label={submission.status === "offline" ? "Edit offline scores" : "Open submission"}
                          variant="ghost"
                          size="sm"
                          onClick={() =>
                            navigate(
                              submission.status === "offline"
                                ? `/teacher/offline-scores/${testId}`
                                : `/teacher/test-results/${testId}/submission/${submission.id}`
                            )
                          }
                        >
                          <FileText className="h-4 w-4" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="analytics">
          <Card>
            <CardHeader>
              <CardTitle>Performance Analytics</CardTitle>
              <CardDescription>Detailed analysis of test performance</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                <div>
                  <h3 className="font-semibold mb-2">Score Distribution</h3>
                  <div className="space-y-2">
                    {SCORE_BANDS.map((band) => {
                      const marked = submissions.filter(isMarked);
                      const count = marked.filter((s) => s.percentage >= band.from && s.percentage < band.to).length;
                      return (
                        <div key={band.label} className="flex items-center gap-2">
                          <div className="w-24 text-sm">{band.label}</div>
                          <div className="flex-1 bg-secondary rounded-full h-2">
                            <div
                              className={`${band.to === 60 ? "bg-destructive" : "bg-primary"} h-2 rounded-full`}
                              style={{ width: `${marked.length ? (count / marked.length) * 100 : 0}%` }}
                            />
                          </div>
                          <div className="w-12 text-sm text-right">{count}</div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
    </DashboardLayout>
  );
}
