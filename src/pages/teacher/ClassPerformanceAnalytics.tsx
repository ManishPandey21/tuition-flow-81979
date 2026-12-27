import DashboardLayout from "@/components/dashboard/DashboardLayout";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import { csvRow, downloadExcel } from "@/lib/safeSpreadsheet";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { BarChart, Bar, LineChart, Line, PieChart, Pie, Cell, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from "recharts";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Award, TrendingUp, Users } from "lucide-react";
import { Button } from "@/components/ui/button";

interface ClassData {
  id: string;
  name: string;
}

interface StudentPerformance {
  studentId: string;
  studentName: string;
  studentNumber: string;
  averageScore: number;
  testsCompleted: number;
  trend: number;
  rank: number;
}

interface SubjectPerformance {
  subject: string;
  averageScore: number;
  studentsAbove80: number;
  studentsBelow50: number;
  totalStudents: number;
}

export default function ClassPerformanceAnalytics() {
  const user = useCurrentUser();
  const [classes, setClasses] = useState<ClassData[]>([]);
  const [selectedClass, setSelectedClass] = useState<string>("");
  const [studentsPerformance, setStudentsPerformance] = useState<StudentPerformance[]>([]);
  const [subjectPerformance, setSubjectPerformance] = useState<SubjectPerformance[]>([]);
  const [overallStats, setOverallStats] = useState({
    classAverage: 0,
    totalStudents: 0,
    totalTests: 0,
    passRate: 0,
  });
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    loadClasses();
  }, []);

  useEffect(() => {
    if (selectedClass) {
      loadClassPerformance();
    }
  }, [selectedClass]);

  const loadClasses = async () => {
    try {
      const { data } = await supabase
        .from("classes")
        .select("id, name")
        .order("name");

      if (data) {
        setClasses(data);
        if (data.length > 0) {
          setSelectedClass(data[0].id);
        }
      }
    } catch (error) {
      console.error("Error loading classes:", error);
    }
  };

  const loadClassPerformance = async () => {
    try {
      setIsLoading(true);

      // Get all students in the class
      const { data: studentClasses } = await supabase
        .from("student_classes")
        .select(`
          student_id,
          students (
            id,
            full_name,
            student_id
          )
        `)
        .eq("class_id", selectedClass);

      if (!studentClasses) return;

      const studentIds = studentClasses.map((sc) => sc.student_id);

      // Get all test submissions
      const { data: submissions } = await supabase
        .from("test_submissions")
        .select(`
          *,
          tests (
            id,
            subject,
            class_id
          )
        `)
        .in("student_id", studentIds)
        .eq("status", "submitted");

      // Get offline scores
      const { data: offlineScores } = await supabase
        .from("offline_test_scores")
        .select(`
          *,
          tests (
            id,
            subject,
            class_id
          )
        `)
        .in("student_id", studentIds);

      // Process student performance
      const studentPerformanceMap = new Map<string, { scores: number[]; studentData: any }>();

      studentClasses.forEach((sc) => {
        if (sc.students) {
          studentPerformanceMap.set(sc.student_id, {
            scores: [],
            studentData: sc.students,
          });
        }
      });

      submissions?.forEach((sub) => {
        if (sub.percentage !== null && studentPerformanceMap.has(sub.student_id)) {
          studentPerformanceMap.get(sub.student_id)!.scores.push(sub.percentage);
        }
      });

      offlineScores?.forEach((score) => {
        if (score.percentage !== null && studentPerformanceMap.has(score.student_id)) {
          studentPerformanceMap.get(score.student_id)!.scores.push(score.percentage);
        }
      });

      const studentPerformanceArray: StudentPerformance[] = [];
      studentPerformanceMap.forEach((data, studentId) => {
        if (data.scores.length > 0) {
          const average = data.scores.reduce((a, b) => a + b, 0) / data.scores.length;
          const firstHalf = data.scores.slice(0, Math.floor(data.scores.length / 2));
          const secondHalf = data.scores.slice(Math.floor(data.scores.length / 2));
          const trend = secondHalf.length > 0 && firstHalf.length > 0
            ? (secondHalf.reduce((a, b) => a + b, 0) / secondHalf.length) -
              (firstHalf.reduce((a, b) => a + b, 0) / firstHalf.length)
            : 0;

          studentPerformanceArray.push({
            studentId,
            studentName: data.studentData.full_name,
            studentNumber: data.studentData.student_id,
            averageScore: average,
            testsCompleted: data.scores.length,
            trend,
            rank: 0,
          });
        }
      });

      // Assign ranks
      studentPerformanceArray.sort((a, b) => b.averageScore - a.averageScore);
      studentPerformanceArray.forEach((student, index) => {
        student.rank = index + 1;
      });

      setStudentsPerformance(studentPerformanceArray);

      // Process subject performance
      const subjectMap = new Map<string, { scores: number[]; studentIds: Set<string> }>();

      [...(submissions || []), ...(offlineScores || [])].forEach((item) => {
        if (item.tests && item.percentage !== null) {
          const subject = item.tests.subject;
          if (!subjectMap.has(subject)) {
            subjectMap.set(subject, { scores: [], studentIds: new Set() });
          }
          subjectMap.get(subject)!.scores.push(item.percentage);
          subjectMap.get(subject)!.studentIds.add(item.student_id);
        }
      });

      const subjectPerformanceArray: SubjectPerformance[] = [];
      subjectMap.forEach((data, subject) => {
        const average = data.scores.reduce((a, b) => a + b, 0) / data.scores.length;
        subjectPerformanceArray.push({
          subject,
          averageScore: average,
          studentsAbove80: data.scores.filter((s) => s >= 80).length,
          studentsBelow50: data.scores.filter((s) => s < 50).length,
          totalStudents: data.studentIds.size,
        });
      });

      setSubjectPerformance(subjectPerformanceArray);

      // Calculate overall stats
      const allScores = [...(submissions || []), ...(offlineScores || [])].filter(
        (item) => item.percentage !== null
      );
      const classAverage = allScores.length > 0
        ? allScores.reduce((sum, item) => sum + (item.percentage || 0), 0) / allScores.length
        : 0;
      const passRate = allScores.length > 0
        ? (allScores.filter((item) => (item.percentage || 0) >= 50).length / allScores.length) * 100
        : 0;

      setOverallStats({
        classAverage,
        totalStudents: studentClasses.length,
        totalTests: allScores.length,
        passRate,
      });

      setIsLoading(false);
    } catch (error) {
      console.error("Error loading class performance:", error);
      setIsLoading(false);
    }
  };

  const getGradeDistribution = () => {
    const distribution = [
      { grade: "A (80-100)", count: 0, color: "hsl(var(--chart-1))" },
      { grade: "B (60-79)", count: 0, color: "hsl(var(--chart-2))" },
      { grade: "C (50-59)", count: 0, color: "hsl(var(--chart-3))" },
      { grade: "D (40-49)", count: 0, color: "hsl(var(--chart-4))" },
      { grade: "F (<40)", count: 0, color: "hsl(var(--chart-5))" },
    ];

    studentsPerformance.forEach((student) => {
      if (student.averageScore >= 80) distribution[0].count++;
      else if (student.averageScore >= 60) distribution[1].count++;
      else if (student.averageScore >= 50) distribution[2].count++;
      else if (student.averageScore >= 40) distribution[3].count++;
      else distribution[4].count++;
    });

    return distribution;
  };

  const exportReport = () => {
    const csv = [
      ["Rank", "Student ID", "Student Name", "Average Score", "Tests Completed", "Trend"],
      ...studentsPerformance.map((s) => [
        s.rank,
        s.studentNumber,
        s.studentName,
        s.averageScore.toFixed(2),
        s.testsCompleted,
        s.trend > 0 ? `+${s.trend.toFixed(2)}` : s.trend.toFixed(2),
      ]),
    ];

    const csvContent = csv.map(csvRow).join("\n");
    const blob = new Blob([csvContent], { type: "text/csv" });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `class_performance_${new Date().toISOString().split("T")[0]}.csv`;
    a.click();
  };

  if (isLoading && selectedClass) {
    return <div className="flex items-center justify-center h-screen">Loading analytics...</div>;
  }

  return (
    <DashboardLayout role="teacher" user={user}>
      <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-3xl font-bold">Class Performance Analytics</h1>
          <p className="text-muted-foreground">Comprehensive class performance insights</p>
        </div>
        <div className="flex flex-wrap items-center gap-4">
          <Select value={selectedClass} onValueChange={setSelectedClass}>
            <SelectTrigger className="w-[200px]" aria-label="Select class">
              <SelectValue placeholder="Select class" />
            </SelectTrigger>
            <SelectContent>
              {classes.map((cls) => (
                <SelectItem key={cls.id} value={cls.id}>
                  {cls.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button onClick={exportReport}>Export Report</Button>
        </div>
      </div>

      {/* Overall Stats */}
      <div className="grid gap-4 md:grid-cols-4 mb-6">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">Class Average</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{overallStats.classAverage.toFixed(1)}%</div>
            <p className="text-xs text-muted-foreground">{overallStats.totalTests} total tests</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">Total Students</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center gap-2">
              <Users className="h-5 w-5 text-muted-foreground" />
              <div className="text-2xl font-bold">{overallStats.totalStudents}</div>
            </div>
            <p className="text-xs text-muted-foreground">Active students</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">Pass Rate</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{overallStats.passRate.toFixed(1)}%</div>
            <p className="text-xs text-muted-foreground">Students passing (≥50%)</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">Top Performer</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center gap-2">
              <Award className="h-5 w-5 text-yellow-800" />
              <div className="text-2xl font-bold">
                {studentsPerformance[0]?.averageScore.toFixed(1) || "N/A"}%
              </div>
            </div>
            <p className="text-xs text-muted-foreground truncate">
              {studentsPerformance[0]?.studentName || "No data"}
            </p>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 md:grid-cols-2 mb-6">
        <Card>
          <CardHeader>
            <CardTitle>Grade Distribution</CardTitle>
            <CardDescription>Student distribution by grade ranges</CardDescription>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={300}>
              <PieChart>
                <Pie
                  data={getGradeDistribution()}
                  dataKey="count"
                  nameKey="grade"
                  cx="50%"
                  cy="50%"
                  outerRadius={100}
                  label
                  labelLine={{ "aria-label": undefined }}
                >
                  {getGradeDistribution().map((entry, index) => (
                    <Cell key={`cell-${index}`} aria-label={`${entry.grade}: ${entry.count}`} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Subject Performance</CardTitle>
            <CardDescription>Average scores by subject</CardDescription>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={300}>
              <BarChart data={subjectPerformance}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="subject" />
                <YAxis domain={[0, 100]} />
                <Tooltip />
                <Bar dataKey="averageScore" fill="hsl(var(--primary))" />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      {/* Top Performers */}
      <Card className="mb-6">
        <CardHeader>
          <CardTitle>Top 10 Performers</CardTitle>
          <CardDescription>Students with highest average scores</CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Rank</TableHead>
                <TableHead>Student ID</TableHead>
                <TableHead>Name</TableHead>
                <TableHead>Average Score</TableHead>
                <TableHead>Tests Completed</TableHead>
                <TableHead>Trend</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {studentsPerformance.slice(0, 10).map((student) => (
                <TableRow key={student.studentId}>
                  <TableCell>
                    <div className="flex items-center gap-2">
                      {student.rank <= 3 && <Award className="h-4 w-4 text-yellow-800" />}
                      {student.rank}
                    </div>
                  </TableCell>
                  <TableCell>{student.studentNumber}</TableCell>
                  <TableCell>{student.studentName}</TableCell>
                  <TableCell>
                    <Badge variant={student.averageScore >= 80 ? "default" : "secondary"}>
                      {student.averageScore.toFixed(1)}%
                    </Badge>
                  </TableCell>
                  <TableCell>{student.testsCompleted}</TableCell>
                  <TableCell>
                    <div className="flex items-center gap-1">
                      {student.trend > 0 ? (
                        <>
                          <TrendingUp className="h-4 w-4 text-green-700" />
                          <span className="text-green-700">+{student.trend.toFixed(1)}%</span>
                        </>
                      ) : student.trend < 0 ? (
                        <>
                          <span className="text-red-700">{student.trend.toFixed(1)}%</span>
                        </>
                      ) : (
                        <span className="text-muted-foreground">-</span>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* Subject Details */}
      <Card>
        <CardHeader>
          <CardTitle>Subject Performance Details</CardTitle>
          <CardDescription>Detailed breakdown by subject</CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Subject</TableHead>
                <TableHead>Class Average</TableHead>
                <TableHead>Students ≥80%</TableHead>
                <TableHead>Students &lt;50%</TableHead>
                <TableHead>Total Students</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {subjectPerformance.map((subject) => (
                <TableRow key={subject.subject}>
                  <TableCell className="font-medium">{subject.subject}</TableCell>
                  <TableCell>
                    <Badge variant={subject.averageScore >= 70 ? "default" : "secondary"}>
                      {subject.averageScore.toFixed(1)}%
                    </Badge>
                  </TableCell>
                  <TableCell>{subject.studentsAbove80}</TableCell>
                  <TableCell>
                    {subject.studentsBelow50 > 0 ? (
                      <Badge variant="destructive">{subject.studentsBelow50}</Badge>
                    ) : (
                      <span>0</span>
                    )}
                  </TableCell>
                  <TableCell>{subject.totalStudents}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </DashboardLayout>
  );
}
