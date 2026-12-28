import { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { format } from "date-fns";
import { supabase } from "@/integrations/supabase/client";
import { familyAccessClient } from "@/lib/familyAccessClient";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { PageLoading } from "@/components/PageLoading";
import { optionTexts } from "@/lib/questionOptions";
import { useToast } from "@/hooks/use-toast";
import { Clock, AlertCircle } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";

interface Test {
  id: string;
  title: string;
  subject: string;
  duration_minutes: number;
  total_marks: number;
  instructions: string | null;
  status: string | null;
  starts_at: string | null;
  ends_at: string | null;
}

interface Question {
  id: string;
  question_text: string;
  question_type: string;
  options: any;
  marks: number;
  image_url: string | null;
}

interface Answer {
  question_id: string;
  answer_text?: string;
  selected_option?: string;
}

export default function TakeTest() {
  const { testId } = useParams();
  const navigate = useNavigate();
  const { toast } = useToast();
  
  const [test, setTest] = useState<Test | null>(null);
  const [studentId, setStudentId] = useState<string | null>(null);
  const [questionCount, setQuestionCount] = useState(0);
  const [isStarting, setIsStarting] = useState(false);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [submissionId, setSubmissionId] = useState<string | null>(null);
  const [answers, setAnswers] = useState<Record<string, Answer>>({});
  const [timeRemaining, setTimeRemaining] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);

  useEffect(() => {
    if (testId) {
      loadTest();
    }
  }, [testId]);

  useEffect(() => {
    if (!submissionId || isLoading) return;
    if (timeRemaining <= 0) {
      handleSubmit(true);
      return;
    }
    const timer = setTimeout(() => setTimeRemaining((prev) => prev - 1), 1000);
    return () => clearTimeout(timer);
  }, [timeRemaining, submissionId, isLoading]);

  const leave = (title: string, description: string) => {
    toast({ title, description, variant: "destructive" });
    navigate("/dashboard/student");
  };

  const loadTest = async () => {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error("Not authenticated");

      const { data: student } = await supabase.from("students").select("id").eq("user_id", user.id).maybeSingle();
      if (!student) throw new Error("Student record not found");
      setStudentId(student.id);

      const { data: testData, error: testError } = await supabase
        .from("tests")
        .select("id, title, subject, duration_minutes, total_marks, instructions, status, starts_at, ends_at")
        .eq("id", testId!)
        .maybeSingle();
      if (testError) throw testError;
      if (!testData) return;
      setTest(testData);

      const { data: submission, error: submissionError } = await supabase
        .from("test_submissions")
        .select("id, started_at, status")
        .eq("test_id", testData.id)
        .eq("student_id", student.id)
        .maybeSingle();
      if (submissionError) throw submissionError;

      if (submission && submission.status !== "in_progress") {
        leave("Test Already Submitted", "You have already submitted this test");
        return;
      }
      if (submission) {
        await openQuestions(testData, submission);
        return;
      }
      const { count } = await supabase.from("test_questions").select("id", { count: "exact", head: true }).eq("test_id", testData.id);
      setQuestionCount(count ?? 0);
    } catch (error: any) {
      leave("Error", error.message);
    } finally {
      setIsLoading(false);
    }
  };

  /** Starting is a separate step because the clock can't be paused or restarted. */
  const startTest = async () => {
    if (!test || !studentId) return;
    setIsStarting(true);
    try {
      const { data: submission, error } = await supabase
        .from("test_submissions")
        .insert({ test_id: test.id, student_id: studentId, total_marks: test.total_marks, status: "in_progress" })
        .select("id, started_at")
        .single();
      if (error) throw error;
      await openQuestions(test, submission);
    } catch (error: any) {
      toast({ title: "Test not started", description: error.message, variant: "destructive" });
    } finally {
      setIsStarting(false);
    }
  };

  const openQuestions = async (current: Test, submission: { id: string; started_at: string }) => {
    // The server gives out questions only after the test is started, and never the answers.
    const { data: testQuestions, error: questionsError } = await familyAccessClient.rpc("get_test_questions", { p_test: current.id });
    if (questionsError) throw questionsError;
    if (testQuestions.length === 0) throw new Error("This test has no questions yet. Please tell your teacher.");

    const { data: existingAnswers, error: answersError } = await supabase
      .from("student_answers")
      .select("question_id, answer_text, selected_option")
      .eq("submission_id", submission.id);
    if (answersError) throw answersError;

    const startedAt = new Date(submission.started_at).getTime();
    const closesAt = Math.min(startedAt + current.duration_minutes * 60_000, current.ends_at ? new Date(current.ends_at).getTime() : Infinity);
    setQuestions(testQuestions);
    setAnswers(Object.fromEntries(existingAnswers.map((answer) => [answer.question_id, answer as Answer])));
    setTimeRemaining(Math.max(0, Math.floor((closesAt - Date.now()) / 1000)));
    setSubmissionId(submission.id);
  };

  const saveAnswer = async (questionId: string, answer: Answer) => {
    if (!submissionId) return;

    try {
      const answerData = {
        submission_id: submissionId,
        question_id: questionId,
        answer_text: answer.answer_text,
        selected_option: answer.selected_option,
      };

      const { error } = await supabase
        .from("student_answers")
        .upsert(answerData, {
          onConflict: "submission_id,question_id",
        });

      if (error) throw error;
    } catch (error: any) {
      toast({
        title: "Error saving answer",
        description: error.message,
        variant: "destructive",
      });
    }
  };

  const handleAnswerChange = (questionId: string, answer: Answer) => {
    setAnswers((prev) => ({ ...prev, [questionId]: answer }));
    saveAnswer(questionId, answer);
  };

  const handleSubmit = async (autoSubmit = false) => {
    if (!submissionId || isSubmitting) return;
    setIsSubmitting(true);
    try {
      // Persist the latest answers before the server freezes and grades the attempt.
      const finalAnswers = Object.values(answers).map(answer => ({ ...answer, submission_id: submissionId }));
      if (finalAnswers.length) {
        const { error } = await supabase.from("student_answers").upsert(finalAnswers, { onConflict: "submission_id,question_id" });
        // After time is up the server keeps the answers already saved; still finish the attempt.
        if (error && error.code !== "LT001") throw error;
      }
      // The database independently computes marks when this status changes.
      const { data: submitted, error: updateError } = await supabase
        .from("test_submissions")
        .update({
          status: "submitted",
          submitted_at: new Date().toISOString(),
        })
        .eq("id", submissionId)
        .select("status")
        .maybeSingle();

      if (updateError) throw updateError;

      toast({
        title: autoSubmit ? "Time's Up!" : "Test Submitted",
        description: submitted?.status === "graded"
          ? "Your result is ready on your dashboard."
          : "Your answers are with your teacher. Your result will show once they are marked.",
      });

      navigate("/dashboard/student");
    } catch (error: any) {
      toast({
        title: "Error submitting test",
        description: error.message,
        variant: "destructive",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const formatTime = (seconds: number) => {
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const secs = seconds % 60;
    return `${hours.toString().padStart(2, "0")}:${minutes
      .toString()
      .padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
  };

  if (isLoading) return <PageLoading />;

  if (!test) {
    return (
      <main className="flex min-h-screen items-center justify-center p-4 text-center">
        <div className="space-y-4">
          <h1 className="text-2xl font-bold">Test not found</h1>
          <p className="text-muted-foreground">It may have closed, or it is for another class.</p>
          <Button onClick={() => navigate("/dashboard/student")}>Back to dashboard</Button>
        </div>
      </main>
    );
  }

  if (!submissionId) {
    const now = Date.now();
    const notYet = test.status !== "active" || (test.starts_at && new Date(test.starts_at).getTime() > now);
    const closed = test.ends_at && new Date(test.ends_at).getTime() <= now;
    const blocked = closed
      ? "This test has closed."
      : notYet
        ? test.starts_at ? `This test opens on ${format(new Date(test.starts_at), "PPp")}.` : "Your teacher hasn't opened this test yet."
        : questionCount === 0 ? "This test has no questions yet. Please tell your teacher." : null;
    return (
      <main className="container mx-auto max-w-2xl px-4 py-10">
        <Card>
          <CardHeader>
            <CardTitle><h1>{test.title}</h1></CardTitle>
            <CardDescription>{test.subject}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <p>{questionCount} {questionCount === 1 ? "question" : "questions"}, {test.total_marks} marks, {test.duration_minutes} minutes.</p>
            {test.instructions && <p className="whitespace-pre-wrap text-sm">{test.instructions}</p>}
            <Alert>
              <Clock className="h-4 w-4" />
              <AlertDescription>{blocked ?? "The clock starts when you press Start and can't be paused. You can take this test once."}</AlertDescription>
            </Alert>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" onClick={() => navigate("/dashboard/student")}>Back</Button>
              {!blocked && <Button onClick={startTest} disabled={isStarting}>{isStarting ? "Starting..." : "Start test"}</Button>}
            </div>
          </CardContent>
        </Card>
      </main>
    );
  }

  const currentQuestion = questions[currentQuestionIndex];
  const currentAnswer = answers[currentQuestion.id];

  return (
    <main className="container mx-auto max-w-4xl px-4 py-6">
      {/* Header */}
      <Card className="mb-6">
        <CardHeader>
          <div className="flex justify-between items-start">
            <div>
              <CardTitle>{test.title}</CardTitle>
              <CardDescription>{test.subject}</CardDescription>
            </div>
            <div
              className={`flex items-center gap-2 text-lg font-semibold ${
                timeRemaining < 300 ? "text-destructive" : ""
              }`}
            >
              <Clock className="h-5 w-5" />
              {formatTime(timeRemaining)}
            </div>
          </div>
        </CardHeader>
      </Card>

      {/* Question Navigation */}
      <Card className="mb-6">
        <CardContent className="pt-6">
          <div className="flex flex-wrap gap-2">
            {questions.map((q, idx) => (
              <Button
                key={q.id}
                variant={
                  idx === currentQuestionIndex
                    ? "default"
                    : answers[q.id]
                    ? "secondary"
                    : "outline"
                }
                size="sm"
                onClick={() => setCurrentQuestionIndex(idx)}
              >
                {idx + 1}
              </Button>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Current Question */}
      <Card className="mb-6">
        <CardHeader>
          <CardTitle className="text-lg">
            Question {currentQuestionIndex + 1} of {questions.length}
          </CardTitle>
          <CardDescription>Marks: {currentQuestion.marks}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-base whitespace-pre-wrap">{currentQuestion.question_text}</p>
          {currentQuestion.image_url && <img src={currentQuestion.image_url} alt="Picture for this question" className="max-h-80 max-w-full rounded-lg" />}

          {currentQuestion.question_type === "mcq" && currentQuestion.options && (
            <RadioGroup
              value={currentAnswer?.selected_option || ""}
              onValueChange={(value) =>
                handleAnswerChange(currentQuestion.id, {
                  question_id: currentQuestion.id,
                  selected_option: value,
                })
              }
            >
              {optionTexts(currentQuestion.options).map((option, index) => (
                <div key={index} className="flex items-center space-x-2">
                  <RadioGroupItem value={option} id={`option-${index}`} />
                  <Label htmlFor={`option-${index}`} className="cursor-pointer">
                    {option}
                  </Label>
                </div>
              ))}
            </RadioGroup>
          )}

          {currentQuestion.question_type === "true_false" && (
            <RadioGroup
              value={currentAnswer?.selected_option || ""}
              onValueChange={(value) =>
                handleAnswerChange(currentQuestion.id, {
                  question_id: currentQuestion.id,
                  selected_option: value,
                })
              }
            >
              <div className="flex items-center space-x-2">
                <RadioGroupItem value="true" id="true" />
                <Label htmlFor="true" className="cursor-pointer">
                  True
                </Label>
              </div>
              <div className="flex items-center space-x-2">
                <RadioGroupItem value="false" id="false" />
                <Label htmlFor="false" className="cursor-pointer">
                  False
                </Label>
              </div>
            </RadioGroup>
          )}

          {currentQuestion.question_type === "descriptive" && (
            <Textarea
              placeholder="Enter your answer here..."
              value={currentAnswer?.answer_text || ""}
              onChange={(e) =>
                handleAnswerChange(currentQuestion.id, {
                  question_id: currentQuestion.id,
                  answer_text: e.target.value,
                })
              }
              rows={6}
            />
          )}
        </CardContent>
      </Card>

      {/* Navigation Buttons */}
      <div className="flex justify-between">
        <Button
          variant="outline"
          onClick={() => setCurrentQuestionIndex((prev) => Math.max(0, prev - 1))}
          disabled={currentQuestionIndex === 0}
        >
          Previous
        </Button>

        <div className="flex gap-2">
          {currentQuestionIndex < questions.length - 1 ? (
            <Button
              onClick={() => setCurrentQuestionIndex((prev) => prev + 1)}
            >
              Next
            </Button>
          ) : (
            <Button onClick={() => handleSubmit()} variant="default" disabled={isSubmitting}>
              Submit Test
            </Button>
          )}
        </div>
      </div>

      {/* Submit Warning */}
      {currentQuestionIndex === questions.length - 1 && (
        <Alert className="mt-6">
          <AlertCircle className="h-4 w-4" />
          <AlertDescription>
            Make sure you have answered all questions before submitting. You cannot change
            your answers after submission.
          </AlertDescription>
        </Alert>
      )}
    </main>
  );
}
