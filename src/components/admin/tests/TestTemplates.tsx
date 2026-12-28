import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Copy, Trash2, Clock, BookOpen } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";

const TestTemplates = () => {
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: templates, isLoading } = useQuery({
    queryKey: ["test-templates"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("tests")
        .select(`
          *,
          test_questions(
            question_id,
            question_order,
            marks,
            questions(*)
          )
        `)
        .eq("is_template", true)
        .order("created_at", { ascending: false });
      
      if (error) throw error;
      return data;
    },
  });

  const createFromTemplate = useMutation({
    mutationFn: async (templateId: string) => {
      const template = templates?.find((t) => t.id === templateId);
      if (!template) throw new Error("Template not found");

      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error("Not authenticated");

      const { data: newTest, error: testError } = await supabase
        .from("tests")
        .insert({
          title: `${template.title} (Copy)`,
          description: template.description,
          subject: template.subject,
          topic: template.topic,
          duration_minutes: template.duration_minutes,
          total_marks: template.total_marks,
          passing_marks: template.passing_marks,
          instructions: template.instructions,
          is_template: false,
          status: "draft",
          class_id: template.class_id,
          board: template.board,
          grade: template.grade,
          created_by: user.id,
        })
        .select()
        .single();

      if (testError) throw testError;

      if (template.test_questions && template.test_questions.length > 0) {
        const questions = template.test_questions.map((tq: any) => ({
          test_id: newTest.id,
          question_id: tq.question_id,
          question_order: tq.question_order,
          marks: tq.marks,
        }));

        const { error: questionsError } = await supabase
          .from("test_questions")
          .insert(questions);

        if (questionsError) throw questionsError;
      }

      return newTest;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["tests"] });
      toast({
        title: "Success",
        description: "Test created from template successfully",
      });
    },
    onError: (error) => {
      toast({
        title: "Error",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const deleteTemplate = useMutation({
    mutationFn: async (templateId: string) => {
      const { error } = await supabase
        .from("tests")
        .delete()
        .eq("id", templateId);
      
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["test-templates"] });
      toast({
        title: "Success",
        description: "Template deleted successfully",
      });
    },
    onError: (error) => {
      toast({
        title: "Error",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  if (isLoading) {
    return (
      <div className="space-y-4">
        {[1, 2].map((i) => (
          <Card key={i}>
            <CardHeader>
              <Skeleton className="h-4 w-3/4" />
            </CardHeader>
            <CardContent>
              <Skeleton className="h-3 w-full" />
            </CardContent>
          </Card>
        ))}
      </div>
    );
  }

  if (!templates || templates.length === 0) {
    return (
      <Card>
        <CardContent className="py-8 text-center text-muted-foreground">
          No templates created yet. Save a test as a template to reuse it.
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      {templates.map((template) => (
        <Card key={template.id}>
          <CardHeader>
            <div className="flex justify-between items-start">
              <div className="flex-1">
                <h3 className="font-semibold text-lg mb-2">
                  {template.template_name || template.title}
                </h3>
                {template.description && (
                  <p className="text-sm text-muted-foreground mb-3">
                    {template.description}
                  </p>
                )}
                <div className="flex gap-2 flex-wrap">
                  <Badge variant="outline">
                    <BookOpen className="h-3 w-3 mr-1" />
                    {template.subject}
                  </Badge>
                  {template.topic && (
                    <Badge variant="outline">{template.topic}</Badge>
                  )}
                  <Badge variant="outline">
                    <Clock className="h-3 w-3 mr-1" />
                    {template.duration_minutes} min
                  </Badge>
                  <Badge variant="outline">
                    {template.total_marks} marks
                  </Badge>
                  <Badge variant="outline">
                    {template.test_questions?.length || 0} questions
                  </Badge>
                </div>
              </div>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => createFromTemplate.mutate(template.id)}
                  disabled={createFromTemplate.isPending}
                >
                  <Copy className="h-4 w-4 mr-2" />
                  Use Template
                </Button>
                <Button aria-label="Delete template"
                  variant="ghost"
                  size="sm"
                  onClick={() => deleteTemplate.mutate(template.id)}
                  disabled={deleteTemplate.isPending}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            </div>
          </CardHeader>
        </Card>
      ))}
    </div>
  );
};

export default TestTemplates;