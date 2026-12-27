import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { Loader2, Sparkles } from "lucide-react";

interface GeneratedQuestion {
  question_text: string;
  question_type: "mcq" | "short_answer" | "long_answer";
  marks: number;
  difficulty_level: "easy" | "medium" | "hard";
  options?: Array<{ text: string; is_correct: boolean }>;
  correct_answer?: string;
  explanation: string;
}

const AITestGeneration = () => {
  const { toast } = useToast();
  const [loading, setLoading] = useState(false);
  const [generatedQuestions, setGeneratedQuestions] = useState<GeneratedQuestion[]>([]);
  const [topics, setTopics] = useState<string[]>([]);

  const [formData, setFormData] = useState({
    subject: "",
    topic: "all",
    grade: "",
    board: "",
    difficulty: "medium",
    numQuestions: "5",
    totalMarks: "",
    questionTypes: ["mcq"] as string[],
  });

  // Fetch topics based on grade and subject
  useEffect(() => {
    const fetchTopics = async () => {
      try {
        let query = supabase
          .from("questions")
          .select("topic")
          .not("topic", "is", null);

        if (formData.grade) {
          query = query.eq("grade", formData.grade);
        }
        if (formData.subject) {
          query = query.eq("subject", formData.subject);
        }

        const { data, error } = await query;

        if (error) throw error;

        // Extract unique topics
        const uniqueTopics = [...new Set(data?.map((q) => q.topic).filter(Boolean) as string[])];
        setTopics(uniqueTopics.sort());
      } catch (error) {
        console.error("Error fetching topics:", error);
      }
    };

    if (formData.subject) {
      fetchTopics();
    }
  }, [formData.grade, formData.subject]);

  const handleQuestionTypeToggle = (type: string) => {
    if (type === "all") {
      const allTypes = ["mcq", "short_answer", "long_answer"];
      setFormData(prev => ({
        ...prev,
        questionTypes: prev.questionTypes.length === 3 ? [] : allTypes
      }));
    } else {
      setFormData(prev => ({
        ...prev,
        questionTypes: prev.questionTypes.includes(type)
          ? prev.questionTypes.filter(t => t !== type)
          : [...prev.questionTypes, type]
      }));
    }
  };

  const handleGenerate = async () => {
    if (!formData.subject || formData.questionTypes.length === 0) {
      toast({
        title: "Missing Information",
        description: "Please fill in subject and select at least one question type",
        variant: "destructive",
      });
      return;
    }

    setLoading(true);
    try {
      const { data, error } = await supabase.functions.invoke("generate-test-questions", {
        body: {
          subject: formData.subject,
          topic: formData.topic === "all" ? "all topics" : formData.topic,
          grade: formData.grade,
          board: formData.board,
          difficulty: formData.difficulty,
          numQuestions: parseInt(formData.numQuestions),
          totalMarks: formData.totalMarks ? parseInt(formData.totalMarks) : undefined,
          questionTypes: formData.questionTypes,
        },
      });

      if (error) throw error;

      setGeneratedQuestions(data.questions);
      toast({
        title: "Questions Generated!",
        description: `Successfully generated ${data.questions.length} questions`,
      });
    } catch (error: any) {
      console.error("Error generating questions:", error);
      toast({
        title: "Generation Failed",
        description: error.message || "Failed to generate questions",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  const handleSaveToQuestionBank = async () => {
    if (generatedQuestions.length === 0) return;

    setLoading(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error("Not authenticated");

      // Map question types to database schema
      const mapQuestionType = (type: string) => {
        if (type === "short_answer" || type === "long_answer") return "descriptive";
        return type as "mcq" | "descriptive" | "true_false";
      };

      const questionsToInsert = generatedQuestions.map(q => ({
        question_text: q.question_text,
        question_type: mapQuestionType(q.question_type),
        subject: formData.subject,
        topic: formData.topic === "all" ? null : formData.topic,
        grade: formData.grade || null,
        board: formData.board || null,
        difficulty_level: q.difficulty_level,
        marks: q.marks,
        correct_answer: q.correct_answer || null,
        explanation: q.explanation,
        options: q.options || null,
        created_by: user.id,
      }));

      const { error } = await supabase.from("questions").insert(questionsToInsert);

      if (error) throw error;

      toast({
        title: "Saved Successfully",
        description: `${generatedQuestions.length} questions added to question bank`,
      });
      setGeneratedQuestions([]);
    } catch (error: any) {
      console.error("Error saving questions:", error);
      toast({
        title: "Save Failed",
        description: error.message || "Failed to save questions",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Sparkles className="h-5 w-5 text-primary" />
          AI Test Generator
        </CardTitle>
        <CardDescription>
          Generate test questions automatically using AI based on your requirements
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="subject">Subject *</Label>
              <Select 
                value={formData.subject} 
                onValueChange={(value) => setFormData({ ...formData, subject: value })}
              >
                <SelectTrigger aria-label="Subject">
                  <SelectValue placeholder="Select subject" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Mathematics">Mathematics</SelectItem>
                  <SelectItem value="Science">Science</SelectItem>
                  <SelectItem value="English">English</SelectItem>
                  <SelectItem value="Social Studies">Social Studies</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="grade">Grade/Class</Label>
              <Select 
                value={formData.grade} 
                onValueChange={(value) => setFormData({ ...formData, grade: value })}
              >
                <SelectTrigger aria-label="Grade/Class">
                  <SelectValue placeholder="Select grade" />
                </SelectTrigger>
                <SelectContent>
                  {Array.from({ length: 12 }, (_, i) => i + 1).map((grade) => (
                    <SelectItem key={grade} value={grade.toString()}>
                      Grade {grade}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="topic">Topic</Label>
              <Select 
                value={formData.topic} 
                onValueChange={(value) => setFormData({ ...formData, topic: value })}
              >
                <SelectTrigger aria-label="Topic">
                  <SelectValue placeholder="Select topic" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Topics</SelectItem>
                  {topics.map((topic) => (
                    <SelectItem key={topic} value={topic}>
                      {topic}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="board">Board</Label>
              <Select value={formData.board || "not_specified"} onValueChange={(value) => setFormData({ ...formData, board: value === "not_specified" ? "" : value })}>
                <SelectTrigger aria-label="Board">
                  <SelectValue placeholder="Select board" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="not_specified">Not Specified</SelectItem>
                  <SelectItem value="CBSE">CBSE</SelectItem>
                  <SelectItem value="ICSE">ICSE</SelectItem>
                  <SelectItem value="State Board">State Board</SelectItem>
                  <SelectItem value="IB">IB</SelectItem>
                  <SelectItem value="IGCSE">IGCSE</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="difficulty">Difficulty Level</Label>
              <Select value={formData.difficulty} onValueChange={(value) => setFormData({ ...formData, difficulty: value })}>
                <SelectTrigger aria-label="Difficulty Level">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="easy">Easy</SelectItem>
                  <SelectItem value="medium">Medium</SelectItem>
                  <SelectItem value="hard">Hard</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="numQuestions">Number of Questions</Label>
              <Input
                id="numQuestions"
                type="number"
                min="1"
                max="20"
                value={formData.numQuestions}
                onChange={(e) => setFormData({ ...formData, numQuestions: e.target.value })}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="totalMarks">Total Marks</Label>
              <Input
                id="totalMarks"
                type="number"
                min="1"
                placeholder="e.g., 100"
                value={formData.totalMarks}
                onChange={(e) => setFormData({ ...formData, totalMarks: e.target.value })}
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label>Question Types *</Label>
            <div className="flex flex-wrap gap-4">
              <div className="flex items-center space-x-2">
                <Checkbox
                  id="all-types"
                  checked={formData.questionTypes.length === 3}
                  onCheckedChange={() => handleQuestionTypeToggle("all")}
                />
                <label htmlFor="all-types" className="text-sm cursor-pointer font-semibold">
                  All Types
                </label>
              </div>
              <div className="flex items-center space-x-2">
                <Checkbox
                  id="mcq"
                  checked={formData.questionTypes.includes("mcq")}
                  onCheckedChange={() => handleQuestionTypeToggle("mcq")}
                />
                <label htmlFor="mcq" className="text-sm cursor-pointer">
                  Multiple Choice
                </label>
              </div>
              <div className="flex items-center space-x-2">
                <Checkbox
                  id="short"
                  checked={formData.questionTypes.includes("short_answer")}
                  onCheckedChange={() => handleQuestionTypeToggle("short_answer")}
                />
                <label htmlFor="short" className="text-sm cursor-pointer">
                  Short Answer
                </label>
              </div>
              <div className="flex items-center space-x-2">
                <Checkbox
                  id="long"
                  checked={formData.questionTypes.includes("long_answer")}
                  onCheckedChange={() => handleQuestionTypeToggle("long_answer")}
                />
                <label htmlFor="long" className="text-sm cursor-pointer">
                  Long Answer
                </label>
              </div>
            </div>
          </div>

          <Button onClick={handleGenerate} disabled={loading} className="w-full">
            {loading ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Generating Questions...
              </>
            ) : (
              <>
                <Sparkles className="mr-2 h-4 w-4" />
                Generate Questions with AI
              </>
            )}
          </Button>

        {generatedQuestions.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Generated Questions ({generatedQuestions.length})</CardTitle>
            <CardDescription>Review and save to question bank</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {generatedQuestions.map((question, index) => (
              <Card key={index}>
                <CardContent className="pt-6 space-y-2">
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex-1">
                      <p className="font-semibold">Q{index + 1}. {question.question_text}</p>
                      <div className="flex gap-2 mt-2 text-sm text-muted-foreground">
                        <span className="bg-secondary px-2 py-1 rounded">{question.question_type}</span>
                        <span className="bg-secondary px-2 py-1 rounded">{question.difficulty_level}</span>
                        <span className="bg-secondary px-2 py-1 rounded">{question.marks} marks</span>
                      </div>
                    </div>
                  </div>

                  {question.question_type === "mcq" && question.options && (
                    <div className="space-y-1 mt-3">
                      {question.options.map((option, optIndex) => (
                        <div
                          key={optIndex}
                          className={`p-2 rounded ${option.is_correct ? "bg-green-50 border border-green-200" : "bg-secondary"}`}
                        >
                          {String.fromCharCode(65 + optIndex)}. {option.text}
                          {option.is_correct && <span className="ml-2 text-green-700 font-semibold">✓ Correct</span>}
                        </div>
                      ))}
                    </div>
                  )}

                  {question.correct_answer && (
                    <div className="mt-3">
                      <p className="text-sm font-semibold text-green-700">Answer: {question.correct_answer}</p>
                    </div>
                  )}

                  <div className="mt-3 p-3 bg-blue-50 rounded">
                    <p className="text-sm"><strong>Explanation:</strong> {question.explanation}</p>
                  </div>
                </CardContent>
              </Card>
            ))}

            <Button onClick={handleSaveToQuestionBank} disabled={loading} className="w-full">
              {loading ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Saving...
                </>
              ) : (
                "Save All to Question Bank"
              )}
            </Button>
          </CardContent>
        </Card>
        )}
      </CardContent>
    </Card>
  );
};

export default AITestGeneration;
