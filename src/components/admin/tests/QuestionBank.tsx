import { useEffect, useRef, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useSearchParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Plus, Search, Filter, Download, Upload } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import QuestionForm from "./QuestionForm";
import QuestionList from "./QuestionList";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { allRows } from "@/lib/allRows";

const QuestionBank = () => {
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedSubject, setSelectedSubject] = useState<string>("all");
  const [selectedTopic, setSelectedTopic] = useState<string>("all");
  const [selectedType, setSelectedType] = useState<string>("all");
  const [selectedBoard, setSelectedBoard] = useState<string>("all");
  const [selectedGrade, setSelectedGrade] = useState<string>("all");
  const [editingQuestion, setEditingQuestion] = useState<any>(null);
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const currentPage = Math.max(1, Number.parseInt(searchParams.get("page") || "1", 10) || 1);
  const pageSize = 100;
  const filterSignature = [selectedSubject, selectedTopic, selectedType, selectedBoard, selectedGrade, searchTerm].join("|");
  const previousFilterSignature = useRef(filterSignature);
  const filtersChanged = previousFilterSignature.current !== filterSignature;

  useEffect(() => {
    previousFilterSignature.current = filterSignature;
  }, [filterSignature]);

  const buildQuestionQuery = () => {
    let query = supabase
      .from("questions")
      .select("*", { count: "exact" })
      .order("created_at", { ascending: false })
      .order("id", { ascending: false });

    if (selectedSubject !== "all") query = query.eq("subject", selectedSubject);
    if (selectedTopic !== "all") query = query.eq("topic", selectedTopic);
    if (selectedType !== "all") query = query.eq("question_type", selectedType as any);
    if (selectedBoard !== "all") query = query.eq("board", selectedBoard);
    if (selectedGrade !== "all") query = query.eq("grade", selectedGrade);
    if (searchTerm) query = query.ilike("question_text", `%${searchTerm}%`);
    return query;
  };



  const { data: topics } = useQuery({
    queryKey: ["question-topics"],
    queryFn: async () => {
      const data = await allRows((from, to) =>
        supabase.from("questions").select("topic").not("topic", "is", null).order("topic").order("id").range(from, to));
      return [...new Set(data.map(q => q.topic))];
    },
  });

  const { data: questionPage, isLoading } = useQuery({
    queryKey: ["questions", selectedSubject, selectedTopic, selectedType, selectedBoard, selectedGrade, searchTerm, currentPage],
    enabled: currentPage === 1 || !filtersChanged,
    queryFn: async () => {
      const { data, error, count } = await buildQuestionQuery()
        .range((currentPage - 1) * pageSize, currentPage * pageSize - 1);
      if (error) throw error;
      return { rows: data ?? [], count: count ?? 0 };
    },
  });

  const questions = questionPage?.rows ?? [];
  const totalQuestions = questionPage?.count ?? 0;
  const totalPages = Math.max(1, Math.ceil(totalQuestions / pageSize));

  const goToPage = (page: number) => {
    const next = new URLSearchParams(searchParams);
    if (page <= 1) next.delete("page");
    else next.set("page", String(page));
    setSearchParams(next, { replace: true });
  };

  const deleteMutation = useMutation({
    mutationFn: async (questionId: string) => {
      const { data, error } = await supabase
        .from("questions")
        .delete()
        .eq("id", questionId)
        .select("id");
      if (error) throw error;
      if (!data.length) throw new Error("Only the teacher who wrote this question, or an administrator, can delete it");
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["questions"] });
      toast({
        title: "Success",
        description: "Question deleted successfully",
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

  const handleExport = async () => {
    const allQuestions: any[] = [];
    const exportPageSize = 1000;

    for (let from = 0; ; from += exportPageSize) {
      const { data, error } = await buildQuestionQuery().range(from, from + exportPageSize - 1);
      if (error) {
        toast({ title: "Export failed", description: error.message, variant: "destructive" });
        return;
      }
      allQuestions.push(...(data ?? []));
      if (!data || data.length < exportPageSize) break;
    }

    if (allQuestions.length === 0) {
      toast({
        title: "No Data",
        description: "No questions to export",
        variant: "destructive",
      });
      return;
    }

    const dataStr = JSON.stringify(allQuestions, null, 2);
    const dataBlob = new Blob([dataStr], { type: "application/json" });
    const url = URL.createObjectURL(dataBlob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `questions_${new Date().toISOString().split("T")[0]}.json`;
    link.click();
    URL.revokeObjectURL(url);

    toast({
      title: "Success",
      description: `Exported ${allQuestions.length} questions`,
    });
  };

  const handleImport = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async (e) => {
      try {
        const content = e.target?.result as string;
        const importedQuestions = JSON.parse(content);
        const { data: { user } } = await supabase.auth.getUser();
        
        const { error } = await supabase
          .from("questions")
          .insert(importedQuestions.map((q: any) => ({
            question_text: q.question_text,
            question_type: q.question_type,
            subject: q.subject,
            topic: q.topic,
            marks: q.marks,
            options: q.options,
            correct_answer: q.correct_answer,
            explanation: q.explanation,
            difficulty_level: q.difficulty_level,
            board: q.board,
            grade: q.grade,
            image_url: q.image_url,
            created_by: user?.id,
          })));

        if (error) throw error;

        queryClient.invalidateQueries({ queryKey: ["questions"] });
        toast({
          title: "Success",
          description: `Imported ${importedQuestions.length} questions`,
        });
      } catch (error) {
        toast({
          title: "Error",
          description: "Failed to import questions. Check file format.",
          variant: "destructive",
        });
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row gap-4">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-muted-foreground h-4 w-4" />
          <Input
            placeholder="Search questions..."
            value={searchTerm}
            onChange={(e) => { setSearchTerm(e.target.value); goToPage(1); }}
            className="pl-10"
          />
        </div>
        
        <div className="flex gap-2 flex-wrap">
          <Select value={selectedBoard} onValueChange={(value) => { setSelectedBoard(value); goToPage(1); }}>
            <SelectTrigger className="w-[130px]" aria-label="Board">
              <SelectValue placeholder="Board" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Boards</SelectItem>
              <SelectItem value="CBSE">CBSE</SelectItem>
              <SelectItem value="ICSE">ICSE</SelectItem>
            </SelectContent>
          </Select>

          <Select value={selectedGrade} onValueChange={(value) => { setSelectedGrade(value); goToPage(1); }}>
            <SelectTrigger className="w-[130px]" aria-label="Grade">
              <SelectValue placeholder="Grade" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Grades</SelectItem>
              {Array.from({ length: 12 }, (_, i) => i + 1).map((grade) => (
                <SelectItem key={grade} value={grade.toString()}>
                  Grade {grade}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select value={selectedSubject} onValueChange={(value) => { setSelectedSubject(value); goToPage(1); }}>
            <SelectTrigger className="w-[140px]" aria-label="Subject">
              <SelectValue placeholder="Subject" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Subjects</SelectItem>
              <SelectItem value="Mathematics">Mathematics</SelectItem>
              <SelectItem value="Applied Mathematics">Applied Mathematics</SelectItem>
              <SelectItem value="Science">Science</SelectItem>
              <SelectItem value="English">English</SelectItem>
              <SelectItem value="Social Studies">Social Studies</SelectItem>
            </SelectContent>
          </Select>

          <Select value={selectedTopic} onValueChange={(value) => { setSelectedTopic(value); goToPage(1); }}>
            <SelectTrigger className="w-[140px]" aria-label="Topic">
              <SelectValue placeholder="Topic" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Topics</SelectItem>
              {topics?.map((topic) => (
                <SelectItem key={topic} value={topic}>
                  {topic}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select value={selectedType} onValueChange={(value) => { setSelectedType(value); goToPage(1); }}>
            <SelectTrigger className="w-[130px]" aria-label="Type">
              <SelectValue placeholder="Type" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Types</SelectItem>
              <SelectItem value="mcq">MCQ</SelectItem>
              <SelectItem value="descriptive">Descriptive</SelectItem>
              <SelectItem value="true_false">True/False</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="flex justify-between items-center">
        <div className="flex gap-2">
          <Button onClick={handleExport} variant="outline" size="sm">
            <Download className="h-4 w-4 mr-2" />
            Export
          </Button>
          <Button variant="outline" size="sm" asChild>
            <label htmlFor="import-questions" className="cursor-pointer">
              <Upload className="h-4 w-4 mr-2" />
              Import
              <input
                id="import-questions"
                type="file"
                accept=".json"
                className="hidden"
                onChange={handleImport}
              />
            </label>
          </Button>
        </div>

        <Dialog open={isDialogOpen} onOpenChange={(open) => {
          setIsDialogOpen(open);
          if (!open) setEditingQuestion(null);
        }}>
          <DialogTrigger asChild>
            <Button>
              <Plus className="h-4 w-4 mr-2" />
              Add Question
            </Button>
          </DialogTrigger>
          <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>{editingQuestion ? "Edit Question" : "Add New Question"}</DialogTitle>
              <DialogDescription>
                {editingQuestion ? "Update the question details" : "Create a new question for your question bank"}
              </DialogDescription>
            </DialogHeader>
            <QuestionForm 
              question={editingQuestion}
              onSuccess={() => {
                setIsDialogOpen(false);
                setEditingQuestion(null);
              }} 
            />
          </DialogContent>
        </Dialog>
      </div>

      <QuestionList
        questions={questions}
        isLoading={isLoading}
        onDelete={(id) => {
          if (confirm("Delete this question from the question bank? This can't be undone.")) deleteMutation.mutate(id);
        }}
        onEdit={(question) => {
          setEditingQuestion(question);
          setIsDialogOpen(true);
        }}
      />

      {totalQuestions > 0 && (
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
          <p className="text-sm text-muted-foreground">
            Showing {(currentPage - 1) * pageSize + 1}–{Math.min(currentPage * pageSize, totalQuestions)} of {totalQuestions} questions
          </p>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" disabled={currentPage <= 1} onClick={() => goToPage(currentPage - 1)}>
              Previous
            </Button>
            <span className="text-sm text-muted-foreground">Page {currentPage} of {totalPages}</span>
            <Button variant="outline" size="sm" disabled={currentPage >= totalPages} onClick={() => goToPage(currentPage + 1)}>
              Next
            </Button>
          </div>
        </div>
      )}
    </div>
  );
};

export default QuestionBank;