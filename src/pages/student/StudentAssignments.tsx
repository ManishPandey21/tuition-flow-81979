import { useState, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import DashboardLayout from "@/components/dashboard/DashboardLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Calendar, FileText, Clock, CheckCircle, AlertCircle } from "lucide-react";
import { format, isPast, differenceInDays } from "date-fns";
import { useNavigate } from "react-router-dom";
import { formatAssignmentTime } from "@/lib/assignmentTime";
import { marksText } from "@/lib/assignments";

const StudentAssignments = () => {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState("pending");
  const [user, setUser] = useState<any>(null);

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

  const { data: studentData, isLoading: profileLoading, error: profileError } = useQuery({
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

  const { data: assignments, isLoading, error: assignmentsError, refetch } = useQuery({
    queryKey: ["student-assignments", studentData?.id],
    queryFn: async () => {
      if (!studentData?.id) return [];

      const { data, error } = await supabase
        .from("assignments")
        .select(`
          *,
          assignment_submissions!left(
            id,
            status,
            submission_date,
            marks_obtained,
            submission_corrections(id)
          )
        `)
        .eq("status", "published")
        .eq("assignment_submissions.student_id", studentData.id)
        .order("due_date");

      if (error) throw error;
      return data;
    },
    enabled: !!studentData?.id,
     refetchInterval: 30_000,
  });

  const pendingAssignments = assignments?.filter(a => 
    !a.assignment_submissions || a.assignment_submissions.length === 0
  );

  const submittedAssignments = assignments?.filter(a => 
    a.assignment_submissions && a.assignment_submissions.length > 0
  );

  const getUrgencyBadge = (dueDate: string) => {
    const days = differenceInDays(new Date(dueDate), new Date());
    if (days < 0) {
      return <Badge className="bg-red-700">Overdue</Badge>;
    } else if (days <= 2) {
      return <Badge className="bg-orange-700">Due Soon</Badge>;
    }
    return null;
  };

  const getDifficultyColor = (level: string | null) => {
    switch (level) {
      case "easy": return "bg-blue-700";
      case "medium": return "bg-orange-700";
      case "hard": return "bg-red-700";
      default: return "bg-gray-500";
    }
  };

  const AssignmentCard = ({ assignment, isSubmitted }: any) => {
    const work = isSubmitted ? assignment.assignment_submissions[0] : undefined;
    const isMarked = work?.marks_obtained != null;
    return (
    <Card className="hover:shadow-lg transition-shadow">
      <CardHeader className="pb-3">
        <div className="flex items-start justify-between">
          <div className="space-y-1 flex-1">
            <CardTitle className="text-xl">{assignment.title}</CardTitle>
            <div className="flex flex-wrap gap-2 mt-2">
              <Badge variant="outline">{assignment.subject}</Badge>
              {assignment.difficulty_level && (
                <Badge className={getDifficultyColor(assignment.difficulty_level)}>
                  {assignment.difficulty_level}
                </Badge>
              )}
              {!isSubmitted && getUrgencyBadge(assignment.due_date)}
              {isSubmitted && (
                <Badge className="bg-green-700">
                  <CheckCircle className="h-3 w-3 mr-1" />
                  {isMarked ? `Marked: ${marksText(work.marks_obtained, assignment.total_marks)}` : "Submitted"}
                </Badge>
              )}
              {isMarked && work.submission_corrections?.length > 0 && <Badge variant="secondary">Corrected copy ready</Badge>}
            </div>
          </div>
        </div>
      </CardHeader>
      <CardContent>
        {assignment.description && (
          <p className="text-sm text-muted-foreground mb-4">
            {assignment.description}
          </p>
        )}
        <div className="flex flex-wrap gap-4 text-sm text-muted-foreground mb-4">
          <div className="flex items-center gap-1">
            <Calendar className="h-4 w-4" />
             Due: {formatAssignmentTime(assignment.due_date)}
          </div>
          {assignment.total_marks && (
            <div className="flex items-center gap-1">
              <FileText className="h-4 w-4" />
              Marks: {assignment.total_marks}
            </div>
          )}
        </div>
        <div className="flex gap-2">
          <Button 
            onClick={() => navigate(`/student/assignment/${assignment.id}`)}
            className="flex-1"
          >
            {isMarked ? "View marks and feedback" : isSubmitted ? "View Submission" : "Start Assignment"}
          </Button>
        </div>
      </CardContent>
    </Card>
    );
  };

  if (isLoading || profileLoading || !user) {
    return (
      <DashboardLayout role="student" user={user}>
        <div>Loading assignments...</div>
      </DashboardLayout>
    );
  }

  if (profileError || assignmentsError) {
    return (
      <DashboardLayout role="student" user={user}>
        <div className="space-y-4" role="alert">
          <h1 className="text-3xl font-bold">My Assignments</h1>
          <p className="text-destructive">Unable to load assignments. Please try again.</p>
          <Button variant="outline" onClick={() => refetch()}>Try again</Button>
        </div>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout role="student" user={user}>
      <div className="space-y-6">
        <div>
          <h1 className="text-3xl font-bold">My Assignments</h1>
          <p className="text-muted-foreground mt-2">
            View and submit your homework assignments
          </p>
        </div>

        <Tabs value={activeTab} onValueChange={setActiveTab}>
          <TabsList>
            <TabsTrigger value="pending" className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4" />
              Pending ({pendingAssignments?.length || 0})
            </TabsTrigger>
            <TabsTrigger value="submitted" className="flex items-center gap-2">
              <CheckCircle className="h-4 w-4" />
              Submitted ({submittedAssignments?.length || 0})
            </TabsTrigger>
          </TabsList>

          <TabsContent value="pending" className="mt-6">
            {pendingAssignments && pendingAssignments.length > 0 ? (
              <div className="grid gap-4">
                {pendingAssignments.map((assignment) => (
                  <AssignmentCard key={assignment.id} assignment={assignment} isSubmitted={false} />
                ))}
              </div>
            ) : (
              <Card>
                <CardContent className="py-8 text-center">
                  <CheckCircle className="h-12 w-12 mx-auto mb-4 text-green-700" />
                  <p className="text-muted-foreground">No pending assignments</p>
                </CardContent>
              </Card>
            )}
          </TabsContent>

          <TabsContent value="submitted" className="mt-6">
            {submittedAssignments && submittedAssignments.length > 0 ? (
              <div className="grid gap-4">
                {submittedAssignments.map((assignment) => (
                  <AssignmentCard key={assignment.id} assignment={assignment} isSubmitted={true} />
                ))}
              </div>
            ) : (
              <Card>
                <CardContent className="py-8 text-center">
                  <p className="text-muted-foreground">No submitted assignments yet</p>
                </CardContent>
              </Card>
            )}
          </TabsContent>
        </Tabs>
      </div>
    </DashboardLayout>
  );
};

export default StudentAssignments;