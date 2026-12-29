import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useMutation, useQuery } from "@tanstack/react-query";
import { format } from "date-fns";
import { supabase } from "@/integrations/supabase/client";
import DashboardLayout from "@/components/dashboard/DashboardLayout";
import { TopicProgress, useTopics } from "@/components/progress/TopicProgress";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import { useToast } from "@/hooks/use-toast";
import { startPractice } from "@/lib/practice";

/** Where a student picks what to practise. Nothing here changes marks. */
const Practice = () => {
  const user = useCurrentUser();
  const navigate = useNavigate();
  const { toast } = useToast();
  const [picked, setPicked] = useState("");
  const [count, setCount] = useState("10");

  const { data: student, isError } = useQuery({
    queryKey: ["practice-student", user?.id],
    enabled: Boolean(user),
    queryFn: async () => {
      const { data, error } = await supabase.from("students").select("id, grade, board").eq("user_id", user!.id).single();
      if (error) throw error;
      return data;
    },
  });
  const { data: topics } = useTopics(student?.id);
  const { data: sessions = [] } = useQuery({
    queryKey: ["my-practice", user?.id],
    enabled: Boolean(user),
    queryFn: async () => {
      const { data, error } = await supabase.rpc("my_practice");
      if (error) throw error;
      return data;
    },
  });

  const start = useMutation({
    mutationFn: startPractice,
    onSuccess: (id) => navigate(`/student/practice/${id}`),
    onError: (error) => toast({ title: "Practice not started", description: error.message, variant: "destructive" }),
  });

  const ready = topics?.filter(({ available }) => available > 0) ?? [];
  const subjects = [...new Set(ready.map((topic) => topic.subject))];
  const subject = picked || subjects[0];

  return (
    <DashboardLayout role="student" user={user}>
      <div className="space-y-6">
        <div>
          <h1 className="text-3xl font-bold">Practice</h1>
          <p className="mt-2 text-muted-foreground">Practise as often as you like. It never changes your marks, and each answer comes with the right one.</p>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Mixed practice</CardTitle>
            <CardDescription>Starts with the topics you find hardest, at a level that suits you</CardDescription>
          </CardHeader>
          <CardContent>
            {isError ? <p role="alert" className="text-sm text-destructive">Your details could not be loaded. Reload the page to try again.</p>
              : !topics ? <p className="text-sm text-muted-foreground">Loading…</p>
              : !subjects.length ? <p className="text-muted-foreground">There are no practice questions for {[student?.board, student?.grade && `Grade ${student.grade}`].filter(Boolean).join(" ") || "your grade"} yet. Your teacher can add some to the question bank.</p>
              : (
                <div className="grid items-end gap-4 sm:grid-cols-3">
                  <div className="space-y-2">
                    <Label>Subject</Label>
                    <Select value={subject} onValueChange={setPicked}>
                      <SelectTrigger aria-label="Subject"><SelectValue /></SelectTrigger>
                      <SelectContent>{subjects.map((name) => <SelectItem key={name} value={name}>{name}</SelectItem>)}</SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label>Questions</Label>
                    <Select value={count} onValueChange={setCount}>
                      <SelectTrigger aria-label="Questions"><SelectValue /></SelectTrigger>
                      <SelectContent>{["5", "10", "20"].map((value) => <SelectItem key={value} value={value}>Up to {value}</SelectItem>)}</SelectContent>
                    </Select>
                  </div>
                  <Button disabled={start.isPending} onClick={() => start.mutate({ subject, count: Number(count) })}>{start.isPending ? "Starting…" : "Start practice"}</Button>
                </div>
              )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Your topics</CardTitle>
            <CardDescription>Pick one to practise on its own</CardDescription>
          </CardHeader>
          <CardContent>
            <TopicProgress studentId={student?.id} showNotStarted action={(topic) => topic.available > 0 && (
              <Button size="sm" variant="outline" aria-label={`Practise ${topic.topic}`} disabled={start.isPending} onClick={() => start.mutate({ subject: topic.subject, topic: topic.topic, count: Number(count) })}>Practise</Button>
            )} />
          </CardContent>
        </Card>

        {sessions.length > 0 && (
          <Card>
            <CardHeader><CardTitle>Recent practice</CardTitle></CardHeader>
            <CardContent>
              <ul className="divide-y">
                {sessions.slice(0, 8).map((session) => {
                  const finished = session.answered >= session.total;
                  return (
                    <li key={session.id} className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
                      <div>
                        <p className="font-medium">{session.subject}, {session.topic ?? "mixed"}</p>
                        <p className="text-sm text-muted-foreground">{format(new Date(session.created_at), "d MMM, h:mm a")} · {finished ? `${session.correct} of ${session.total} right` : `${session.answered} of ${session.total} answered`}</p>
                      </div>
                      <Button asChild size="sm" variant="outline"><Link to={`/student/practice/${session.id}`}>{finished ? "Look back" : "Continue"}</Link></Button>
                    </li>
                  );
                })}
              </ul>
            </CardContent>
          </Card>
        )}
      </div>
    </DashboardLayout>
  );
};

export default Practice;
