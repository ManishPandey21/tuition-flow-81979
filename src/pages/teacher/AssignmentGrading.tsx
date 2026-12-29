import { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import DashboardLayout from "@/components/dashboard/DashboardLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { ensureUserRole } from "@/lib/auth/ensureUserRole";
import { format } from "date-fns";
import { FileText, Download, Save } from "lucide-react";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { AiDraftButton, AiSuggestion } from "@/components/ai/AiDraft";
import { draftWithAi, useAiDraftsOn, type HomeworkDraft } from "@/lib/aiDrafts";
import { marksInRange } from "@/lib/testResults";

const AssignmentGrading = () => {
  const { assignmentId } = useParams();
  const navigate = useNavigate();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [user, setUser] = useState<any>(null);
  const [selectedSubmission, setSelectedSubmission] = useState<any>(null);
  const [marks, setMarks] = useState("");
  const [feedback, setFeedback] = useState("");
  const aiOn = useAiDraftsOn();
  const [draft, setDraft] = useState<HomeworkDraft & { submissionId: string }>();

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

  const { data: assignment } = useQuery({
    queryKey: ["assignment-grading", assignmentId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("assignments")
        .select(`
          *,
          classes(name)
        `)
        .eq("id", assignmentId)
        .single();

      if (error) throw error;
      return data;
    },
    enabled: !!assignmentId,
  });

  const { data: submissions, refetch } = useQuery({
    queryKey: ["assignment-submissions", assignmentId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("assignment_submissions")
        .select(`
          *,
          students(full_name, student_id),
          submission_attachments(*)
        `)
        .eq("assignment_id", assignmentId)
        .order("submission_date", { ascending: false });

      if (error) throw error;
      return data;
    },
    enabled: !!assignmentId,
  });

  useEffect(() => {
    setDraft(undefined);
    if (selectedSubmission) {
      setMarks(selectedSubmission.marks_obtained?.toString() || "");
      setFeedback(selectedSubmission.feedback || "");
    }
  }, [selectedSubmission]);

  const gradeMutation = useMutation({
    mutationFn: async () => {
      if (!selectedSubmission) throw new Error("No submission selected");
      if (!marksInRange(parseFloat(marks), assignment.total_marks)) {
        throw new Error(assignment.total_marks == null ? "Marks can't be negative" : `Marks must be from 0 to ${assignment.total_marks}`);
      }

      const { error } = await supabase
        .from("assignment_submissions")
        .update({
          marks_obtained: parseFloat(marks),
          feedback: feedback,
          graded_by: user.id,
          graded_at: new Date().toISOString(),
        })
        .eq("id", selectedSubmission.id);

      if (error) throw error;
    },
    onSuccess: () => {
      toast({
        title: "Success",
        description: "Submission graded successfully",
      });
      queryClient.invalidateQueries({ queryKey: ["assignment-submissions"] });
      setSelectedSubmission(null);
      refetch();
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const downloadFile = async (filePath: string, fileName: string) => {
    try {
      const { data, error } = await supabase.storage
        .from('assignment-files')
        .download(filePath);

      if (error) throw error;

      const url = URL.createObjectURL(data);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (error: any) {
      toast({
        title: "Error",
        description: "Failed to download file",
        variant: "destructive",
      });
    }
  };

  if (!user || !assignment) {
    return (
      <DashboardLayout role="teacher" user={user}>
        <div>Loading...</div>
      </DashboardLayout>
    );
  }

  const gradedCount = submissions?.filter(s => s.marks_obtained !== null).length || 0;
  const totalSubmissions = submissions?.length || 0;

  return (
    <DashboardLayout role="teacher" user={user}>
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold">{assignment.title}</h1>
            <p className="text-muted-foreground mt-2">Grade Submissions</p>
          </div>
          <Button variant="outline" onClick={() => navigate("/teacher/assignments")}>
            Back to Assignments
          </Button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <Card>
            <CardHeader>
              <CardTitle>Total Submissions</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-bold">{totalSubmissions}</div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Graded</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-bold text-green-700">{gradedCount}</div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Pending</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-bold text-orange-700">
                {totalSubmissions - gradedCount}
              </div>
            </CardContent>
          </Card>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2">
            <Card>
              <CardHeader>
                <CardTitle>Submissions</CardTitle>
              </CardHeader>
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Student</TableHead>
                      <TableHead>Student ID</TableHead>
                      <TableHead>Submitted</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Marks</TableHead>
                      <TableHead>Action</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {submissions?.map((submission) => (
                      <TableRow key={submission.id}>
                        <TableCell>{submission.students?.full_name}</TableCell>
                        <TableCell>{submission.students?.student_id}</TableCell>
                        <TableCell>
                          {format(new Date(submission.submission_date), "PPP")}
                        </TableCell>
                        <TableCell>
                          <Badge>{submission.status}</Badge>
                        </TableCell>
                        <TableCell>
                          {submission.marks_obtained !== null
                            ? `${submission.marks_obtained}/${assignment.total_marks}`
                            : "Not graded"}
                        </TableCell>
                        <TableCell>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => setSelectedSubmission(submission)}
                          >
                            {submission.marks_obtained !== null ? "Review" : "Grade"}
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </div>

          <div>
            {selectedSubmission ? (
              <Card>
                <CardHeader>
                  <CardTitle>Grade Submission</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div>
                    <div className="text-sm font-medium mb-1">Student</div>
                    <div className="text-sm text-muted-foreground">
                      {selectedSubmission.students?.full_name}
                    </div>
                  </div>

                  <div>
                    <div className="text-sm font-medium mb-1">Submission Text</div>
                    <div className="p-3 bg-muted rounded-lg text-sm">
                      {selectedSubmission.submission_text || "No text submitted"}
                    </div>
                  </div>

                  {selectedSubmission.submission_attachments && 
                   selectedSubmission.submission_attachments.length > 0 && (
                    <div>
                      <div className="text-sm font-medium mb-2">Attached Files</div>
                      <div className="space-y-2">
                        {selectedSubmission.submission_attachments.map((file: any) => (
                          <div
                            key={file.id}
                            className="flex items-center justify-between p-2 border rounded"
                          >
                            <div className="flex items-center gap-2">
                              <FileText className="h-4 w-4" />
                              <span className="text-sm">{file.file_name}</span>
                            </div>
                            <Button aria-label={`Download ${file.file_name}`}
                              variant="ghost"
                              size="sm"
                              onClick={() => downloadFile(file.file_path, file.file_name)}
                            >
                              <Download className="h-4 w-4" />
                            </Button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {aiOn && (selectedSubmission.submission_text?.trim() ? (
                    <AiDraftButton key={selectedSubmission.id} label="Suggest marks and feedback" onDraft={async () => {
                      const submissionId = selectedSubmission.id;
                      setDraft({ submissionId, ...await draftWithAi<HomeworkDraft>({ kind: "homework", submissionId }) });
                    }} />
                  ) : (
                    <p className="text-sm text-muted-foreground">AI can suggest marks for typed answers only. Please mark this one by hand.</p>
                  ))}
                  {draft?.submissionId === selectedSubmission.id && (
                    <AiSuggestion
                      title={draft.marks === null ? "Suggested feedback" : `Suggested: ${draft.marks} out of ${assignment.total_marks}`}
                      check={draft.check}
                      useLabel={draft.marks === null ? "Use this feedback" : "Use marks and feedback"}
                      onUse={() => { if (draft.marks !== null) setMarks(String(draft.marks)); setFeedback(draft.feedback); setDraft(undefined); }}
                      onDismiss={() => setDraft(undefined)}
                    >
                      {[selectedSubmission.submission_attachments?.length ? "The attached files were not read." : "", draft.reason, `Feedback: ${draft.feedback}`].filter(Boolean).join("\n\n")}
                    </AiSuggestion>
                  )}

                  <div>
                    <label className="text-sm font-medium">
                      Marks (out of {assignment.total_marks})
                    </label>
                    <Input
                      type="number"
                      value={marks}
                      onChange={(e) => setMarks(e.target.value)}
                      placeholder="Enter marks"
                      min="0"
                      max={assignment.total_marks}
                      className="mt-1"
                    />
                  </div>

                  <div>
                    <label className="text-sm font-medium">Feedback</label>
                    <Textarea
                      value={feedback}
                      onChange={(e) => setFeedback(e.target.value)}
                      placeholder="Enter feedback for the student..."
                      rows={5}
                      className="mt-1"
                    />
                  </div>

                  <div className="flex gap-2">
                    <Button
                      onClick={() => gradeMutation.mutate()}
                      disabled={!marks}
                      className="flex-1"
                    >
                      <Save className="h-4 w-4 mr-2" />
                      Save Grade
                    </Button>
                    <Button
                      variant="outline"
                      onClick={() => setSelectedSubmission(null)}
                    >
                      Cancel
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ) : (
              <Card>
                <CardContent className="py-8 text-center">
                  <FileText className="h-12 w-12 mx-auto mb-4 text-muted-foreground" />
                  <p className="text-muted-foreground">
                    Select a submission to grade
                  </p>
                </CardContent>
              </Card>
            )}
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
};

export default AssignmentGrading;