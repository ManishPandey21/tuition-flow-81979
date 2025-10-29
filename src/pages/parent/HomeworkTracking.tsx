import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { ParentSidebar } from "@/components/parent/ParentSidebar";
import { useToast } from "@/hooks/use-toast";
import { format, isPast } from "date-fns";
import { BookOpen, Clock, CheckCircle, XCircle } from "lucide-react";

export default function HomeworkTracking() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [loading, setLoading] = useState(true);
  const [children, setChildren] = useState<any[]>([]);
  const [selectedChildId, setSelectedChildId] = useState<string | null>(null);
  const [assignments, setAssignments] = useState<any[]>([]);

  useEffect(() => {
    checkAuth();
  }, []);

  useEffect(() => {
    if (selectedChildId) {
      fetchAssignments();
    }
  }, [selectedChildId]);

  const checkAuth = async () => {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) {
      navigate("/auth");
      return;
    }
    await fetchChildren(session.user.id);
  };

  const fetchChildren = async (userId: string) => {
    const { data, error } = await supabase
      .from("parents")
      .select(`
        id,
        student_id,
        students (
          id,
          student_id,
          full_name,
          grade
        )
      `)
      .eq("user_id", userId);

    if (error) {
      toast({ title: "Error fetching children", variant: "destructive" });
      setLoading(false);
      return;
    }

    if (data && data.length > 0) {
      setChildren(data);
      setSelectedChildId(data[0].student_id);
    }
    setLoading(false);
  };

  const fetchAssignments = async () => {
    setLoading(true);

    // Get student's classes
    const { data: studentClasses } = await supabase
      .from("student_classes")
      .select("class_id")
      .eq("student_id", selectedChildId);

    if (!studentClasses || studentClasses.length === 0) {
      setAssignments([]);
      setLoading(false);
      return;
    }

    const classIds = studentClasses.map((sc) => sc.class_id);

    // Fetch assignments
    const { data: assignmentsData, error } = await supabase
      .from("assignments")
      .select(`
        *,
        assignment_submissions (
          id,
          status,
          submission_date,
          marks_obtained,
          feedback
        )
      `)
      .in("class_id", classIds)
      .eq("status", "published")
      .order("due_date", { ascending: false });

    if (error) {
      toast({ title: "Error fetching assignments", variant: "destructive" });
      setLoading(false);
      return;
    }

    setAssignments(assignmentsData || []);
    setLoading(false);
  };

  const pendingAssignments = assignments.filter((a) => !a.assignment_submissions || a.assignment_submissions.length === 0);
  const submittedAssignments = assignments.filter((a) => a.assignment_submissions && a.assignment_submissions.length > 0);
  const overdueAssignments = pendingAssignments.filter((a) => isPast(new Date(a.due_date)));

  const selectedChild = children.find((c) => c.student_id === selectedChildId);

  if (loading) {
    return (
      <SidebarProvider>
        <div className="flex min-h-screen w-full">
          <ParentSidebar />
          <main className="flex-1 p-6">
            <Skeleton className="h-10 w-48 mb-6" />
            <Skeleton className="h-96 w-full" />
          </main>
        </div>
      </SidebarProvider>
    );
  }

  return (
    <SidebarProvider>
      <div className="flex min-h-screen w-full">
        <ParentSidebar />
        <main className="flex-1 p-6">
          <div className="mb-6 flex items-center justify-between">
            <div>
              <h1 className="text-3xl font-bold">Homework Tracking</h1>
              <p className="text-muted-foreground">
                Track assignments for {selectedChild?.students?.full_name}
              </p>
            </div>
            <SidebarTrigger />
          </div>

          {children.length > 1 && (
            <Card className="mb-6">
              <CardHeader>
                <CardTitle>Select Child</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="flex gap-2 flex-wrap">
                  {children.map((child) => (
                    <Button
                      key={child.student_id}
                      variant={selectedChildId === child.student_id ? "default" : "outline"}
                      onClick={() => setSelectedChildId(child.student_id)}
                    >
                      {child.students?.full_name}
                    </Button>
                  ))}
                </div>
              </CardContent>
            </Card>
          )}

          <div className="grid gap-6 md:grid-cols-4 mb-6">
            <Card>
              <CardHeader>
                <CardTitle className="text-sm font-medium flex items-center gap-2">
                  <BookOpen className="h-4 w-4" />
                  Total
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{assignments.length}</div>
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle className="text-sm font-medium flex items-center gap-2">
                  <Clock className="h-4 w-4 text-yellow-600" />
                  Pending
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold text-yellow-600">{pendingAssignments.length}</div>
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle className="text-sm font-medium flex items-center gap-2">
                  <CheckCircle className="h-4 w-4 text-green-600" />
                  Submitted
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold text-green-600">{submittedAssignments.length}</div>
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle className="text-sm font-medium flex items-center gap-2">
                  <XCircle className="h-4 w-4 text-red-600" />
                  Overdue
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold text-red-600">{overdueAssignments.length}</div>
              </CardContent>
            </Card>
          </div>

          <Tabs defaultValue="all" className="w-full">
            <TabsList className="grid w-full grid-cols-4">
              <TabsTrigger value="all">All</TabsTrigger>
              <TabsTrigger value="pending">Pending</TabsTrigger>
              <TabsTrigger value="submitted">Submitted</TabsTrigger>
              <TabsTrigger value="overdue">Overdue</TabsTrigger>
            </TabsList>
            
            <TabsContent value="all" className="space-y-4">
              {assignments.map((assignment) => (
                <Card key={assignment.id}>
                  <CardHeader>
                    <div className="flex items-start justify-between">
                      <div>
                        <CardTitle className="text-lg">{assignment.title}</CardTitle>
                        <p className="text-sm text-muted-foreground">{assignment.subject}</p>
                      </div>
                      <Badge variant={assignment.assignment_submissions?.length > 0 ? "default" : isPast(new Date(assignment.due_date)) ? "destructive" : "secondary"}>
                        {assignment.assignment_submissions?.length > 0 ? "Submitted" : isPast(new Date(assignment.due_date)) ? "Overdue" : "Pending"}
                      </Badge>
                    </div>
                  </CardHeader>
                  <CardContent>
                    <p className="text-sm mb-3">{assignment.description}</p>
                    <div className="flex items-center justify-between text-sm">
                      <span className="text-muted-foreground">
                        Due: {format(new Date(assignment.due_date), "PPP")}
                      </span>
                      {assignment.assignment_submissions?.length > 0 && assignment.assignment_submissions[0].marks_obtained && (
                        <span className="font-semibold">
                          Score: {assignment.assignment_submissions[0].marks_obtained}/{assignment.total_marks}
                        </span>
                      )}
                    </div>
                  </CardContent>
                </Card>
              ))}
            </TabsContent>

            <TabsContent value="pending" className="space-y-4">
              {pendingAssignments.map((assignment) => (
                <Card key={assignment.id}>
                  <CardHeader>
                    <div className="flex items-start justify-between">
                      <div>
                        <CardTitle className="text-lg">{assignment.title}</CardTitle>
                        <p className="text-sm text-muted-foreground">{assignment.subject}</p>
                      </div>
                      <Badge variant={isPast(new Date(assignment.due_date)) ? "destructive" : "secondary"}>
                        {isPast(new Date(assignment.due_date)) ? "Overdue" : "Pending"}
                      </Badge>
                    </div>
                  </CardHeader>
                  <CardContent>
                    <p className="text-sm mb-3">{assignment.description}</p>
                    <span className="text-sm text-muted-foreground">
                      Due: {format(new Date(assignment.due_date), "PPP")}
                    </span>
                  </CardContent>
                </Card>
              ))}
            </TabsContent>

            <TabsContent value="submitted" className="space-y-4">
              {submittedAssignments.map((assignment) => (
                <Card key={assignment.id}>
                  <CardHeader>
                    <div className="flex items-start justify-between">
                      <div>
                        <CardTitle className="text-lg">{assignment.title}</CardTitle>
                        <p className="text-sm text-muted-foreground">{assignment.subject}</p>
                      </div>
                      <Badge>Submitted</Badge>
                    </div>
                  </CardHeader>
                  <CardContent>
                    <p className="text-sm mb-3">{assignment.description}</p>
                    <div className="space-y-2">
                      <div className="flex justify-between text-sm">
                        <span className="text-muted-foreground">Submitted:</span>
                        <span>{format(new Date(assignment.assignment_submissions[0].submission_date), "PPP")}</span>
                      </div>
                      {assignment.assignment_submissions[0].marks_obtained && (
                        <div className="flex justify-between text-sm">
                          <span className="text-muted-foreground">Score:</span>
                          <span className="font-semibold">{assignment.assignment_submissions[0].marks_obtained}/{assignment.total_marks}</span>
                        </div>
                      )}
                      {assignment.assignment_submissions[0].feedback && (
                        <div className="pt-2 border-t">
                          <p className="text-xs text-muted-foreground mb-1">Teacher Feedback:</p>
                          <p className="text-sm">{assignment.assignment_submissions[0].feedback}</p>
                        </div>
                      )}
                    </div>
                  </CardContent>
                </Card>
              ))}
            </TabsContent>

            <TabsContent value="overdue" className="space-y-4">
              {overdueAssignments.map((assignment) => (
                <Card key={assignment.id} className="border-red-200">
                  <CardHeader>
                    <div className="flex items-start justify-between">
                      <div>
                        <CardTitle className="text-lg">{assignment.title}</CardTitle>
                        <p className="text-sm text-muted-foreground">{assignment.subject}</p>
                      </div>
                      <Badge variant="destructive">Overdue</Badge>
                    </div>
                  </CardHeader>
                  <CardContent>
                    <p className="text-sm mb-3">{assignment.description}</p>
                    <span className="text-sm text-red-600">
                      Was due: {format(new Date(assignment.due_date), "PPP")}
                    </span>
                  </CardContent>
                </Card>
              ))}
            </TabsContent>
          </Tabs>
        </main>
      </div>
    </SidebarProvider>
  );
}
