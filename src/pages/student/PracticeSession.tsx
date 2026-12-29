import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, XCircle } from "lucide-react";
import DashboardLayout from "@/components/dashboard/DashboardLayout";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import { useToast } from "@/hooks/use-toast";
import { answerPractice, loadPractice, startPractice, type Practice, type PracticeQuestion } from "@/lib/practice";
import { cn } from "@/lib/utils";

const choiceText = (question: PracticeQuestion, choice: string) =>
  question.type === "true_false" ? (choice === "true" ? "True" : "False") : choice;

const Feedback = ({ question }: { question: PracticeQuestion }) => (
  <div className={cn("space-y-2 rounded-lg border-l-4 bg-muted p-4", question.is_correct ? "border-green-700" : "border-orange-700")}>
    <p className="flex items-center gap-2 font-semibold">
      {question.is_correct ? <CheckCircle2 className="h-5 w-5 text-green-700" aria-hidden="true" /> : <XCircle className="h-5 w-5 text-orange-700" aria-hidden="true" />}
      {question.is_correct ? "Right" : question.selected ? "Not quite" : "Here is the answer"}
    </p>
    {!question.is_correct && <p>The answer is <strong>{question.correct?.map((choice) => choiceText(question, choice)).join(" or ")}</strong>.</p>}
    {question.explanation && <p className="whitespace-pre-wrap text-sm">{question.explanation}</p>}
    {question.answer_image_url && <img src={question.answer_image_url} alt="Picture for the answer" className="max-h-80 max-w-full rounded-lg" />}
  </div>
);

/** One question at a time, with the answer and explanation straight after each. */
const PracticeSession = () => {
  const { sessionId } = useParams();
  const user = useCurrentUser();
  const navigate = useNavigate();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [index, setIndex] = useState<number>();
  const [choice, setChoice] = useState("");
  const heading = useRef<HTMLHeadingElement>(null);
  const key = ["practice", sessionId];
  const { data, isError } = useQuery({ queryKey: key, queryFn: () => loadPractice(sessionId!), staleTime: Infinity, refetchOnMount: "always" });

  useEffect(() => { setIndex(undefined); setChoice(""); }, [sessionId]);
  const questions = data?.questions ?? [];
  const firstOpen = questions.findIndex(({ answered }) => !answered);
  const place = index ?? (firstOpen < 0 ? questions.length : firstOpen);
  const question = questions[place];

  const goTo = (next: number) => {
    setIndex(next);
    setChoice("");
    // Keyboard and screen reader users start at the top of the new question.
    requestAnimationFrame(() => heading.current?.focus());
  };

  const answer = useMutation({
    mutationFn: ({ id, selected }: { id: string; selected?: string }) => answerPractice(sessionId!, id, selected),
    onSuccess: (solution, { id }) => {
      setIndex(place);
      queryClient.setQueryData<Practice>(key, (current) => current && { ...current, questions: current.questions.map((item) => (item.id === id ? { ...item, ...solution, answered: true } : item)) });
      for (const stale of ["topic-progress", "my-practice"]) void queryClient.invalidateQueries({ queryKey: [stale] });
    },
    onError: (error) => {
      toast({ title: "Answer not saved", description: error.message, variant: "destructive" });
      void queryClient.invalidateQueries({ queryKey: key });
    },
  });
  const restart = useMutation({
    mutationFn: startPractice,
    onSuccess: (id) => {
      void queryClient.invalidateQueries({ queryKey: ["my-practice"] });
      navigate(`/student/practice/${id}`);
    },
    onError: (error) => toast({ title: "Practice not started", description: error.message, variant: "destructive" }),
  });

  const right = questions.filter((item) => item.is_correct).length;
  const wrong = questions.filter((item) => item.answered && !item.is_correct);
  const skipped = questions.findIndex((item) => !item.answered);

  return (
    <DashboardLayout role="student" user={user}>
      <div className="mx-auto max-w-3xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-2xl font-bold">{data ? `${data.subject}: ${data.topic ?? "mixed practice"}` : "Practice"}</h1>
          <Button asChild variant="outline" size="sm"><Link to="/student/practice">Stop for now</Link></Button>
        </div>

        {isError ? <p role="alert" className="text-destructive">This practice could not be opened. Go back and start a new one.</p>
          : !data ? <p className="text-muted-foreground">Loading…</p>
          : !questions.length ? <p className="text-muted-foreground">These questions are not open for practice at the moment.</p>
          : question ? (
            <Card>
              <CardHeader className="space-y-3">
                <Progress aria-label="Questions answered" value={(questions.filter(({ answered }) => answered).length / questions.length) * 100} className="h-2" />
                <CardTitle className="text-lg"><h2 ref={heading} tabIndex={-1} className="outline-none">Question {place + 1} of {questions.length}</h2></CardTitle>
                <CardDescription>{question.topic}</CardDescription>
              </CardHeader>
              <CardContent className="space-y-5">
                <p id="practice-question" className="whitespace-pre-wrap">{question.text}</p>
                {question.image_url && <img src={question.image_url} alt="Picture for this question" className="max-h-80 max-w-full rounded-lg" />}
                <RadioGroup key={question.id} aria-labelledby="practice-question" disabled={question.answered || answer.isPending}
                  value={question.answered ? String(question.choices.indexOf(question.selected ?? "")) : choice} onValueChange={setChoice}>
                  {question.choices.map((text, position) => (
                    <Label key={position} htmlFor={`choice-${position}`} className={cn("flex min-h-11 items-center gap-3 rounded-lg border p-3 text-base font-normal leading-snug", !question.answered && "cursor-pointer hover:bg-muted", question.answered && question.correct?.includes(text) && "border-green-700")}>
                      <RadioGroupItem id={`choice-${position}`} value={String(position)} />
                      <span className="min-w-0 break-words">{choiceText(question, text)}</span>
                    </Label>
                  ))}
                </RadioGroup>
                <div aria-live="polite">{question.answered && <Feedback question={question} />}</div>
                <div className="flex flex-wrap justify-between gap-3">
                  <Button variant="outline" disabled={place === 0} onClick={() => goTo(place - 1)}>Previous</Button>
                  {question.answered
                    ? <Button onClick={() => goTo(place + 1)}>{place + 1 < questions.length ? "Next question" : "See how you did"}</Button>
                    : (
                      <div className="flex flex-wrap gap-3">
                        <Button variant="ghost" disabled={answer.isPending} onClick={() => answer.mutate({ id: question.id })}>Show me the answer</Button>
                        <Button disabled={choice === "" || answer.isPending} onClick={() => answer.mutate({ id: question.id, selected: question.choices[Number(choice)] })}>{answer.isPending ? "Checking…" : "Check answer"}</Button>
                      </div>
                    )}
                </div>
              </CardContent>
            </Card>
          ) : (
            <>
              <Card>
                <CardHeader>
                  <CardTitle><h2 ref={heading} tabIndex={-1} className="outline-none">{right} of {questions.length} right</h2></CardTitle>
                  <CardDescription>{wrong.length ? "Read through the ones below, then try again." : skipped < 0 ? "Every answer was right." : "Some questions are still open."}</CardDescription>
                </CardHeader>
                <CardContent className="flex flex-wrap gap-3">
                  {skipped >= 0
                    ? <Button onClick={() => goTo(skipped)}>Answer the rest</Button>
                    : <Button disabled={restart.isPending} onClick={() => restart.mutate({ subject: data.subject, topic: data.topic ?? undefined, count: questions.length })}>New questions</Button>}
                  <Button variant="outline" disabled={restart.isPending} onClick={() => restart.mutate({ again: sessionId! })}>Same questions again</Button>
                  <Button asChild variant="outline"><Link to="/student/practice">Back to practice</Link></Button>
                </CardContent>
              </Card>
              {wrong.map((item) => (
                <Card key={item.id}>
                  <CardHeader><CardDescription>{item.topic}</CardDescription></CardHeader>
                  <CardContent className="space-y-4">
                    <p className="whitespace-pre-wrap">{item.text}</p>
                    {item.image_url && <img src={item.image_url} alt="Picture for this question" className="max-h-80 max-w-full rounded-lg" />}
                    {item.selected && <p className="text-sm text-muted-foreground">You chose {choiceText(item, item.selected)}.</p>}
                    <Feedback question={item} />
                  </CardContent>
                </Card>
              ))}
            </>
          )}
      </div>
    </DashboardLayout>
  );
};

export default PracticeSession;
