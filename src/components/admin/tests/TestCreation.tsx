import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Plus, X, Eye } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";

const formSchema = z.object({
  title: z.string().min(3, "Title must be at least 3 characters"),
  description: z.string().optional(),
  board: z.string().min(1, "Board is required"),
  grade: z.string().min(1, "Grade/Class is required"),
  subject: z.string().min(1, "Subject is required"),
  topic: z.string().optional(),
  duration_minutes: z.number().min(1, "Duration must be at least 1 minute"),
  passing_marks: z.number().min(0),
  instructions: z.string().optional(),
  class_id: z.string().min(1, "Class is required"),
  scheduled_at: z.string().optional(),
  is_template: z.boolean().default(false),
  template_name: z.string().optional(),
});

const TestCreation = () => {
  const [selectedQuestions, setSelectedQuestions] = useState<any[]>([]);
  const [showQuestionBrowser, setShowQuestionBrowser] = useState(false);
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const form = useForm<z.input<typeof formSchema>, unknown, z.output<typeof formSchema>>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      title: "",
      description: "",
      board: "",
      grade: "",
      subject: "",
      topic: "",
      duration_minutes: 60,
      passing_marks: 40,
      instructions: "",
      is_template: false,
    },
  });

  const { data: classes } = useQuery({
    queryKey: ["classes"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("classes")
        .select("*")
        .order("name");
      if (error) throw error;
      return data;
    },
  });

  const { data: questions } = useQuery({
    queryKey: ["questions", form.watch("subject")],
    queryFn: async () => {
      const subject = form.watch("subject");
      if (!subject) return [];
      
      const { data, error } = await supabase
        .from("questions")
        .select("*")
        .eq("subject", subject)
        .order("created_at", { ascending: false });
      
      if (error) throw error;
      return data;
    },
    enabled: !!form.watch("subject"),
  });

  const createTestMutation = useMutation({
    mutationFn: async (values: z.infer<typeof formSchema>) => {
      if (selectedQuestions.length === 0) {
        throw new Error("Please add at least one question to the test");
      }

      const totalMarks = selectedQuestions.reduce((sum, q) => sum + q.marks, 0);

      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error("Not authenticated");

      const { data: test, error: testError } = await supabase
        .from("tests")
        .insert({
          ...values,
          total_marks: totalMarks,
          created_by: user.id,
          // An empty date field is an empty string, which the database refuses.
          scheduled_at: values.scheduled_at ? new Date(values.scheduled_at).toISOString() : null,
          starts_at: values.scheduled_at ? new Date(values.scheduled_at).toISOString() : null,
          status: values.scheduled_at ? "scheduled" : "draft",
        } as any)
        .select()
        .single();

      if (testError) throw testError;

      const testQuestions = selectedQuestions.map((q, index) => ({
        test_id: test.id,
        question_id: q.id,
        question_order: index + 1,
        marks: q.marks,
      }));

      const { error: questionsError } = await supabase
        .from("test_questions")
        .insert(testQuestions);

      if (questionsError) throw questionsError;

      return test;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["tests"] });
      toast({
        title: "Success",
        description: "Test created. Open it for students from the Tests tab when it is ready.",
      });
      form.reset();
      setSelectedQuestions([]);
    },
    onError: (error) => {
      toast({
        title: "Error",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const addQuestion = (question: any) => {
    if (!selectedQuestions.find((q) => q.id === question.id)) {
      setSelectedQuestions([...selectedQuestions, question]);
    }
  };

  const removeQuestion = (questionId: string) => {
    setSelectedQuestions(selectedQuestions.filter((q) => q.id !== questionId));
  };

  const totalMarks = selectedQuestions.reduce((sum, q) => sum + q.marks, 0);

  return (
    <div className="space-y-6">
      <Form {...form}>
        <form onSubmit={form.handleSubmit((data) => createTestMutation.mutate(data))} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <FormField
              control={form.control}
              name="title"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Test Title</FormLabel>
                  <FormControl>
                    <Input {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="class_id"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Class</FormLabel>
                  <Select onValueChange={field.onChange} defaultValue={field.value}>
                    <FormControl>
                      <SelectTrigger>
                        <SelectValue placeholder="Select class" />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {classes?.map((cls) => (
                        <SelectItem key={cls.id} value={cls.id}>
                          {cls.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>

          <FormField
            control={form.control}
            name="description"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Description</FormLabel>
                <FormControl>
                  <Textarea {...field} rows={2} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <div className="grid grid-cols-2 gap-4">
            <FormField
              control={form.control}
              name="board"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Board</FormLabel>
                  <Select onValueChange={field.onChange} defaultValue={field.value}>
                    <FormControl>
                      <SelectTrigger>
                        <SelectValue placeholder="Select board" />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      <SelectItem value="CBSE">CBSE</SelectItem>
                      <SelectItem value="ICSE">ICSE</SelectItem>
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="grade"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Class/Grade</FormLabel>
                  <Select onValueChange={field.onChange} defaultValue={field.value}>
                    <FormControl>
                      <SelectTrigger>
                        <SelectValue placeholder="Select class" />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      <SelectItem value="1">Class 1</SelectItem>
                      <SelectItem value="2">Class 2</SelectItem>
                      <SelectItem value="3">Class 3</SelectItem>
                      <SelectItem value="4">Class 4</SelectItem>
                      <SelectItem value="5">Class 5</SelectItem>
                      <SelectItem value="6">Class 6</SelectItem>
                      <SelectItem value="7">Class 7</SelectItem>
                      <SelectItem value="8">Class 8</SelectItem>
                      <SelectItem value="9">Class 9</SelectItem>
                      <SelectItem value="10">Class 10</SelectItem>
                      <SelectItem value="11">Class 11</SelectItem>
                      <SelectItem value="12">Class 12</SelectItem>
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <FormField
              control={form.control}
              name="subject"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Subject</FormLabel>
                  <Select onValueChange={field.onChange} defaultValue={field.value}>
                    <FormControl>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      <SelectItem value="Mathematics">Mathematics</SelectItem>
                      <SelectItem value="Science">Science</SelectItem>
                      <SelectItem value="English">English</SelectItem>
                      <SelectItem value="Social Studies">Social Studies</SelectItem>
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="topic"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Topic (Optional)</FormLabel>
                  <FormControl>
                    <Input {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <FormField
              control={form.control}
              name="duration_minutes"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Duration (minutes)</FormLabel>
                  <FormControl>
                    <Input
                      type="number"
                      {...field}
                      onChange={(e) => field.onChange(parseInt(e.target.value))}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="passing_marks"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Passing Marks</FormLabel>
                  <FormControl>
                    <Input
                      type="number"
                      {...field}
                      onChange={(e) => field.onChange(parseInt(e.target.value))}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>

          <FormField
            control={form.control}
            name="instructions"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Instructions</FormLabel>
                <FormControl>
                  <Textarea {...field} rows={3} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="scheduled_at"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Schedule Test (Optional)</FormLabel>
                <FormControl>
                  <Input type="datetime-local" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <div className="flex items-center gap-4">
            <FormField
              control={form.control}
              name="is_template"
              render={({ field }) => (
                <FormItem className="flex items-center gap-2">
                  <FormControl>
                    <Checkbox
                      checked={field.value}
                      onCheckedChange={field.onChange}
                    />
                  </FormControl>
                  <FormLabel className="!mt-0">Save as template</FormLabel>
                </FormItem>
              )}
            />

            {form.watch("is_template") && (
              <FormField
                control={form.control}
                name="template_name"
                render={({ field }) => (
                  <FormItem className="flex-1">
                    <FormControl>
                      <Input {...field} placeholder="Template name" />
                    </FormControl>
                  </FormItem>
                )}
              />
            )}
          </div>

          <Card>
            <CardHeader>
              <div className="flex justify-between items-center">
                <CardTitle>Questions ({selectedQuestions.length})</CardTitle>
                <div className="flex gap-2">
                  <Badge>Total Marks: {totalMarks}</Badge>
                  <Dialog open={showQuestionBrowser} onOpenChange={setShowQuestionBrowser}>
                    <DialogTrigger asChild>
                      <Button type="button" size="sm">
                        <Plus className="h-4 w-4 mr-2" />
                        Add Questions
                      </Button>
                    </DialogTrigger>
                    <DialogContent className="max-w-4xl max-h-[80vh] overflow-y-auto">
                      <DialogHeader>
                        <DialogTitle>Select Questions</DialogTitle>
                      </DialogHeader>
                      <div className="space-y-2">
                        {questions?.map((q) => (
                          <Card key={q.id}>
                            <CardContent className="p-4">
                              <div className="flex justify-between items-start">
                                <div className="flex-1">
                                  <p className="text-sm font-medium">{q.question_text}</p>
                                  <div className="flex gap-2 mt-2">
                                    <Badge variant="outline" className="text-xs">{q.question_type}</Badge>
                                    <Badge variant="outline" className="text-xs">{q.marks} marks</Badge>
                                  </div>
                                </div>
                                <Button
                                  type="button"
                                  size="sm"
                                  onClick={() => {
                                    addQuestion(q);
                                    setShowQuestionBrowser(false);
                                  }}
                                  disabled={selectedQuestions.some((sq) => sq.id === q.id)}
                                >
                                  Add
                                </Button>
                              </div>
                            </CardContent>
                          </Card>
                        ))}
                      </div>
                    </DialogContent>
                  </Dialog>
                </div>
              </div>
            </CardHeader>
            <CardContent>
              {selectedQuestions.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-4">
                  No questions added yet. Click "Add Questions" to browse the question bank.
                </p>
              ) : (
                <div className="space-y-2">
                  {selectedQuestions.map((q, index) => (
                    <div key={q.id} className="flex justify-between items-center p-3 border rounded">
                      <div className="flex-1">
                        <span className="font-medium mr-2">Q{index + 1}.</span>
                        {q.question_text}
                      </div>
                      <div className="flex items-center gap-2">
                        <Badge variant="outline">{q.marks} marks</Badge>
                        <Button aria-label="Remove question"
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => removeQuestion(q.id)}
                        >
                          <X className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          <Button type="submit" className="w-full" disabled={createTestMutation.isPending}>
            {createTestMutation.isPending ? "Creating..." : "Create Test"}
          </Button>
        </form>
      </Form>
    </div>
  );
};

export default TestCreation;