import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { AiTextDraft } from "@/components/ai/AiDraft";
import DashboardLayout from "@/components/dashboard/DashboardLayout";
import { usePortalRole } from "@/components/RequireRole";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import { useToast } from "@/hooks/use-toast";
import { todayInIndia } from "@/lib/feeBalance";
import { periodText, type ProgressFacts } from "@/lib/parentSummaries";

const Facts = ({ facts }: { facts: ProgressFacts }) => (
  <dl className="grid gap-4 text-sm sm:grid-cols-3">
    <div>
      <dt className="font-semibold">Marks</dt>
      {facts.subjects.length === 0 ? <dd>No marked tests</dd> : facts.subjects.map(({ subject, percentage, tests, before }) => (
        <dd key={subject}>{subject}: {percentage}% in {tests} {tests === 1 ? "test" : "tests"}{before === null ? "" : `, was ${before}%`}</dd>
      ))}
    </div>
    <div>
      <dt className="font-semibold">Attendance</dt>
      <dd>{facts.attendance.counted ? `${facts.attendance.attended} of ${facts.attendance.counted} days, late ${facts.attendance.late}` : "Not recorded"}</dd>
    </div>
    <div>
      <dt className="font-semibold">Homework</dt>
      <dd>{facts.homework.due ? `${facts.homework.handed_in} of ${facts.homework.due} handed in, late ${facts.homework.late}` : "None due"}</dd>
    </div>
  </dl>
);

/** Staff write a short progress note for a student's parents, by hand or from an AI draft, and send it. */
const ParentSummaries = () => {
  const user = useCurrentUser();
  const role = usePortalRole();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const today = todayInIndia();
  const [classId, setClassId] = useState("");
  const [studentId, setStudentId] = useState("");
  const [from, setFrom] = useState(`${today.slice(0, 8)}01`);
  const [to, setTo] = useState(today);
  const [body, setBody] = useState("");
  const [asking, setAsking] = useState<{ send: true } | { takeBack: string }>();
  const [busy, setBusy] = useState(false);

  const { data: classes = [] } = useQuery({
    queryKey: ["summary-classes"],
    queryFn: async () => {
      const { data, error } = await supabase.from("classes").select("id, name").order("name");
      if (error) throw error;
      return data;
    },
  });
  const { data: students = [], isFetched: studentsLoaded } = useQuery({
    queryKey: ["summary-students", classId],
    enabled: Boolean(classId),
    queryFn: async () => {
      const { data, error } = await supabase.from("student_classes").select("students!inner(id, full_name, enrollment_status)").eq("class_id", classId).eq("students.enrollment_status", "active");
      if (error) throw error;
      return data.map(({ students: student }) => student).sort((a, b) => a.full_name.localeCompare(b.full_name));
    },
  });
  const datesReady = Boolean(from && to && from <= to);
  const { data: facts, error: factsError } = useQuery({
    queryKey: ["progress-facts", studentId, from, to],
    enabled: Boolean(studentId && datesReady),
    retry: false,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("progress_facts", { p_student: studentId, p_from: from, p_to: to });
      if (error) throw error;
      return data as unknown as ProgressFacts;
    },
  });
  const { data: sent = [] } = useQuery({
    queryKey: ["parent-summaries", studentId],
    enabled: Boolean(studentId),
    queryFn: async () => {
      const { data, error } = await supabase.from("parent_summaries").select("*").eq("student_id", studentId).order("sent_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });
  const name = students.find(({ id }) => id === studentId)?.full_name ?? "";

  const confirm = async () => {
    if (!asking) return;
    setBusy(true);
    const { error } = "send" in asking
      ? await supabase.from("parent_summaries").insert({ student_id: studentId, date_from: from, date_to: to, body: body.trim() })
      : await supabase.from("parent_summaries").delete().eq("id", asking.takeBack).select("id").single();
    if (error) toast({ title: "That did not work", description: error.message, variant: "destructive" });
    else {
      toast({ title: "send" in asking ? "Summary sent" : "Summary taken back" });
      if ("send" in asking) setBody("");
    }
    await queryClient.invalidateQueries({ queryKey: ["parent-summaries"] });
    setBusy(false);
  };

  return (
    <DashboardLayout role={role} user={user}>
      <div className="space-y-6">
        <div>
          <h1 className="text-3xl font-bold">Parent Summaries</h1>
          <p className="mt-2 text-muted-foreground">Tell parents how their child is doing between report cards</p>
        </div>
        <Card>
          <CardHeader><CardTitle>Student and dates</CardTitle></CardHeader>
          <CardContent className="grid items-end gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="space-y-2">
              <Label>Class</Label>
              <Select value={classId} disabled={Boolean(body.trim())} onValueChange={(value) => { setClassId(value); setStudentId(""); }}>
                <SelectTrigger aria-label="Class"><SelectValue placeholder="Choose a class" /></SelectTrigger>
                <SelectContent>{classes.map(({ id, name: label }) => <SelectItem key={id} value={id}>{label}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Student</Label>
              <Select value={studentId} disabled={!students.length || Boolean(body.trim())} onValueChange={setStudentId}>
                <SelectTrigger aria-label="Student"><SelectValue placeholder={classId && studentsLoaded && !students.length ? "No active students" : "Choose a student"} /></SelectTrigger>
                <SelectContent>{students.map(({ id, full_name }) => <SelectItem key={id} value={id}>{full_name}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="space-y-2"><Label htmlFor="summary-from">First day</Label><Input id="summary-from" type="date" value={from} onChange={(event) => setFrom(event.target.value)} /></div>
            <div className="space-y-2"><Label htmlFor="summary-to">Last day</Label><Input id="summary-to" type="date" max={today} value={to} onChange={(event) => setTo(event.target.value)} /></div>
            {body.trim() && <p className="text-sm text-muted-foreground sm:col-span-2 lg:col-span-4">Send or clear the summary below before you choose another student.</p>}
          </CardContent>
        </Card>
        {studentId && (
          <Card>
            <CardHeader>
              <CardTitle>Summary for {name}'s parents</CardTitle>
              <CardDescription>Only the parents see it. The student does not.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              {!datesReady ? <p role="alert" className="text-sm text-destructive">The first day must be before the last day.</p>
                : factsError ? <p role="alert" className="text-sm text-destructive">{factsError.message}</p>
                : facts ? <Facts facts={facts} /> : <p className="text-sm text-muted-foreground">Loading…</p>}
              <AiTextDraft key={`${studentId}:${from}:${to}`} request={{ kind: "summary", studentId, from, to }} current={body} onUse={setBody} what="summary" disabled={!facts} />
              <div className="space-y-2">
                <Label htmlFor="summary-body">Summary</Label>
                <Textarea id="summary-body" rows={8} maxLength={3000} value={body} onChange={(event) => setBody(event.target.value)} />
              </div>
              <div className="flex gap-2">
                <Button disabled={!body.trim() || !datesReady || busy} onClick={() => setAsking({ send: true })}>Send to parents</Button>
                <Button variant="ghost" disabled={!body || busy} onClick={() => setBody("")}>Clear</Button>
              </div>
            </CardContent>
          </Card>
        )}
        {sent.length > 0 && (
          <Card>
            <CardHeader><CardTitle>Already sent</CardTitle></CardHeader>
            <CardContent className="divide-y">
              {sent.map((summary) => (
                <article key={summary.id} className="flex flex-wrap items-start justify-between gap-4 py-4 first:pt-0 last:pb-0">
                  <div className="space-y-2">
                    <h3 className="font-semibold">{periodText(summary)}</h3>
                    <p className="max-w-prose whitespace-pre-line text-sm">{summary.body}</p>
                  </div>
                  {(role === "admin" || summary.sent_by === user?.id) && (
                    <Button size="sm" variant="outline" disabled={busy} aria-label={`Take back the summary for ${periodText(summary)}`} onClick={() => setAsking({ takeBack: summary.id })}>Take back</Button>
                  )}
                </article>
              ))}
            </CardContent>
          </Card>
        )}
      </div>
      <AlertDialog open={Boolean(asking)} onOpenChange={(open) => { if (!open) setAsking(undefined); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{asking && "send" in asking ? `Send this summary to ${name}'s parents?` : "Take this summary back?"}</AlertDialogTitle>
            <AlertDialogDescription>
              {asking && "send" in asking ? "They can read it at once and get an alert." : "The parents can no longer see it, and its alert is removed. An email that has already gone out stays."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => void confirm()}>{asking && "send" in asking ? "Send" : "Take back"}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </DashboardLayout>
  );
};

export default ParentSummaries;
