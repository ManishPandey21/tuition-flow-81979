import { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import DashboardLayout from "@/components/dashboard/DashboardLayout";
import { usePortalRole } from "@/components/RequireRole";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import { useToast } from "@/hooks/use-toast";
import { ArrowLeft, Save } from "lucide-react";
import { letterGrade, marksInRange } from "@/lib/testResults";

interface Student {
  id: string;
  full_name: string;
  student_id: string;
}

interface Score {
  student_id: string;
  obtained_marks?: number;
  remarks: string;
}

export default function OfflineScoreEntry() {
  const { testId } = useParams();
  const navigate = useNavigate();
  const { toast } = useToast();
  const user = useCurrentUser();
  const role = usePortalRole();
  const testList = `/${role}/tests`;

  const [test, setTest] = useState<any>(null);
  const [students, setStudents] = useState<Student[]>([]);
  const [scores, setScores] = useState<Record<string, Score>>({});
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (testId) {
      loadTestAndStudents();
    }
  }, [testId]);

  const loadTestAndStudents = async () => {
    try {
      // Get test details
      const { data: testData, error: testError } = await supabase
        .from("tests")
        .select("*, classes(id, name)")
        .eq("id", testId)
        .single();

      if (testError) throw testError;
      setTest(testData);

      // Get students in the class
      const { data: studentsData, error: studentsError } = await supabase
        .from("student_classes")
        .select(`
          students(id, full_name, student_id)
        `)
        .eq("class_id", testData.class_id);

      if (studentsError) throw studentsError;

      const studentsList = studentsData
        .map((sc: any) => sc.students)
        .filter((s: any) => s !== null);
      setStudents(studentsList);

      // Load existing scores
      const { data: existingScores } = await supabase
        .from("offline_test_scores")
        .select("*")
        .eq("test_id", testId);

      const scoresMap: Record<string, Score> = {};
      existingScores?.forEach((score: any) => {
        scoresMap[score.student_id] = {
          student_id: score.student_id,
          obtained_marks: score.obtained_marks,
          remarks: score.remarks || "",
        };
      });
      setScores(scoresMap);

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

  const handleScoreChange = (studentId: string, obtainedMarks: number | undefined) => {
    setScores((prev) => ({
      ...prev,
      [studentId]: {
        ...prev[studentId],
        student_id: studentId,
        obtained_marks: obtainedMarks,
      },
    }));
  };

  const handleRemarksChange = (studentId: string, remarks: string) => {
    setScores((prev) => ({
      ...prev,
      [studentId]: {
        ...prev[studentId],
        student_id: studentId,
        remarks: remarks,
      },
    }));
  };

  const handleSave = async () => {
    const outOfRange = students.find((student) => {
      const marks = scores[student.id]?.obtained_marks;
      return marks !== undefined && !marksInRange(marks, test.total_marks);
    });
    if (outOfRange) {
      toast({
        title: "Check the marks",
        description: `${outOfRange.full_name}'s marks must be from 0 to ${test.total_marks}.`,
        variant: "destructive",
      });
      return;
    }
    setIsSaving(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error("Not authenticated");

      // Prepare scores for upsert
      const scoresData = Object.values(scores)
        .filter((score) => score.obtained_marks !== undefined)
        .map((score) => {
          const percentage = (score.obtained_marks / test.total_marks) * 100;
          return {
            test_id: testId,
            student_id: score.student_id,
            obtained_marks: score.obtained_marks,
            total_marks: test.total_marks,
            percentage: percentage,
            grade: letterGrade(percentage),
            remarks: score.remarks || null,
            entered_by: user.id,
          };
        });

      if (scoresData.length === 0) {
        toast({
          title: "No scores to save",
          description: "Please enter at least one score",
          variant: "destructive",
        });
        setIsSaving(false);
        return;
      }

      // Upsert scores
      const { error } = await supabase
        .from("offline_test_scores")
        .upsert(scoresData, {
          onConflict: "test_id,student_id",
        });

      if (error) throw error;

      toast({
        title: "Success",
        description: `Saved scores for ${scoresData.length} students`,
      });

      navigate(`/teacher/test-results/${testId}`);
    } catch (error: any) {
      toast({
        title: "Error",
        description: error.message,
        variant: "destructive",
      });
    } finally {
      setIsSaving(false);
    }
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
        <Button aria-label="Go back"
          variant="ghost"
          size="icon"
          onClick={() => navigate(`/teacher/test-results/${testId}`)}
        >
          <ArrowLeft className="h-4 w-4" />
        </Button>
        <div className="flex-1">
          <h1 className="text-3xl font-bold">Offline Score Entry</h1>
          <p className="text-muted-foreground">
            {test?.title} • {test?.classes?.name} • Total Marks: {test?.total_marks}
          </p>
        </div>
        <Button onClick={handleSave} disabled={isSaving}>
          <Save className="mr-2 h-4 w-4" />
          {isSaving ? "Saving..." : "Save Scores"}
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Enter Student Scores</CardTitle>
          <CardDescription>
            Enter marks obtained by each student in the offline test
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Student ID</TableHead>
                <TableHead>Student Name</TableHead>
                <TableHead>Obtained Marks</TableHead>
                <TableHead>Percentage</TableHead>
                <TableHead>Grade</TableHead>
                <TableHead>Remarks</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {students.map((student) => {
                const score = scores[student.id];
                const obtainedMarks = score?.obtained_marks;
                const entered = obtainedMarks !== undefined;
                const percentage = ((obtainedMarks ?? 0) / test.total_marks) * 100;
                const grade = letterGrade(percentage);

                return (
                  <TableRow key={student.id}>
                    <TableCell>{student.student_id}</TableCell>
                    <TableCell>{student.full_name}</TableCell>
                    <TableCell>
                      <Input
                        aria-label={`Marks for ${student.full_name}`}
                        type="number"
                        step="any"
                        min="0"
                        max={test.total_marks}
                        value={obtainedMarks ?? ""}
                        onChange={(e) =>
                          handleScoreChange(student.id, e.target.value === "" ? undefined : parseFloat(e.target.value))
                        }
                        className="w-24"
                      />
                    </TableCell>
                    <TableCell>
                      {entered ? `${percentage.toFixed(2)}%` : "-"}
                    </TableCell>
                    <TableCell>{entered ? grade : "-"}</TableCell>
                    <TableCell>
                      <Input
                        aria-label={`Remarks for ${student.full_name}`}
                        placeholder="Optional remarks"
                        value={score?.remarks || ""}
                        onChange={(e) => handleRemarksChange(student.id, e.target.value)}
                        className="w-full"
                      />
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <div className="flex justify-end mt-6">
        <Button onClick={handleSave} disabled={isSaving} size="lg">
          <Save className="mr-2 h-4 w-4" />
          {isSaving ? "Saving..." : "Save All Scores"}
        </Button>
      </div>
    </div>
    </DashboardLayout>
  );
}
