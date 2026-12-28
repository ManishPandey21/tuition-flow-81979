import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Eye, Edit, Trash2, Calendar, Clock, BookOpen, BarChart3, FileEdit, Download, FileCheck } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { format } from "date-fns";
import { useNavigate } from "react-router-dom";
import { useToast } from "@/hooks/use-toast";
import { useState } from "react";
import type { Tables } from "@/integrations/supabase/types";
import TestPreviewDialog from "./TestPreviewDialog";
import EditTestDialog from "./EditTestDialog";
import DeleteTestDialog from "./DeleteTestDialog";

const TestList = () => {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [downloadingTestId, setDownloadingTestId] = useState<string | null>(null);
  const [downloadingAnswerSheetId, setDownloadingAnswerSheetId] = useState<string | null>(null);
  const [previewTestId, setPreviewTestId] = useState<string | null>(null);
  const [showPreview, setShowPreview] = useState(false);
  const [editing, setEditing] = useState<Tables<"tests"> | null>(null);
  const [deleting, setDeleting] = useState<Tables<"tests"> | null>(null);
  const { data: tests, isLoading } = useQuery({
    queryKey: ["tests"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("tests")
        .select(`
          *,
          classes(name),
          test_questions(count)
        `)
        .order("created_at", { ascending: false });
      
      if (error) throw error;
      return data;
    },
  });

  const handleDownloadPDF = async (testId: string, testTitle: string) => {
    setDownloadingTestId(testId);
    try {
      const { generateTestPDF } = await import("@/lib/testPdfGenerator");
      await generateTestPDF(testId);
      toast({
        title: "Success",
        description: "Test PDF downloaded successfully",
      });
    } catch (error: any) {
      toast({
        title: "Error",
        description: error.message || "Failed to download PDF",
        variant: "destructive",
      });
    } finally {
      setDownloadingTestId(null);
    }
  };

  const handleDownloadAnswerSheet = async (testId: string, testTitle: string) => {
    setDownloadingAnswerSheetId(testId);
    try {
      const { generateAnswerSheetPDF } = await import("@/lib/answerSheetGenerator");
      await generateAnswerSheetPDF(testId);
      toast({
        title: "Success",
        description: "Answer sheet downloaded successfully",
      });
    } catch (error: any) {
      toast({
        title: "Error",
        description: error.message || "Failed to download answer sheet",
        variant: "destructive",
      });
    } finally {
      setDownloadingAnswerSheetId(null);
    }
  };

  if (isLoading) {
    return (
      <div className="space-y-4">
        {[1, 2, 3].map((i) => (
          <Card key={i}>
            <CardHeader>
              <Skeleton className="h-4 w-3/4" />
            </CardHeader>
            <CardContent>
              <Skeleton className="h-3 w-full" />
              <Skeleton className="h-3 w-2/3 mt-2" />
            </CardContent>
          </Card>
        ))}
      </div>
    );
  }

  if (!tests || tests.length === 0) {
    return (
      <Card>
        <CardContent className="py-8 text-center text-muted-foreground">
          No tests created yet. Create your first test to get started.
        </CardContent>
      </Card>
    );
  }

  const getStatusColor = (status: string) => {
    switch (status) {
      case "draft":
        return "bg-gray-500";
      case "scheduled":
        return "bg-blue-700";
      case "active":
        return "bg-green-700";
      case "completed":
        return "bg-primary";
      case "archived":
        return "bg-orange-700";
      default:
        return "bg-gray-500";
    }
  };

  return (
    <>
      <TestPreviewDialog 
        testId={previewTestId}
        open={showPreview}
        onOpenChange={setShowPreview}
      />
      <EditTestDialog test={editing} onClose={() => setEditing(null)} />
      <DeleteTestDialog test={deleting} onClose={() => setDeleting(null)} />
      
      <div className="space-y-4">
        {tests.map((test) => (
        <Card key={test.id}>
          <CardHeader>
            <div className="flex flex-wrap justify-between items-start gap-3">
              <div className="flex-1 min-w-[12rem]">
                <h3 className="font-semibold text-lg mb-2">{test.title}</h3>
                {test.description && (
                  <p className="text-sm text-muted-foreground mb-3">
                    {test.description}
                  </p>
                )}
                <div className="flex gap-2 flex-wrap">
                  <Badge className={getStatusColor(test.status)}>
                    {{ active: "open", scheduled: "announced" }[test.status as string] ?? test.status}
                  </Badge>
                  {test.board && (
                    <Badge variant="secondary">{test.board}</Badge>
                  )}
                  {test.grade && (
                    <Badge variant="secondary">Class {test.grade}</Badge>
                  )}
                  <Badge variant="outline">
                    <BookOpen className="h-3 w-3 mr-1" />
                    {test.subject}
                  </Badge>
                  {test.topic && (
                    <Badge variant="outline">{test.topic}</Badge>
                  )}
                  {test.classes && (
                    <Badge variant="outline">{test.classes.name}</Badge>
                  )}
                  <Badge variant="outline">
                    <Clock className="h-3 w-3 mr-1" />
                    {test.duration_minutes} min
                  </Badge>
                  <Badge variant="outline">
                    {test.total_marks} marks
                  </Badge>
                  {test.scheduled_at && (
                    <Badge variant="outline">
                      <Calendar className="h-3 w-3 mr-1" />
                      {format(new Date(test.scheduled_at), "MMM dd, yyyy HH:mm")}
                    </Badge>
                  )}
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button aria-label="Download Test PDF"
                  variant="ghost" 
                  size="sm"
                  onClick={() => handleDownloadPDF(test.id, test.title)}
                  disabled={downloadingTestId === test.id}
                  title="Download Test PDF"
                >
                  <Download className={`h-4 w-4 ${downloadingTestId === test.id ? "animate-pulse" : ""}`} />
                </Button>
                <Button aria-label="Download Answer Sheet"
                  variant="ghost" 
                  size="sm"
                  onClick={() => handleDownloadAnswerSheet(test.id, test.title)}
                  disabled={downloadingAnswerSheetId === test.id}
                  title="Download Answer Sheet"
                >
                  <FileCheck className={`h-4 w-4 ${downloadingAnswerSheetId === test.id ? "animate-pulse" : ""}`} />
                </Button>
                <Button aria-label="View Results"
                  variant="ghost" 
                  size="sm"
                  onClick={() => navigate(`/teacher/test-results/${test.id}`)}
                  title="View Results"
                >
                  <BarChart3 className="h-4 w-4" />
                </Button>
                <Button aria-label="Enter Offline Scores"
                  variant="ghost" 
                  size="sm"
                  onClick={() => navigate(`/teacher/offline-scores/${test.id}`)}
                  title="Enter Offline Scores"
                >
                  <FileEdit className="h-4 w-4" />
                </Button>
                <Button aria-label="Preview"
                  variant="ghost" 
                  size="sm"
                  onClick={() => {
                    setPreviewTestId(test.id);
                    setShowPreview(true);
                  }}
                  title="Preview"
                >
                  <Eye className="h-4 w-4" />
                </Button>
                <Button aria-label="Edit"
                  variant="ghost" 
                  size="sm"
                  onClick={() => setEditing(test)}
                  title="Edit"
                >
                  <Edit className="h-4 w-4" />
                </Button>
                <Button aria-label="Delete" variant="ghost" size="sm" title="Delete" onClick={() => setDeleting(test)}>
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            </div>
          </CardHeader>
        </Card>
        ))}
      </div>
    </>
  );
};

export default TestList;