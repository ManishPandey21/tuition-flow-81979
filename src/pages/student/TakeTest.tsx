import { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { Clock, AlertCircle, CheckCircle2 } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";

interface Test {
  id: string;
  title: string;
  subject: string;
  duration_minutes: number;
  total_marks: number;
  instructions: string;
}

interface Question {
  id: string;
  question_text: string;
  question_type: string;
  options: any;
  marks: number;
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
  const [questions, setQuestions] = useState<Question[]>([]);
  const [submissionId, setSubmissionId] = useState<string | null>(null);
  const [answers, setAnswers] = useState<Record<string, Answer>>({});
  const [timeRemaining, setTimeRemaining] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);

  useEffect(() => {
    if (testId) {
      loadTestAndStartSubmission();
    }
  }, [testId]);

  useEffect(() => {
    if (timeRemaining > 0) {
      const timer = setInterval(() => {
        setTimeRemaining((prev) => {
          if (prev <= 1) {
            handleSubmit(true);
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
      return () => clearInterval(timer);
    }
  }, [timeRemaining]);

  const loadTestAndStartSubmission = async () => {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error("Not authenticated");

      // Get student record
      const { data: student } = await supabase
        .from("students")
        .select("id")
        .eq("user_id", user.id)
        .single();

      if (!student) throw new Error("Student record not found");

      // Get test details
      const { data: testData, error: testError } = await supabase
        .from("tests")
        .select("*")
        .eq("id", testId)
        .single();

      if (testError) throw testError;
      setTest(testData);

      // Get test questions
      const { data: testQuestions, error: questionsError } = await supabase
        .from("test_questions")
        .select("question_id, marks, questions(*)")
        .eq("test_id", testId)
        .order("question_order");

      if (questionsError) throw questionsError;

      const formattedQuestions = testQuestions.map((tq: any) => ({
        id: tq.questions.id,
        question_text: tq.questions.question_text,
        question_type: tq.questions.question_type,
        options: tq.questions.options,
        marks: tq.marks,
      }));
      setQuestions(formattedQuestions);

      // Check for existing submission
      const { data: existingSubmission } = await supabase
        .from("test_submissions")
        .select("id, started_at, status")
        .eq("test_id", testId)
        .eq("student_id", student.id)
        .single();

      if (existingSubmission && existingSubmission.status === "submitted") {
        toast({
          title: "Test Already Submitted",
          description: "You have already submitted this test",
          variant: "destructive",
        });
        navigate("/dashboard/student");
        return;
      }

      let submission = existingSubmission;

      if (!submission) {
        // Create new submission
        const { data: newSubmission, error: submissionError } = await supabase
          .from("test_submissions")
          .insert({
            test_id: testId,
            student_id: student.id,
            total_marks: testData.total_marks,
            status: "in_progress",
          })
          .select()
          .single();

        if (submissionError) throw submissionError;
        submission = newSubmission;
      }

      setSubmissionId(submission.id);

      // Load existing answers if resuming
      if (submission) {
        const { data: existingAnswers } = await supabase
          .from("student_answers")
          .select("*")
          .eq("submission_id", submission.id);

        if (existingAnswers) {
          const answersMap: Record<string, Answer> = {};
          existingAnswers.forEach((ans: any) => {
            answersMap[ans.question_id] = {
              question_id: ans.question_id,
              answer_text: ans.answer_text,
              selected_option: ans.selected_option,
            };
          });
          setAnswers(answersMap);
        }
      }

      // Calculate time remaining
      const startTime = new Date(submission.started_at).getTime();
      const now = new Date().getTime();
      const elapsed = Math.floor((now - startTime) / 1000);
      const totalTime = testData.duration_minutes * 60;
      const remaining = Math.max(0, totalTime - elapsed);
      setTimeRemaining(remaining);

      setIsLoading(false);
    } catch (error: any) {
      toast({
        title: "Error",
        description: error.message,
        variant: "destructive",
      });
      navigate("/dashboard/student");
    }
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
    if (!submissionId) return;

    try {
      // Update submission status
      const { error: updateError } = await supabase
        .from("test_submissions")
        .update({
          status: "submitted",
          submitted_at: new Date().toISOString(),
        })
        .eq("id", submissionId);

      if (updateError) throw updateError;

      // Auto-grade objective questions
      await autoGradeAnswers();

      toast({
        title: autoSubmit ? "Time's Up!" : "Test Submitted",
        description: "Your test has been submitted successfully",
      });

      navigate("/dashboard/student");
    } catch (error: any) {
      toast({
        title: "Error submitting test",
        description: error.message,
        variant: "destructive",
      });
    }
  };

  const autoGradeAnswers = async () => {
    if (!submissionId) return;

    try {
      for (const question of questions) {
        if (question.question_type === "mcq" || question.question_type === "true_false") {
          const answer = answers[question.id];
          if (!answer) continue;

          // Get correct answer
          const { data: questionData } = await supabase
            .from("questions")
            .select("correct_answer")
            .eq("id", question.id)
            .single();

          if (!questionData) continue;

          const isCorrect = answer.selected_option === questionData.correct_answer;
          const marksObtained = isCorrect ? question.marks : 0;

          await supabase
            .from("student_answers")
            .update({
              is_correct: isCorrect,
              marks_obtained: marksObtained,
            })
            .eq("submission_id", submissionId)
            .eq("question_id", question.id);
        }
      }

      // Calculate total marks for objective questions
      const { data: gradedAnswers } = await supabase
        .from("student_answers")
        .select("marks_obtained")
        .eq("submission_id", submissionId)
        .not("marks_obtained", "is", null);

      if (gradedAnswers) {
        const totalObtained = gradedAnswers.reduce(
          (sum: number, ans: any) => sum + (ans.marks_obtained || 0),
          0
        );

        await supabase
          .from("test_submissions")
          .update({
            obtained_marks: totalObtained,
            percentage: test ? (totalObtained / test.total_marks) * 100 : 0,
          })
          .eq("id", submissionId);
      }
    } catch (error) {
      console.error("Error auto-grading:", error);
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

  if (isLoading) {
    return <div className="flex items-center justify-center h-screen">Loading...</div>;
  }

  if (!test || questions.length === 0) {
    return <div className="flex items-center justify-center h-screen">Test not found</div>;
  }

  const currentQuestion = questions[currentQuestionIndex];
  const currentAnswer = answers[currentQuestion.id];

  return (
    <div className="container mx-auto py-6 max-w-4xl">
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
          <p className="text-base">{currentQuestion.question_text}</p>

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
              {Object.entries(currentQuestion.options).map(([key, value]) => (
                <div key={key} className="flex items-center space-x-2">
                  <RadioGroupItem value={key} id={`option-${key}`} />
                  <Label htmlFor={`option-${key}`} className="cursor-pointer">
                    {String(value)}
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
            <Button onClick={() => handleSubmit()} variant="default">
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
    </div>
  );
}
