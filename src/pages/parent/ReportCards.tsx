import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import DashboardLayout from "@/components/dashboard/DashboardLayout";
import { useToast } from "@/hooks/use-toast";
import { ensureUserRole } from "@/lib/auth/ensureUserRole";
import { Download, FileText, Eye } from "lucide-react";
import { format } from "date-fns";

export default function ReportCards() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState<any>(null);
  const [children, setChildren] = useState<any[]>([]);
  const [selectedChildId, setSelectedChildId] = useState<string | null>(null);
  const [reportCards, setReportCards] = useState<any[]>([]);

  useEffect(() => {
    checkAuth();
  }, []);

  useEffect(() => {
    if (selectedChildId) {
      fetchReportCards();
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

  const fetchReportCards = async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from("report_cards")
      .select("*")
      .eq("student_id", selectedChildId)
      .order("academic_year", { ascending: false })
      .order("generated_date", { ascending: false });

    if (error) {
      toast({ title: "Error fetching report cards", variant: "destructive" });
      setLoading(false);
      return;
    }

    setReportCards(data || []);
    setLoading(false);
  };

  const downloadReportCard = async (filePath: string, fileName: string) => {
    const { data, error } = await supabase.storage
      .from("report-cards")
      .download(filePath);

    if (error) {
      toast({ title: "Error downloading report card", variant: "destructive" });
      return;
    }

    const url = URL.createObjectURL(data);
    const a = document.createElement("a");
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const selectedChild = children.find((c) => c.student_id === selectedChildId);

  if (loading) {
    return (
      <DashboardLayout role="parent" user={user}>
        <Skeleton className="h-10 w-48 mb-6" />
        <Skeleton className="h-64 w-full" />
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout role="parent" user={user}>
      <div className="mb-6">
        <h1 className="text-3xl font-bold">Report Cards</h1>
        <p className="text-muted-foreground">
          View and download report cards for {selectedChild?.students?.full_name}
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

          {reportCards.length === 0 ? (
            <Card>
              <CardContent className="flex flex-col items-center justify-center py-16">
                <FileText className="h-16 w-16 text-muted-foreground mb-4" />
                <h2 className="text-xl font-semibold mb-2">No Report Cards Available</h2>
                <p className="text-muted-foreground">Report cards will appear here once they are generated</p>
              </CardContent>
            </Card>
          ) : (
            <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
              {reportCards.map((report) => (
                <Card key={report.id} className="hover:shadow-lg transition-shadow">
                  <CardHeader>
                    <div className="flex items-start justify-between">
                      <div>
                        <CardTitle className="text-lg">{report.term}</CardTitle>
                        <p className="text-sm text-muted-foreground">{report.academic_year}</p>
                      </div>
                      <FileText className="h-8 w-8 text-primary" />
                    </div>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-3">
                      <div className="flex justify-between items-center">
                        <span className="text-sm text-muted-foreground">Overall Grade:</span>
                        <Badge variant="secondary" className="text-lg font-bold">
                          {report.overall_grade || "N/A"}
                        </Badge>
                      </div>
                      <div className="flex justify-between items-center">
                        <span className="text-sm text-muted-foreground">Percentage:</span>
                        <span className="font-semibold">{report.overall_percentage || "N/A"}%</span>
                      </div>
                      {report.class_rank && (
                        <div className="flex justify-between items-center">
                          <span className="text-sm text-muted-foreground">Class Rank:</span>
                          <span className="font-semibold">#{report.class_rank}</span>
                        </div>
                      )}
                      <div className="text-xs text-muted-foreground">
                        Generated: {report.generated_date ? format(new Date(report.generated_date), "PPP") : "N/A"}
                      </div>
                      {report.teacher_remarks && (
                        <div className="pt-2 border-t">
                          <p className="text-xs text-muted-foreground mb-1">Teacher's Remarks:</p>
                          <p className="text-sm">{report.teacher_remarks}</p>
                        </div>
                      )}
                      <div className="flex gap-2 pt-2">
                        {report.file_path && (
                          <>
                            <Button
                              size="sm"
                              variant="outline"
                              className="flex-1"
                              onClick={() => downloadReportCard(report.file_path, `${report.term}-${report.academic_year}.pdf`)}
                            >
                              <Download className="h-4 w-4 mr-2" />
                              Download
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              className="flex-1"
                            >
                              <Eye className="h-4 w-4 mr-2" />
                              View
                            </Button>
                          </>
                        )}
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
    </DashboardLayout>
  );
}
