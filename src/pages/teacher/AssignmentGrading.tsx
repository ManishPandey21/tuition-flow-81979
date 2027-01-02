import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import type { User } from "@supabase/supabase-js";
import { ClipboardCheck } from "lucide-react";
import { AssignmentFiles } from "@/components/assignments/AssignmentFiles";
import DashboardLayout from "@/components/dashboard/DashboardLayout";
import { MarkingPanel, type Submission } from "@/components/teacher/assignments/MarkingPanel";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { supabase } from "@/integrations/supabase/client";
import { formatAssignmentTime } from "@/lib/assignmentTime";
import { ensureUserRole } from "@/lib/auth/ensureUserRole";

type Student = { id: string; full_name: string; student_id: string | null; enrollment_status?: string | null };

const loadAssignment = async (id: string) => {
  const { data, error } = await supabase.from("assignments").select("*, classes(name), assignment_attachments(id, file_name, file_path)").eq("id", id).single();
  if (error) throw error;
  return data;
};

/** Everyone the homework was set for, with what they handed in. */
const loadWork = async (assignment: Awaited<ReturnType<typeof loadAssignment>>) => {
  const [handedIn, setFor] = await Promise.all([
    supabase.from("assignment_submissions")
      .select("*, students(id, full_name, student_id), submission_attachments(id, file_name, file_path), submission_corrections(id, file_name, file_path)")
      .eq("assignment_id", assignment.id),
    assignment.assign_to === "all"
      ? supabase.from("student_classes").select("students(id, full_name, student_id, enrollment_status)").eq("class_id", assignment.class_id!)
      : supabase.from("assignment_students").select("students(id, full_name, student_id, enrollment_status)").eq("assignment_id", assignment.id),
  ]);
  if (handedIn.error) throw handedIn.error;
  if (setFor.error) throw setFor.error;
  const rows = handedIn.data.map(({ students, ...submission }) => ({ student: students as Student, submission: submission as Submission | undefined }));
  const known = new Set(rows.map(({ student }) => student?.id));
  for (const { students } of setFor.data as { students: Student | null }[]) {
    if (students && !known.has(students.id) && students.enrollment_status === "active") rows.push({ student: students, submission: undefined });
  }
  return rows.filter(({ student }) => student).sort((a, b) => a.student.full_name.localeCompare(b.student.full_name));
};

const AssignmentGrading = () => {
  const { assignmentId } = useParams();
  const navigate = useNavigate();
  const [user, setUser] = useState<User | null>(null);
  const [openStudent, setOpenStudent] = useState("");

  useEffect(() => {
    const checkAuth = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) {
        navigate("/auth?role=teacher");
        return;
      }
      await ensureUserRole(session.user, "teacher");
      setUser(session.user);
    };
    checkAuth();
  }, [navigate]);

  const assignmentQuery = useQuery({ queryKey: ["assignment-grading", assignmentId], queryFn: () => loadAssignment(assignmentId!), enabled: !!assignmentId });
  const assignment = assignmentQuery.data;
  const workQuery = useQuery({ queryKey: ["assignment-submissions", assignmentId], queryFn: () => loadWork(assignment!), enabled: !!assignment });

  if (assignmentQuery.isError || workQuery.isError) {
    return (
      <DashboardLayout role="teacher" user={user}>
        <div role="alert" className="space-y-4">
          <p className="text-destructive">This homework could not be loaded. Please try again.</p>
          <Button variant="outline" onClick={() => { assignmentQuery.refetch(); workQuery.refetch(); }}>Try again</Button>
        </div>
      </DashboardLayout>
    );
  }
  if (!user || !assignment || !workQuery.data) {
    return <DashboardLayout role="teacher" user={user}><Skeleton className="mb-6 h-10 w-64" /><Skeleton className="h-96 w-full" /></DashboardLayout>;
  }

  const rows = workQuery.data;
  const draft = assignment.status === "draft";
  const handedIn = rows.filter(({ submission }) => submission);
  const marked = handedIn.filter(({ submission }) => submission!.marks_obtained != null);
  const open = rows.find(({ student }) => student.id === openStudent);

  // Back to the same student in the list, so a whole class can be marked one after another.
  const close = () => { document.getElementById(`mark-${openStudent}`)?.focus(); setOpenStudent(""); };

  const state = (submission?: Submission) =>
    !submission ? <Badge variant="outline">Not handed in</Badge>
      : submission.marks_obtained != null ? <Badge className="bg-green-700">Marked</Badge>
      : submission.status === "late" ? <Badge className="bg-orange-700">Late</Badge>
      : <Badge variant="secondary">To mark</Badge>;

  return (
    <DashboardLayout role="teacher" user={user}>
      <div className="space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <h1 className="break-words text-3xl font-bold">{assignment.title}</h1>
            <p className="mt-2 text-muted-foreground">
              {[assignment.classes?.name, assignment.subject, `Due ${formatAssignmentTime(assignment.due_date)}`].filter(Boolean).join(", ")}
            </p>
            {!draft && <p className="mt-1 tabular-nums">{handedIn.length} of {rows.length} handed in, {marked.length} marked, {handedIn.length - marked.length} to mark</p>}
          </div>
          <Button variant="outline" onClick={() => navigate("/teacher/assignments")}>Back to Assignments</Button>
        </div>

        <AssignmentFiles title="Question files" files={assignment.assignment_attachments} />

        {draft ? (
          <Card><CardContent className="py-8 text-center text-muted-foreground">This homework is still a draft. Publish it from the assignments list so students can hand in their work.</CardContent></Card>
        ) : (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
            <Card className="min-w-0 lg:col-span-3">
              <CardHeader><CardTitle>Students</CardTitle></CardHeader>
              <CardContent>
                {rows.length === 0 ? <p className="text-muted-foreground">There are no students in this class yet.</p> : (
                  <ul className="divide-y">
                    {rows.map(({ student, submission }) => (
                      <li key={student.id} className={`flex flex-wrap items-center gap-x-4 gap-y-2 px-3 py-3 ${student.id === openStudent ? "bg-muted" : ""}`}>
                        <div className="min-w-0 flex-1 basis-40">
                          <p className="break-words font-medium">{student.full_name}</p>
                          {submission && <p className="text-sm text-muted-foreground">{formatAssignmentTime(submission.submission_date)}</p>}
                        </div>
                        <div className="flex flex-1 items-center justify-end gap-3">
                          {submission?.marks_obtained != null && (
                            <span className="whitespace-nowrap font-medium tabular-nums">{assignment.total_marks == null ? submission.marks_obtained : `${submission.marks_obtained}/${assignment.total_marks}`}</span>
                          )}
                          <span className="whitespace-nowrap">{state(submission)}</span>
                          <Button id={`mark-${student.id}`} variant="outline" size="sm" className="min-w-20" aria-label={`${submission?.marks_obtained != null ? "Review" : "Mark"} ${student.full_name}`} onClick={() => setOpenStudent(student.id)}>
                            {submission?.marks_obtained != null ? "Review" : "Mark"}
                          </Button>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>

            <div className="min-w-0 lg:col-span-2">
              {open ? (
                <MarkingPanel key={open.student.id} assignment={assignment} student={open.student} submission={open.submission} teacherId={user.id} onClose={close} />
              ) : (
                <Card>
                  <CardContent className="py-8 text-center">
                    <ClipboardCheck aria-hidden className="mx-auto mb-4 h-10 w-10 text-muted-foreground" />
                    <p className="text-muted-foreground">Choose a student to enter marks and upload the corrected copy.</p>
                  </CardContent>
                </Card>
              )}
            </div>
          </div>
        )}
      </div>
    </DashboardLayout>
  );
};

export default AssignmentGrading;
