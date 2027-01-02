import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { HomeworkCard } from "@/components/parent/HomeworkCard";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import DashboardLayout from "@/components/dashboard/DashboardLayout";
import { useToast } from "@/hooks/use-toast";
import { ensureUserRole } from "@/lib/auth/ensureUserRole";
import { isPast } from "date-fns";
import { BookOpen, Clock, CheckCircle, XCircle } from "lucide-react";

export default function HomeworkTracking() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState<any>(null);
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
    await ensureUserRole(session.user, "parent");
    setUser(session.user);
    await fetchChildren(session.user.id);
  };

  const fetchChildren = async (userId: string) => {
    try {
      const { data, error } = await supabase
        .from("parents")
        .select(`
          id,
          student_id,
          students:students!parents_student_id_fkey (
            id,
            student_id,
            full_name,
            grade
          )
        `)
        .eq("user_id", userId);

      if (error) throw error;

      if (data && data.length > 0) {
        setChildren(data);
        setSelectedChildId(data[0].student_id);
      } else {
        toast({ 
          title: "No children found", 
          description: "Please contact the school to link your account to your child's profile",
          variant: "destructive" 
        });
      }
    } catch (err: any) {
      toast({ 
        title: "Error loading data", 
        description: err.message || "Failed to fetch children information",
        variant: "destructive" 
      });
    } finally {
      setLoading(false);
    }
  };

  const fetchAssignments = async () => {
    setLoading(true);

    try {
      // Get student's classes
      const { data: studentClasses, error: classError } = await supabase
        .from("student_classes")
        .select("class_id")
        .eq("student_id", selectedChildId);

      if (classError) throw classError;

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
            student_id,
            submission_date,
            marks_obtained,
            feedback,
            submission_text,
            submission_attachments (id, file_name, file_path),
            submission_corrections (id, file_name, file_path)
          ),
          assignment_attachments (id, file_name, file_path),
          assignment_students (
            student_id
          )
        `)
        .in("class_id", classIds)
        .eq("status", "published")
        .order("due_date", { ascending: false });

      if (error) throw error;

      // A parent may read both siblings' work, so keep only what belongs to the selected child.
      setAssignments((assignmentsData || [])
        .filter((assignment) => assignment.assign_to === "all" || assignment.assignment_students.some((s) => s.student_id === selectedChildId))
        .map((assignment) => ({
          ...assignment,
          assignment_submissions: assignment.assignment_submissions.filter((s) => s.student_id === selectedChildId),
        })));
    } catch (err: any) {
      toast({ 
        title: "Error loading assignments", 
        description: err.message || "Failed to fetch assignment data",
        variant: "destructive" 
      });
    } finally {
      setLoading(false);
    }
  };

  const pendingAssignments = assignments.filter((a) => !a.assignment_submissions || a.assignment_submissions.length === 0);
  const submittedAssignments = assignments.filter((a) => a.assignment_submissions && a.assignment_submissions.length > 0);
  const markedAssignments = submittedAssignments.filter((a) => a.assignment_submissions[0].marks_obtained != null);
  const overdueAssignments = pendingAssignments.filter((a) => isPast(new Date(a.due_date)));

  const selectedChild = children.find((c) => c.student_id === selectedChildId);

  if (loading) {
    return (
      <DashboardLayout role="parent" user={user}>
        <Skeleton className="h-10 w-48 mb-6" />
        <Skeleton className="h-96 w-full" />
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout role="parent" user={user}>
      <div className="mb-6">
        <h1 className="text-3xl font-bold">Homework Tracking</h1>
        <p className="text-muted-foreground">
          Track assignments for {selectedChild?.students?.full_name}
        </p>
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
                  <Clock className="h-4 w-4 text-yellow-800" />
                  Pending
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold text-yellow-800">{pendingAssignments.length}</div>
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle className="text-sm font-medium flex items-center gap-2">
                  <CheckCircle className="h-4 w-4 text-green-700" />
                  Submitted
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold text-green-700">{submittedAssignments.length}</div>
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle className="text-sm font-medium flex items-center gap-2">
                  <XCircle className="h-4 w-4 text-red-700" />
                  Overdue
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold text-red-700">{overdueAssignments.length}</div>
              </CardContent>
            </Card>
          </div>

          <Tabs defaultValue="all" className="w-full">
            <TabsList className="grid h-auto w-full grid-cols-2 sm:grid-cols-5">
              <TabsTrigger value="all">All</TabsTrigger>
              <TabsTrigger value="pending">Pending</TabsTrigger>
              <TabsTrigger value="submitted">Submitted</TabsTrigger>
              <TabsTrigger value="marked">Marked</TabsTrigger>
              <TabsTrigger value="overdue">Overdue</TabsTrigger>
            </TabsList>
            
{([["all", assignments], ["pending", pendingAssignments], ["submitted", submittedAssignments], ["marked", markedAssignments], ["overdue", overdueAssignments]] as const).map(([tab, list]) => (
              <TabsContent key={tab} value={tab} className="space-y-4">
                {list.length > 0
                  ? list.map((assignment) => <HomeworkCard key={assignment.id} assignment={assignment} />)
                  : <Card><CardContent className="py-8 text-center text-muted-foreground">{tab === "all" ? "No homework has been set yet." : "Nothing here right now."}</CardContent></Card>}
              </TabsContent>
            ))}
            </Tabs>
    </DashboardLayout>
  );
}
