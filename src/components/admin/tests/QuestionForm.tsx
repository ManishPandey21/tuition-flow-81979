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
import { Plus, X, Upload, Image as ImageIcon } from "lucide-react";
import { Label } from "@/components/ui/label";
import { allRows } from "@/lib/allRows";
import { BOARDS, GRADES, useSubjectNames } from "@/lib/curriculum";

const formSchema = z.object({
  question_text: z.string().min(5, "Question must be at least 5 characters"),
  question_type: z.enum(["mcq", "descriptive", "true_false"]),
  subject: z.string().min(1, "Subject is required"),
  topic: z.string().optional(),
  board: z.string().min(1, "Board is required"),
  grade: z.string().min(1, "Grade/Class is required"),
  marks: z.number().min(1, "Marks must be at least 1"),
  difficulty_level: z.enum(["easy", "medium", "hard"]),
  explanation: z.string().optional(),
  correct_answer: z.string().optional(),
  image_url: z.string().optional(),
  answer_image_url: z.string().optional(),
  for_practice: z.boolean(),
});

interface QuestionFormProps {
  onSuccess?: () => void;
  question?: any;
}

const QuestionForm = ({ onSuccess, question }: QuestionFormProps) => {
  const [options, setOptions] = useState<{ text: string; is_correct: boolean }[]>(
    question?.options || [{ text: "", is_correct: false }]
  );
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(question?.image_url || null);
  const [answerImageFile, setAnswerImageFile] = useState<File | null>(null);
  const [answerImagePreview, setAnswerImagePreview] = useState<string | null>(question?.answer_image_url || null);
  const [isUploadingImage, setIsUploadingImage] = useState(false);
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const isEditing = !!question;

  const form = useForm<z.infer<typeof formSchema>>({
    resolver: zodResolver(formSchema),
    // Empty columns come back as null, which the text fields refuse without saying so.
    defaultValues: question ? { ...Object.fromEntries(Object.entries(question).map(([name, value]) => [name, value ?? undefined])), for_practice: question.for_practice ?? true } : {
      question_text: "",
      question_type: "mcq",
      subject: "",
      topic: "",
      board: "",
      grade: "",
      marks: 1,
      difficulty_level: "medium",
      explanation: "",
      correct_answer: "",
      image_url: "",
      answer_image_url: "",
      for_practice: true,
    },
  });
  const taughtSubjects = useSubjectNames(form.watch("board"), form.watch("grade"));
  const chosenSubject = form.watch("subject");
  const subjects = chosenSubject && !taughtSubjects.includes(chosenSubject) ? [chosenSubject, ...taughtSubjects] : taughtSubjects;

  const questionType = form.watch("question_type");
  // Offering the names already in use keeps one topic from being split by spelling.
  const [board, grade] = [form.watch("board"), form.watch("grade")];
  const { data: topics = [] } = useQuery({
    queryKey: ["question-topics", chosenSubject, board, grade],
    enabled: Boolean(chosenSubject && board && grade),
    queryFn: async () => {
      const rows = await allRows((from, to) =>
        supabase.from("questions").select("topic").eq("subject", chosenSubject).eq("board", board).eq("grade", grade).not("topic", "is", null).order("id").range(from, to));
      return [...new Set(rows.map(({ topic }) => topic?.trim()).filter(Boolean))].sort() as string[];
    },
  });

  const handleImageSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 5 * 1024 * 1024) {
        toast({
          title: "Error",
          description: "Image size should be less than 5MB",
          variant: "destructive",
        });
        return;
      }
      setImageFile(file);
      setImagePreview(URL.createObjectURL(file));
    }
  };

  const handleRemoveImage = () => {
    setImageFile(null);
    setImagePreview(null);
    form.setValue("image_url", "");
  };

  const handleAnswerImageSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 5 * 1024 * 1024) {
        toast({
          title: "Error",
          description: "Image size should be less than 5MB",
          variant: "destructive",
        });
        return;
      }
      setAnswerImageFile(file);
      setAnswerImagePreview(URL.createObjectURL(file));
    }
  };

  const handleRemoveAnswerImage = () => {
    setAnswerImageFile(null);
    setAnswerImagePreview(null);
    form.setValue("answer_image_url", "");
  };

  const uploadImage = async (file: File): Promise<string> => {
    const fileExt = file.name.split('.').pop();
    const fileName = `${Math.random()}.${fileExt}`;
    const filePath = `${fileName}`;

    const { error: uploadError } = await supabase.storage
      .from('question-images')
      .upload(filePath, file);

    if (uploadError) throw uploadError;

    const { data: { publicUrl } } = supabase.storage
      .from('question-images')
      .getPublicUrl(filePath);

    return publicUrl;
  };

  const saveMutation = useMutation({
    mutationFn: async (values: z.infer<typeof formSchema>) => {
      let imageUrl = values.image_url;
      let answerImageUrl = values.answer_image_url;

      // Upload new images if selected
      if (imageFile || answerImageFile) {
        setIsUploadingImage(true);
        try {
          if (imageFile) {
            imageUrl = await uploadImage(imageFile);
          }
          if (answerImageFile) {
            answerImageUrl = await uploadImage(answerImageFile);
          }
        } catch (error) {
          setIsUploadingImage(false);
          throw error;
        }
        setIsUploadingImage(false);
      }

      const questionData = {
        ...values,
        image_url: imageUrl || null,
        answer_image_url: answerImageUrl || null,
        options: questionType === "mcq" ? (options as any) : null,
      };

      if (isEditing) {
        const { data: saved, error } = await supabase
          .from("questions")
          .update(questionData as any)
          .eq("id", question.id)
          .select("id");
        if (error) throw error;
        if (!saved.length) throw new Error("Only the teacher who wrote this question, or an administrator, can change it");
      } else {
        const { data: { user } } = await supabase.auth.getUser();
        const { error } = await supabase.from("questions").insert({ ...questionData, created_by: user?.id } as any);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["questions"] });
      toast({
        title: "Success",
        description: isEditing ? "Question updated successfully" : "Question created successfully",
      });
      if (!isEditing) {
        form.reset();
        setOptions([{ text: "", is_correct: false }]);
      }
      onSuccess?.();
    },
    onError: (error) => {
      toast({
        title: "Error",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const addOption = () => {
    setOptions([...options, { text: "", is_correct: false }]);
  };

  const removeOption = (index: number) => {
    setOptions(options.filter((_, i) => i !== index));
  };

  const updateOption = (index: number, field: "text" | "is_correct", value: any) => {
    const newOptions = [...options];
    if (field === "text") {
      newOptions[index].text = value;
    } else {
      newOptions[index].is_correct = value;
    }
    setOptions(newOptions);
  };

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit((data) => saveMutation.mutate(data))} className="space-y-4">
        <FormField
          control={form.control}
          name="question_type"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Question Type</FormLabel>
              <Select onValueChange={field.onChange} defaultValue={field.value}>
                <FormControl>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                </FormControl>
                <SelectContent>
                  <SelectItem value="mcq">Multiple Choice</SelectItem>
                  <SelectItem value="descriptive">Descriptive</SelectItem>
                  <SelectItem value="true_false">True/False</SelectItem>
                </SelectContent>
              </Select>
              <FormMessage />
            </FormItem>
          )}
        />

        <FormField
          control={form.control}
          name="question_text"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Question</FormLabel>
              <FormControl>
                <Textarea {...field} rows={4} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        <div className="space-y-2">
          <Label>Question Image (Optional)</Label>
          <div className="border-2 border-dashed rounded-lg p-4 border-muted">
            {imagePreview ? (
              <div className="relative">
                <img 
                  src={imagePreview} 
                  alt="Question preview" 
                  className="max-h-48 mx-auto rounded-lg"
                />
                <Button aria-label="Remove question image"
                  type="button"
                  variant="destructive"
                  size="sm"
                  className="absolute top-2 right-2"
                  onClick={handleRemoveImage}
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>
            ) : (
              <label className="flex flex-col items-center gap-2 cursor-pointer">
                <ImageIcon className="h-8 w-8 text-muted-foreground" />
                <span className="text-sm text-muted-foreground">
                  Click to upload or drag and drop
                </span>
                <span className="text-xs text-muted-foreground">
                  PNG, JPG, GIF, SVG (max 5MB)
                </span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={handleImageSelect}
                />
              </label>
            )}
          </div>
        </div>

        <div className="space-y-2">
          <Label>Answer Image (Optional)</Label>
          <div className="border-2 border-dashed rounded-lg p-4 border-muted">
            {answerImagePreview ? (
              <div className="relative">
                <img 
                  src={answerImagePreview} 
                  alt="Answer preview" 
                  className="max-h-48 mx-auto rounded-lg"
                />
                <Button aria-label="Remove answer image"
                  type="button"
                  variant="destructive"
                  size="sm"
                  className="absolute top-2 right-2"
                  onClick={handleRemoveAnswerImage}
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>
            ) : (
              <label className="flex flex-col items-center gap-2 cursor-pointer">
                <ImageIcon className="h-8 w-8 text-muted-foreground" />
                <span className="text-sm text-muted-foreground">
                  Click to upload or drag and drop
                </span>
                <span className="text-xs text-muted-foreground">
                  PNG, JPG, GIF, SVG (max 5MB)
                </span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={handleAnswerImageSelect}
                />
              </label>
            )}
          </div>
        </div>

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
                    {BOARDS.map((board) => <SelectItem key={board} value={board}>{board}</SelectItem>)}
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
                    {GRADES.map((grade) => <SelectItem key={grade} value={grade}>Class {grade}</SelectItem>)}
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
                    {subjects.map((subject) => <SelectItem key={subject} value={subject}>{subject}</SelectItem>)}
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
                  <Input {...field} list="question-topics" autoComplete="off" />
                </FormControl>
                <datalist id="question-topics">{topics.map((topic) => <option key={topic} value={topic} />)}</datalist>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>

        <div className="grid grid-cols-2 gap-4">
          <FormField
            control={form.control}
            name="marks"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Marks</FormLabel>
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
            name="difficulty_level"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Difficulty</FormLabel>
                <Select onValueChange={field.onChange} defaultValue={field.value}>
                  <FormControl>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    <SelectItem value="easy">Easy</SelectItem>
                    <SelectItem value="medium">Medium</SelectItem>
                    <SelectItem value="hard">Hard</SelectItem>
                  </SelectContent>
                </Select>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>

        {questionType === "mcq" && (
          <div className="space-y-2">
            <FormLabel>Options</FormLabel>
            {options.map((option, index) => (
              <div key={index} className="flex gap-2 items-start">
                <Input
                  placeholder={`Option ${index + 1}`}
                  value={option.text}
                  onChange={(e) => updateOption(index, "text", e.target.value)}
                />
                <div className="flex items-center gap-2 mt-2">
                  <Checkbox
                    checked={option.is_correct}
                    onCheckedChange={(checked) =>
                      updateOption(index, "is_correct", checked)
                    }
                  />
                  <span className="text-sm">Correct</span>
                </div>
                {options.length > 1 && (
                  <Button aria-label={`Remove option ${index + 1}`}
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => removeOption(index)}
                  >
                    <X className="h-4 w-4" />
                  </Button>
                )}
              </div>
            ))}
            <Button type="button" variant="outline" size="sm" onClick={addOption}>
              <Plus className="h-4 w-4 mr-2" />
              Add Option
            </Button>
          </div>
        )}

        {questionType === "true_false" && (
          <FormField
            control={form.control}
            name="correct_answer"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Correct Answer</FormLabel>
                <Select onValueChange={field.onChange} defaultValue={field.value}>
                  <FormControl>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    <SelectItem value="true">True</SelectItem>
                    <SelectItem value="false">False</SelectItem>
                  </SelectContent>
                </Select>
                <FormMessage />
              </FormItem>
            )}
          />
        )}

        {questionType === "descriptive" && (
          <FormField
            control={form.control}
            name="correct_answer"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Answer Key (Optional)</FormLabel>
                <FormControl>
                  <Textarea {...field} rows={3} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        )}

        <FormField
          control={form.control}
          name="explanation"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Explanation (Optional)</FormLabel>
              <FormControl>
                <Textarea {...field} rows={2} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        {questionType !== "descriptive" && (
          <FormField
            control={form.control}
            name="for_practice"
            render={({ field }) => (
              <FormItem className="flex items-start gap-3 space-y-0 rounded-lg border p-4">
                <FormControl>
                  <Checkbox checked={field.value} onCheckedChange={(checked) => field.onChange(checked === true)} />
                </FormControl>
                <div className="space-y-1">
                  <FormLabel>Students can practise with this question</FormLabel>
                  <p className="text-sm text-muted-foreground">
                    Practice shows the answer. The question is held back by itself while a test that uses it is a draft, scheduled or open.
                  </p>
                </div>
              </FormItem>
            )}
          />
        )}

        <Button type="submit" className="w-full" disabled={saveMutation.isPending || isUploadingImage}>
          {isUploadingImage 
            ? "Uploading image..." 
            : saveMutation.isPending 
              ? (isEditing ? "Updating..." : "Creating...") 
              : (isEditing ? "Update Question" : "Create Question")
          }
        </Button>
      </form>
    </Form>
  );
};

export default QuestionForm;