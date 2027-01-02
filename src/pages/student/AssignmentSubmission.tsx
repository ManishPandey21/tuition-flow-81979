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
import { AssignmentFiles } from "@/components/assignments/AssignmentFiles";
import { MarkedWork } from "@/components/assignments/MarkedWork";
import { HomeworkMaterials } from "@/components/library/HomeworkMaterials";
import { useToast } from "@/hooks/use-toast";
import { isPast } from "date-fns";
import { Calendar, FileText, Upload, X, CheckCircle, AlertCircle } from "lucide-react";
import { Progress } from "@/components/ui/progress";
import { formatAssignmentTime } from "@/lib/assignmentTime";

const AssignmentSubmission = () => {
  const { assignmentId } = useParams();
  const navigate = useNavigate();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [user, setUser] = useState<any>(null);
  const [submissionText, setSubmissionText] = useState("");
  const [uploadedFiles, setUploadedFiles] = useState<File[]>([]);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);

  useEffect(() => {
    const checkAuth = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) {
        navigate("/auth?role=student");
        return;
      }
      setUser(session.user);
    };
    checkAuth();
  }, [navigate]);

  const { data: studentData } = useQuery({
    queryKey: ["student-assignment-profile", user?.id],
    queryFn: async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error("Not authenticated");

      const { data, error } = await supabase
        .from("students")
        .select("id")
        .eq("user_id", user.id)
        .single();

      if (error) throw error;
      return data;
    },
    enabled: !!user?.id,
  });

  const { data: assignment } = useQuery({
    queryKey: ["assignment", assignmentId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("assignments")
        .select(`
          *,
          classes(name),
          assignment_attachments(*)
        `)
        .eq("id", assignmentId)
        .single();

      if (error) throw error;
      return data;
    },
    enabled: !!assignmentId,
  });

  const { data: existingSubmission, isLoading: submissionLoading, error: submissionError, refetch: refetchSubmission } = useQuery({
    queryKey: ["submission", assignmentId, studentData?.id],
    queryFn: async () => {
      if (!studentData?.id || !assignmentId) return null;

      const { data, error } = await supabase
        .from("assignment_submissions")
        .select(`
          *,
          submission_attachments(*),
          submission_corrections(*)
        `)
        .eq("assignment_id", assignmentId)
        .eq("student_id", studentData.id)
        .maybeSingle();

      if (error) throw error;
      return data;
    },
    enabled: !!studentData?.id && !!assignmentId,
  });

  useEffect(() => {
    if (existingSubmission) {
      setSubmissionText(existingSubmission.submission_text || "");
    }
  }, [existingSubmission]);

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      const newFiles = Array.from(e.target.files);
      setUploadedFiles([...uploadedFiles, ...newFiles]);
    }
  };

  const removeFile = (index: number) => {
    setUploadedFiles(uploadedFiles.filter((_, i) => i !== index));
  };

  const uploadFiles = async (submissionId: string) => {
    let uploaded = 0;
    for (const file of uploadedFiles) {
      const fileName = `${submissionId}/${crypto.randomUUID()}_${file.name}`;
      
      const { error: uploadError } = await supabase.storage
        .from('assignment-files')
        .upload(fileName, file);

      if (uploadError) {
        throw new Error(`Could not upload ${file.name}: ${uploadError.message}`);
      }

      const { error: attachmentError } = await supabase.from('submission_attachments').insert({
        submission_id: submissionId,
        file_name: file.name,
        file_path: fileName,
        file_size: file.size,
        file_type: file.type,
      });
      if (attachmentError) throw new Error(`Could not save ${file.name}: ${attachmentError.message}`);

      uploaded++;
      setUploadProgress((uploaded / uploadedFiles.length) * 100);
    }
  };

  const submitMutation = useMutation({
    mutationFn: async () => {
      if (!studentData?.id || !assignmentId || !assignment) throw new Error("Assignment is still loading");
      if (submissionLoading || submissionError) throw new Error("Please reload your submission before saving");
      if (existingSubmission?.marks_obtained != null) throw new Error("Graded submissions cannot be changed");

      setUploading(true);
      setUploadProgress(0);

      let submissionId = existingSubmission?.id;

      if (existingSubmission) {
        // Update existing submission
        const { error } = await supabase
          .from("assignment_submissions")
          .update({
            submission_text: submissionText,
            submission_date: new Date().toISOString(),
            status: isPast(new Date(assignment.due_date)) ? "late" : "submitted",
          })
          .eq("id", existingSubmission.id)
          .select("id")
          .single();

        if (error) throw error;
      } else {
        // Create new submission
        const { data, error } = await supabase
          .from("assignment_submissions")
          .insert({
            assignment_id: assignmentId,
            student_id: studentData.id,
            submission_text: submissionText,
            status: isPast(new Date(assignment.due_date)) ? "late" : "submitted",
          })
          .select()
          .single();

        if (error) throw error;
        submissionId = data.id;
      }

      if (uploadedFiles.length > 0 && submissionId) {
        await uploadFiles(submissionId);
      }

      return submissionId;
    },
    onSuccess: () => {
      toast({
        title: "Success",
        description: "Assignment submitted successfully",
      });
      queryClient.invalidateQueries({ queryKey: ["submission"] });
      queryClient.invalidateQueries({ queryKey: ["student-assignments"] });
      queryClient.invalidateQueries({ queryKey: ["student-pending-assignments"] });
      setUploadedFiles([]);
      setUploading(false);
      refetchSubmission();
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message,
        variant: "destructive",
      });
      setUploading(false);
    },
  });

  if (!user || !assignment) {
    return (
      <DashboardLayout role="student" user={user}>
        <div>Loading...</div>
      </DashboardLayout>
    );
  }

  const isLate = isPast(new Date(assignment.due_date));
  const isSubmitted = !!existingSubmission;
  const isGraded = existingSubmission?.marks_obtained != null;

  return (
    <DashboardLayout role="student" user={user}>
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold">{assignment.title}</h1>
            <p className="text-muted-foreground mt-2">{assignment.subject}</p>
          </div>
          <Button variant="outline" onClick={() => navigate("/student/assignments")}>
            Back to Assignments
          </Button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-6">
            <Card>
              <CardHeader>
                <CardTitle>Assignment Details</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex flex-wrap gap-2">
                  <Badge variant="outline">{assignment.subject}</Badge>
                  {assignment.difficulty_level && (
                    <Badge>{assignment.difficulty_level}</Badge>
                  )}
                  {isLate && !isSubmitted && (
                    <Badge className="bg-red-700">
                      <AlertCircle className="h-3 w-3 mr-1" />
                      Overdue
                    </Badge>
                  )}
                  {isSubmitted && (
                    <Badge className="bg-green-700">
                      <CheckCircle className="h-3 w-3 mr-1" />
                      Submitted
                    </Badge>
                  )}
                </div>

                {assignment.description && (
                  <div>
                    <h3 className="font-semibold mb-2">Description</h3>
                    <p className="text-muted-foreground">{assignment.description}</p>
                  </div>
                )}

                {assignment.instructions && (
                  <div>
                    <h3 className="font-semibold mb-2">Instructions</h3>
                    <p className="text-muted-foreground whitespace-pre-wrap">
                      {assignment.instructions}
                    </p>
                  </div>
                )}

                <AssignmentFiles title="Assignment Files" files={assignment.assignment_attachments} />
              </CardContent>
            </Card>

            <HomeworkMaterials assignmentId={assignment.id} subject={assignment.subject} />

            {isGraded && (
              <Card>
                <CardHeader><CardTitle>Marks and feedback</CardTitle></CardHeader>
                <CardContent><MarkedWork submission={existingSubmission} totalMarks={assignment.total_marks} /></CardContent>
              </Card>
            )}

            <Card>
              <CardHeader>
                <CardTitle>Your Submission</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div>
                  <label htmlFor="submission-text" className="text-sm font-medium">Submission Text</label>
                  <Textarea
                    id="submission-text"
                    value={submissionText}
                    onChange={(e) => setSubmissionText(e.target.value)}
                    placeholder="Enter your submission here..."
                    rows={8}
                    disabled={uploading || submissionLoading || !!submissionError || isGraded}
                    className="mt-2"
                  />
                </div>

                {!isGraded && (
                  <div>
                    <label htmlFor="submission-files" className="text-sm font-medium">Attach Files</label>
                    <div className="mt-2 border-2 border-dashed rounded-lg p-4">
                      <Input
                        id="submission-files"
                        type="file"
                        multiple
                        onChange={handleFileSelect}
                        disabled={uploading || submissionLoading || !!submissionError || isGraded}
                        className="cursor-pointer"
                      />
                      {uploadedFiles.length > 0 && (
                        <div className="mt-4 space-y-2">
                          {uploadedFiles.map((file, index) => (
                            <div key={index} className="flex items-center justify-between bg-muted p-2 rounded">
                              <span className="text-sm">{file.name}</span>
                              <Button aria-label="Remove attachment"
                                type="button"
                                variant="ghost"
                                size="sm"
                                onClick={() => removeFile(index)}
                                disabled={uploading}
                              >
                                <X className="h-4 w-4" />
                              </Button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                )}

                <AssignmentFiles title="Submitted Files" files={existingSubmission?.submission_attachments} />

                {uploading && (
                  <div className="space-y-2">
                    <Progress value={uploadProgress} />
                    <p className="text-sm text-muted-foreground text-center">
                      Uploading... {Math.round(uploadProgress)}%
                    </p>
                  </div>
                )}

                {submissionError && <p role="alert" className="text-destructive">Unable to load your submission. Please reload this page.</p>}
                {!isGraded && (
                  <Button
                    onClick={() => submitMutation.mutate()}
                    disabled={uploading || submissionLoading || !!submissionError || (!submissionText.trim() && uploadedFiles.length === 0)}
                    className="w-full"
                  >
                    <Upload className="h-4 w-4 mr-2" />
                    {isSubmitted ? "Update Submission" : "Submit Assignment"}
                  </Button>
                )}
              </CardContent>
            </Card>
          </div>

          <div className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle>Assignment Info</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex items-center gap-2 text-sm">
                  <Calendar className="h-4 w-4 text-muted-foreground" />
                  <div>
                    <div className="font-medium">Due Date</div>
                    <div className="text-muted-foreground">
                      {formatAssignmentTime(assignment.due_date)}
                    </div>
                  </div>
                </div>

                {assignment.total_marks && (
                  <div className="flex items-center gap-2 text-sm">
                    <FileText className="h-4 w-4 text-muted-foreground" />
                    <div>
                      <div className="font-medium">Total Marks</div>
                      <div className="text-muted-foreground">{assignment.total_marks}</div>
                    </div>
                  </div>
                )}

                <div className="flex items-center gap-2 text-sm">
                  <FileText className="h-4 w-4 text-muted-foreground" />
                  <div>
                    <div className="font-medium">Class</div>
                    <div className="text-muted-foreground">{assignment.classes?.name || "N/A"}</div>
                  </div>
                </div>
              </CardContent>
            </Card>

            {existingSubmission && (
              <Card>
                <CardHeader>
                  <CardTitle>Submission Status</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div>
                    <div className="text-sm font-medium">Status</div>
                    <Badge className="mt-1">{isGraded ? "Marked" : existingSubmission.status === "late" ? "Handed in late" : "Handed in"}</Badge>
                  </div>

                  <div>
                    <div className="text-sm font-medium">Submitted On</div>
                    <div className="text-sm text-muted-foreground mt-1">
                      {formatAssignmentTime(existingSubmission.submission_date)}
                    </div>
                  </div>

                  {existingSubmission.graded_at && (
                    <div>
                      <div className="text-sm font-medium">Graded On</div>
                      <div className="text-sm text-muted-foreground mt-1">
                        {formatAssignmentTime(existingSubmission.graded_at)}
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>
            )}
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
};

export default AssignmentSubmission;