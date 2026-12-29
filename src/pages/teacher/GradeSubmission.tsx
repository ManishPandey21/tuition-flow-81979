import { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import DashboardLayout from "@/components/dashboard/DashboardLayout";
import { usePortalRole } from "@/components/RequireRole";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import { correctAnswerText } from "@/lib/questionOptions";
import { useToast } from "@/hooks/use-toast";
import { ArrowLeft, Save } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { letterGrade, marksInRange } from "@/lib/testResults";

interface Answer {
  id: string;
  question_id: string;
  answer_text: string;
  selected_option: string;
  is_correct: boolean;
  marks_obtained: number;
  marks_assigned: number;
  questions: {
    question_text: string;
    question_type: string;
    correct_answer: string;
    options: any;
  };
}

export default function GradeSubmission() {
  const { testId, submissionId } = useParams();
  const navigate = useNavigate();
  const { toast } = useToast();
  const user = useCurrentUser();
  const role = usePortalRole();

  const [submission, setSubmission] = useState<any>(null);
  const [answers, setAnswers] = useState<Answer[]>([]);
  const [testQuestions, setTestQuestions] = useState<any[]>([]);
  const [grades, setGrades] = useState<Record<string, number | undefined>>({});
  const [remarks, setRemarks] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (submissionId) {
      loadSubmissionDetails();
    }
  }, [submissionId]);

  const loadSubmissionDetails = async () => {
    try {
      // Get submission details
      const { data: submissionData, error: submissionError } = await supabase
        .from("test_submissions")
        .select(`
          *,
          students(full_name, student_id)
        `)
        .eq("id", submissionId)
        .single();

      if (submissionError) throw submissionError;
      setSubmission(submissionData);
      setRemarks(submissionData.remarks || "");

      // Get test questions with marks
      const { data: testQuestionsData } = await supabase
        .from("test_questions")
        .select("question_id, marks")
        .eq("test_id", testId);

      setTestQuestions(testQuestionsData || []);

      // Get student answers
      const { data: answersData, error: answersError } = await supabase
        .from("student_answers")
        .select(`
          *,
          questions(question_text, question_type, correct_answer, options)
        `)
        .eq("submission_id", submissionId);

      if (answersError) throw answersError;
      setAnswers(answersData || []);

      // Initialize grades
      const initialGrades: Record<string, number> = {};
      answersData?.forEach((ans) => {
        initialGrades[ans.id] = ans.marks_assigned ?? ans.marks_obtained ?? 0;
      });
      setGrades(initialGrades);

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

  const handleGradeChange = (answerId: string, marks: number | undefined) => {
    setGrades((prev) => ({ ...prev, [answerId]: marks }));
  };

  const maximumMarks = (answer: Answer) =>
    testQuestions.find((tq) => tq.question_id === answer.question_id)?.marks || 0;

  const handleSave = async () => {
    const outOfRange = answers.findIndex((answer) => !marksInRange(grades[answer.id] ?? 0, maximumMarks(answer)));
    if (outOfRange >= 0) {
      toast({
        title: "Check the marks",
        description: `Question ${outOfRange + 1} takes marks from 0 to ${maximumMarks(answers[outOfRange])}.`,
        variant: "destructive",
      });
      return;
    }
    setIsSaving(true);
    try {
      // Update each answer with assigned marks
      for (const { id: answerId } of answers) {
        const { error } = await supabase
          .from("student_answers")
          .update({ marks_assigned: grades[answerId] ?? 0 })
          .eq("id", answerId);
        if (error) throw error;
      }

      // Calculate total obtained marks
      const totalObtained = answers.reduce((sum, answer) => sum + (grades[answer.id] ?? 0), 0);
      const percentage = (totalObtained / submission.total_marks) * 100;

      // Update submission
      const { data: saved, error: saveError } = await supabase
        .from("test_submissions")
        .update({
          obtained_marks: totalObtained,
          percentage: percentage,
          grade: letterGrade(percentage),
          remarks: remarks,
          status: "graded",
        })
        .eq("id", submissionId)
        .select("id");
      if (saveError) throw saveError;
      if (!saved.length) throw new Error("You can only grade tests for classes you teach");

      toast({
        title: "Success",
        description: "Grades saved successfully",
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

  if (!submission) {
    return (
      <DashboardLayout role={role} user={user}>
        <h1 className="text-3xl font-bold">Submission not found</h1>
        <p className="mt-2 text-muted-foreground">It may have been deleted, or it belongs to a class you don't teach.</p>
        <Button className="mt-4" onClick={() => navigate(`/teacher/test-results/${testId}`)}>Back to results</Button>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout role={role} user={user}>
    <div className="mx-auto max-w-4xl">
      <div className="flex items-center gap-4 mb-6">
        <Button aria-label="Go back"
          variant="ghost"
          size="icon"
          onClick={() => navigate(`/teacher/test-results/${testId}`)}
        >
          <ArrowLeft className="h-4 w-4" />
        </Button>
        <div className="flex-1">
          <h1 className="text-3xl font-bold">Grade Submission</h1>
          <p className="text-muted-foreground">
            {submission?.students?.full_name} ({submission?.students?.student_id})
          </p>
        </div>
        <Button onClick={handleSave} disabled={isSaving}>
          <Save className="mr-2 h-4 w-4" />
          {isSaving ? "Saving..." : "Save Grades"}
        </Button>
      </div>

      <div className="space-y-6">
        {answers.map((answer, index) => {
          const questionMarks = maximumMarks(answer);

          return (
            <Card key={answer.id}>
              <CardHeader>
                <CardTitle className="text-lg">Question {index + 1}</CardTitle>
                <CardDescription>
                  Type: {answer.questions.question_type} • Max Marks: {questionMarks}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div>
                  <Label>Question</Label>
                  <p className="text-sm mt-1">{answer.questions.question_text}</p>
                </div>

                {answer.questions.question_type === "mcq" && (
                  <div>
                    <Label>Student Answer</Label>
                    <p className="text-sm mt-1">
                      {answer.selected_option || "Not answered"}
                    </p>
                    <p className="text-sm mt-1 text-muted-foreground">
                      Correct Answer:{" "}
                      {correctAnswerText(answer.questions)}
                    </p>
                    <Badge
                      variant={answer.is_correct ? "default" : "destructive"}
                      className="mt-2"
                    >
                      {answer.is_correct ? "Correct" : "Incorrect"}
                    </Badge>
                  </div>
                )}

                {answer.questions.question_type === "true_false" && (
                  <div>
                    <Label>Student Answer</Label>
                    <p className="text-sm mt-1">{answer.selected_option || "Not answered"}</p>
                    <p className="text-sm mt-1 text-muted-foreground">
                      Correct Answer: {answer.questions.correct_answer}
                    </p>
                    <Badge
                      variant={answer.is_correct ? "default" : "destructive"}
                      className="mt-2"
                    >
                      {answer.is_correct ? "Correct" : "Incorrect"}
                    </Badge>
                  </div>
                )}

                {answer.questions.question_type === "descriptive" && (
                  <div>
                    <Label>Student Answer</Label>
                    <Textarea
                      value={answer.answer_text || "Not answered"}
                      readOnly
                      rows={4}
                      className="mt-1"
                    />
                  </div>
                )}

                <div>
                  <Label htmlFor={`marks-${answer.id}`}>Assign Marks (out of {questionMarks})</Label>
                  <Input
                    id={`marks-${answer.id}`}
                    type="number"
                    step="any"
                    min="0"
                    max={questionMarks}
                    value={grades[answer.id] ?? ""}
                    onChange={(e) =>
                      handleGradeChange(answer.id, e.target.value === "" ? undefined : parseFloat(e.target.value))
                    }
                    className="mt-1 max-w-xs"
                  />
                </div>
              </CardContent>
            </Card>
          );
        })}

        <Card>
          <CardHeader>
            <CardTitle>Overall Remarks</CardTitle>
          </CardHeader>
          <CardContent>
            <Textarea
              placeholder="Enter remarks about student's performance..."
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              rows={4}
            />
          </CardContent>
        </Card>

        <div className="flex justify-end">
          <Button onClick={handleSave} disabled={isSaving} size="lg">
            <Save className="mr-2 h-4 w-4" />
            {isSaving ? "Saving..." : "Save Grades"}
          </Button>
        </div>
      </div>
    </div>
    </DashboardLayout>
  );
}
