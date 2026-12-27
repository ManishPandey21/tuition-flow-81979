import DashboardLayout from "@/components/dashboard/DashboardLayout";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { LineChart, Line, BarChart, Bar, RadarChart, Radar, PolarGrid, PolarAngleAxis, PolarRadiusAxis, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from "recharts";
import { TrendingUp, TrendingDown, Award, AlertCircle } from "lucide-react";
import { Badge } from "@/components/ui/badge";

interface PerformanceData {
  testId: string;
  testTitle: string;
  subject: string;
  topic: string;
  date: string;
  percentage: number;
  grade: string;
  classAverage: number;
}

interface SubjectStats {
  subject: string;
  averageScore: number;
  testsCount: number;
  trend: number;
  weakTopics: string[];
}

export default function PerformanceAnalytics() {
  const user = useCurrentUser();
  const [performanceData, setPerformanceData] = useState<PerformanceData[]>([]);
  const [subjectStats, setSubjectStats] = useState<SubjectStats[]>([]);
  const [overallStats, setOverallStats] = useState({
    averageScore: 0,
    totalTests: 0,
    improvement: 0,
    rank: 0,
    totalStudents: 0,
  });
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    loadPerformanceData();
  }, []);

  const loadPerformanceData = async () => {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      // Get student record
      const { data: student } = await supabase
        .from("students")
        .select("id, student_id")
        .eq("user_id", user.id)
        .single();

      if (!student) return;

      // Get test submissions
      const { data: submissions } = await supabase
        .from("test_submissions")
        .select(`
          *,
          tests (
            id,
            title,
            subject,
            topic,
            class_id,
            created_at
          )
        `)
        .eq("student_id", student.id)
        .eq("status", "submitted")
        .order("submitted_at", { ascending: true });

      // Get offline test scores
      const { data: offlineScores } = await supabase
        .from("offline_test_scores")
        .select(`
          *,
          tests (
            id,
            title,
            subject,
            topic,
            class_id,
            created_at
          )
        `)
        .eq("student_id", student.id)
        .order("created_at", { ascending: true });

      // Combine and process data
      const allPerformance: PerformanceData[] = [];

      // Process submissions
      for (const sub of submissions || []) {
        if (sub.tests) {
          // Calculate class average
          const { data: classSubmissions } = await supabase
            .from("test_submissions")
            .select("percentage")
            .eq("test_id", sub.tests.id)
            .eq("status", "submitted")
            .not("percentage", "is", null);

          const classAvg = classSubmissions
            ? classSubmissions.reduce((sum, s) => sum + (s.percentage || 0), 0) / classSubmissions.length
            : 0;

          allPerformance.push({
            testId: sub.tests.id,
            testTitle: sub.tests.title,
            subject: sub.tests.subject,
            topic: sub.tests.topic || "",
            date: sub.submitted_at || sub.tests.created_at,
            percentage: sub.percentage || 0,
            grade: sub.grade || "",
            classAverage: classAvg,
          });
        }
      }

      // Process offline scores
      for (const score of offlineScores || []) {
        if (score.tests) {
          const { data: classScores } = await supabase
            .from("offline_test_scores")
            .select("percentage")
            .eq("test_id", score.tests.id);

          const classAvg = classScores
            ? classScores.reduce((sum, s) => sum + (s.percentage || 0), 0) / classScores.length
            : 0;

          allPerformance.push({
            testId: score.tests.id,
            testTitle: score.tests.title,
            subject: score.tests.subject,
            topic: score.tests.topic || "",
            date: score.created_at || score.tests.created_at,
            percentage: score.percentage || 0,
            grade: score.grade || "",
            classAverage: classAvg,
          });
        }
      }

      setPerformanceData(allPerformance);

      // Calculate subject-wise stats
      const subjectMap = new Map<string, { scores: number[]; topics: Map<string, number[]> }>();
      
      allPerformance.forEach((perf) => {
        if (!subjectMap.has(perf.subject)) {
          subjectMap.set(perf.subject, { scores: [], topics: new Map() });
        }
        const subjectData = subjectMap.get(perf.subject)!;
        subjectData.scores.push(perf.percentage);
        
        if (perf.topic) {
          if (!subjectData.topics.has(perf.topic)) {
            subjectData.topics.set(perf.topic, []);
          }
          subjectData.topics.get(perf.topic)!.push(perf.percentage);
        }
      });

      const subjectStatsArray: SubjectStats[] = [];
      subjectMap.forEach((data, subject) => {
        const average = data.scores.reduce((a, b) => a + b, 0) / data.scores.length;
        const firstHalf = data.scores.slice(0, Math.floor(data.scores.length / 2));
        const secondHalf = data.scores.slice(Math.floor(data.scores.length / 2));
        const trend = secondHalf.length > 0
          ? (secondHalf.reduce((a, b) => a + b, 0) / secondHalf.length) -
            (firstHalf.reduce((a, b) => a + b, 0) / firstHalf.length)
          : 0;

        const weakTopics: string[] = [];
        data.topics.forEach((scores, topic) => {
          const topicAvg = scores.reduce((a, b) => a + b, 0) / scores.length;
          if (topicAvg < 60) {
            weakTopics.push(topic);
          }
        });

        subjectStatsArray.push({
          subject,
          averageScore: average,
          testsCount: data.scores.length,
          trend,
          weakTopics,
        });
      });

      setSubjectStats(subjectStatsArray);

      // Calculate overall stats
      const totalTests = allPerformance.length;
      const averageScore = totalTests > 0
        ? allPerformance.reduce((sum, p) => sum + p.percentage, 0) / totalTests
        : 0;

      const firstHalf = allPerformance.slice(0, Math.floor(totalTests / 2));
      const secondHalf = allPerformance.slice(Math.floor(totalTests / 2));
      const improvement = secondHalf.length > 0
        ? (secondHalf.reduce((sum, p) => sum + p.percentage, 0) / secondHalf.length) -
          (firstHalf.reduce((sum, p) => sum + p.percentage, 0) / firstHalf.length)
        : 0;

      setOverallStats({
        averageScore,
        totalTests,
        improvement,
        rank: 0,
        totalStudents: 0,
      });

      setIsLoading(false);
    } catch (error) {
      console.error("Error loading performance data:", error);
      setIsLoading(false);
    }
  };

  const getTimeSeriesData = () => {
    return performanceData.map((p) => ({
      date: new Date(p.date).toLocaleDateString("en-US", { month: "short", day: "numeric" }),
      score: p.percentage,
      classAvg: p.classAverage,
    }));
  };

  const getSubjectChartData = () => {
    return subjectStats.map((s) => ({
      subject: s.subject,
      score: s.averageScore,
    }));
  };

  const getRadarData = () => {
    return subjectStats.map((s) => ({
      subject: s.subject.substring(0, 10),
      score: s.averageScore,
    }));
  };

  if (isLoading) {
    return <div className="flex items-center justify-center h-screen">Loading analytics...</div>;
  }

  return (
    <DashboardLayout role="student" user={user}>
      <div className="mb-6">
        <h1 className="text-3xl font-bold">Performance Analytics</h1>
        <p className="text-muted-foreground">Track your academic progress and identify areas for improvement</p>
      </div>

      {/* Overall Stats */}
      <div className="grid gap-4 md:grid-cols-4 mb-6">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">Overall Average</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{overallStats.averageScore.toFixed(1)}%</div>
            <p className="text-xs text-muted-foreground">{overallStats.totalTests} tests taken</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">Improvement Trend</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center gap-2">
              <div className="text-2xl font-bold">
                {overallStats.improvement > 0 ? "+" : ""}{overallStats.improvement.toFixed(1)}%
              </div>
              {overallStats.improvement > 0 ? (
                <TrendingUp className="h-5 w-5 text-green-700" />
              ) : (
                <TrendingDown className="h-5 w-5 text-red-700" />
              )}
            </div>
            <p className="text-xs text-muted-foreground">Recent performance change</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">Best Subject</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {subjectStats.length > 0
                ? subjectStats.reduce((best, s) => (s.averageScore > best.averageScore ? s : best)).subject
                : "N/A"}
            </div>
            <p className="text-xs text-muted-foreground">
              {subjectStats.length > 0
                ? `${subjectStats.reduce((best, s) => (s.averageScore > best.averageScore ? s : best)).averageScore.toFixed(1)}% avg`
                : "No data"}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">Areas to Improve</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {subjectStats.reduce((count, s) => count + s.weakTopics.length, 0)}
            </div>
            <p className="text-xs text-muted-foreground">Topics need attention</p>
          </CardContent>
        </Card>
      </div>

      <Tabs defaultValue="trends" className="space-y-6">
        <TabsList className="h-auto max-w-full flex-wrap justify-start">
          <TabsTrigger value="trends">Performance Trends</TabsTrigger>
          <TabsTrigger value="subjects">Subject Analysis</TabsTrigger>
          <TabsTrigger value="comparison">vs Class Average</TabsTrigger>
          <TabsTrigger value="weak-areas">Weak Areas</TabsTrigger>
        </TabsList>

        <TabsContent value="trends">
          <Card>
            <CardHeader>
              <CardTitle>Performance Over Time</CardTitle>
              <CardDescription>Track your score progression across all tests</CardDescription>
            </CardHeader>
            <CardContent>
              <ResponsiveContainer width="100%" height={400}>
                <LineChart data={getTimeSeriesData()}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="date" />
                  <YAxis domain={[0, 100]} />
                  <Tooltip />
                  <Legend />
                  <Line type="monotone" dataKey="score" stroke="hsl(var(--primary))" name="Your Score" strokeWidth={2} />
                  <Line type="monotone" dataKey="classAvg" stroke="hsl(var(--muted-foreground))" name="Class Average" strokeDasharray="5 5" />
                </LineChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="subjects">
          <div className="grid gap-6 md:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Subject-wise Performance</CardTitle>
                <CardDescription>Average scores by subject</CardDescription>
              </CardHeader>
              <CardContent>
                <ResponsiveContainer width="100%" height={300}>
                  <BarChart data={getSubjectChartData()}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="subject" />
                    <YAxis domain={[0, 100]} />
                    <Tooltip />
                    <Bar dataKey="score" fill="hsl(var(--primary))" />
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Subject Radar</CardTitle>
                <CardDescription>Holistic view of subject performance</CardDescription>
              </CardHeader>
              <CardContent>
                <ResponsiveContainer width="100%" height={300}>
                  <RadarChart data={getRadarData()}>
                    <PolarGrid />
                    <PolarAngleAxis dataKey="subject" />
                    <PolarRadiusAxis domain={[0, 100]} />
                    <Radar dataKey="score" stroke="hsl(var(--primary))" fill="hsl(var(--primary))" fillOpacity={0.6} />
                  </RadarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>

            <Card className="md:col-span-2">
              <CardHeader>
                <CardTitle>Subject Trends</CardTitle>
                <CardDescription>Recent performance trends by subject</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  {subjectStats.map((stat) => (
                    <div key={stat.subject} className="flex items-center justify-between">
                      <div className="space-y-1">
                        <div className="font-medium">{stat.subject}</div>
                        <div className="text-sm text-muted-foreground">
                          {stat.averageScore.toFixed(1)}% average • {stat.testsCount} tests
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        {stat.trend > 0 ? (
                          <>
                            <Badge variant="default" className="bg-green-700">
                              <TrendingUp className="h-3 w-3 mr-1" />
                              +{stat.trend.toFixed(1)}%
                            </Badge>
                          </>
                        ) : stat.trend < 0 ? (
                          <>
                            <Badge variant="destructive">
                              <TrendingDown className="h-3 w-3 mr-1" />
                              {stat.trend.toFixed(1)}%
                            </Badge>
                          </>
                        ) : (
                          <Badge variant="secondary">Stable</Badge>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="comparison">
          <Card>
            <CardHeader>
              <CardTitle>Performance vs Class Average</CardTitle>
              <CardDescription>Compare your performance with class average</CardDescription>
            </CardHeader>
            <CardContent>
              <ResponsiveContainer width="100%" height={400}>
                <BarChart data={performanceData.slice(-10)}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="testTitle" angle={-45} textAnchor="end" height={100} />
                  <YAxis domain={[0, 100]} />
                  <Tooltip />
                  <Legend />
                  <Bar dataKey="percentage" fill="hsl(var(--primary))" name="Your Score" />
                  <Bar dataKey="classAverage" fill="hsl(var(--muted-foreground))" name="Class Average" />
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="weak-areas">
          <Card>
            <CardHeader>
              <CardTitle>Areas Needing Attention</CardTitle>
              <CardDescription>Topics and subjects where you can improve</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-6">
                {subjectStats
                  .filter((s) => s.weakTopics.length > 0 || s.averageScore < 60)
                  .map((stat) => (
                    <div key={stat.subject} className="space-y-3">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <AlertCircle className="h-5 w-5 text-orange-700" />
                          <h3 className="font-semibold">{stat.subject}</h3>
                        </div>
                        <Badge variant={stat.averageScore < 50 ? "destructive" : "secondary"}>
                          {stat.averageScore.toFixed(1)}% avg
                        </Badge>
                      </div>
                      {stat.weakTopics.length > 0 && (
                        <div>
                          <p className="text-sm text-muted-foreground mb-2">Weak Topics:</p>
                          <div className="flex flex-wrap gap-2">
                            {stat.weakTopics.map((topic) => (
                              <Badge key={topic} variant="outline">
                                {topic}
                              </Badge>
                            ))}
                          </div>
                        </div>
                      )}
                      <p className="text-sm text-muted-foreground">
                        Recommendation: Focus on practice and review for these topics
                      </p>
                    </div>
                  ))}
                {subjectStats.filter((s) => s.weakTopics.length > 0 || s.averageScore < 60).length === 0 && (
                  <div className="text-center py-8">
                    <Award className="h-12 w-12 mx-auto mb-4 text-green-700" />
                    <h3 className="font-semibold text-lg mb-2">Great Job!</h3>
                    <p className="text-muted-foreground">
                      You're performing well across all subjects. Keep up the excellent work!
                    </p>
                  </div>
                )}
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </DashboardLayout>
  );
}
