import { optionTexts } from "@/lib/questionOptions";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { format } from "date-fns";
import { Calendar, Clock, BookOpen } from "lucide-react";

interface TestPreviewDialogProps {
  testId: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const TestPreviewDialog = ({ testId, open, onOpenChange }: TestPreviewDialogProps) => {
  const { data: test, isLoading } = useQuery({
    queryKey: ["test-preview", testId],
    queryFn: async () => {
      if (!testId) return null;
      
      const { data, error } = await supabase
        .from("tests")
        .select(`
          *,
          classes(name),
          test_questions(
            question_order,
            marks,
            questions(*)
          )
        `)
        .eq("id", testId)
        .single();
      
      if (error) throw error;
      return data;
    },
    enabled: !!testId && open,
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Test Preview</DialogTitle>
        </DialogHeader>

        {isLoading ? (
          <div className="space-y-4">
            <Skeleton className="h-8 w-3/4" />
            <Skeleton className="h-20 w-full" />
            <Skeleton className="h-40 w-full" />
          </div>
        ) : test ? (
          <div className="space-y-6">
            <div>
              <h2 className="text-2xl font-bold mb-2">{test.title}</h2>
              {test.description && (
                <p className="text-muted-foreground">{test.description}</p>
              )}
            </div>

            <div className="flex gap-2 flex-wrap">
              <Badge className="bg-primary">{test.status}</Badge>
              {test.board && <Badge variant="secondary">{test.board}</Badge>}
              {test.grade && <Badge variant="secondary">Class {test.grade}</Badge>}
              <Badge variant="outline">
                <BookOpen className="h-3 w-3 mr-1" />
                {test.subject}
              </Badge>
              {test.topic && <Badge variant="outline">{test.topic}</Badge>}
              {test.classes && <Badge variant="outline">{test.classes.name}</Badge>}
              <Badge variant="outline">
                <Clock className="h-3 w-3 mr-1" />
                {test.duration_minutes} min
              </Badge>
              <Badge variant="outline">{test.total_marks} marks</Badge>
              {test.scheduled_at && (
                <Badge variant="outline">
                  <Calendar className="h-3 w-3 mr-1" />
                  {format(new Date(test.scheduled_at), "MMM dd, yyyy HH:mm")}
                </Badge>
              )}
            </div>

            {test.instructions && (
              <Card>
                <CardContent className="pt-6">
                  <h3 className="font-semibold mb-2">Instructions</h3>
                  <p className="text-sm text-muted-foreground whitespace-pre-wrap">
                    {test.instructions}
                  </p>
                </CardContent>
              </Card>
            )}

            <div>
              <h3 className="font-semibold mb-4">
                Questions ({test.test_questions?.length || 0})
              </h3>
              <div className="space-y-4">
                {test.test_questions
                  ?.sort((a, b) => a.question_order - b.question_order)
                  .map((tq, idx) => (
                    <Card key={tq.question_order}>
                      <CardContent className="pt-6">
                        <div className="flex justify-between items-start mb-2">
                          <h4 className="font-medium">Question {idx + 1}</h4>
                          <Badge variant="outline">{tq.marks} marks</Badge>
                        </div>
                        <p className="text-sm mb-3 whitespace-pre-wrap">{tq.questions.question_text}</p>
                        
                        {tq.questions.question_type === "mcq" && 
                         tq.questions.options && (
                          <div className="space-y-2 ml-4">
                            {optionTexts(tq.questions.options).map((option, i) => (
                              <div key={i} className="flex items-start gap-2">
                                <span className="text-sm text-muted-foreground">
                                  {String.fromCharCode(65 + i)}.
                                </span>
                                <span className="text-sm">{option}</span>
                              </div>
                            ))}
                          </div>
                        )}
                        
                        <div className="mt-3 pt-3 border-t flex gap-2">
                          <Badge variant="secondary" className="text-xs">
                            {tq.questions.question_type}
                          </Badge>
                          <Badge variant="secondary" className="text-xs">
                            {tq.questions.difficulty_level}
                          </Badge>
                        </div>
                      </CardContent>
                    </Card>
                  ))}
              </div>
            </div>
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  );
};

export default TestPreviewDialog;
