import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { addWeeks, format } from "date-fns";
import { CalendarIcon, Upload, X } from "lucide-react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AssignmentFiles } from "@/components/assignments/AssignmentFiles";
import { publishProblem, removeQuestionFile } from "@/lib/assignments";

/** A whole term. Each week's homework is saved up front and shown to students in its own week. */
const MAX_WEEKS = 16;

const formSchema = z.object({
  title: z.string().min(1, "Title is required").max(200),
  description: z.string().max(1000).optional(),
  instructions: z.string().max(2000).optional(),
  subject: z.string().min(1, "Subject is required"),
  topic: z.string().max(200).optional(),
  class_id: z.string().min(1, "Class is required"),
  difficulty_level: z.enum(["easy", "medium", "hard"]).optional(),
  due_date: z.date({ error: "Due date is required" }),
  total_marks: z.coerce.number<number>().positive().optional(),
  repeat_weeks: z.number().int().min(1).max(MAX_WEEKS),
});

export interface AssignmentData {
  id: string;
  title: string;
  description?: string | null;
  instructions?: string | null;
  subject: string;
  topic?: string | null;
  class_id?: string | null;
  difficulty_level?: string | null;
  due_date: string;
  total_marks?: number | null;
  status: string;
  assign_to: string;
}

interface AssignmentCreationProps {
  onSuccess?: () => void;
  editingAssignment?: AssignmentData | null;
  onCancelEdit?: () => void;
}

const AssignmentCreation = ({ onSuccess, editingAssignment, onCancelEdit }: AssignmentCreationProps) => {
  const { toast } = useToast();
  const [uploadedFiles, setUploadedFiles] = useState<File[]>([]);
  const [uploading, setUploading] = useState(false);
  const [assignTo, setAssignTo] = useState<"all" | "selected">(
    (editingAssignment?.assign_to as "all" | "selected") || "all"
  );
  const [studentSelection, setSelectedStudentIds] = useState<string[] | null>(null);
  const { data: existingRecipients, isPending: recipientsLoading, isError: recipientsError, refetch: retryRecipients } = useQuery({
    queryKey: ["assignment-recipients", editingAssignment?.id],
    queryFn: async () => {
      if (!editingAssignment) return [];
      const { data, error } = await supabase.from("assignment_students")
        .select("student_id").eq("assignment_id", editingAssignment.id);
      if (error) throw error;
      return data.map((row) => row.student_id);
    },
    enabled: !!editingAssignment,
  });
  const queryClient = useQueryClient();
  const { data: questionFiles } = useQuery({
    queryKey: ["assignment-question-files", editingAssignment?.id],
    queryFn: async () => {
      const { data, error } = await supabase.from("assignment_attachments")
        .select("id, file_name, file_path").eq("assignment_id", editingAssignment!.id).order("created_at");
      if (error) throw error;
      return data;
    },
    enabled: !!editingAssignment,
  });
  // Published homework keeps its state when edited; only the buttons below change it.
  const isPublished = !!editingAssignment && editingAssignment.status !== "draft";
  const selectedStudentIds = studentSelection ?? existingRecipients ?? [];
  const recipientsUnavailable = !!editingAssignment && (recipientsLoading || recipientsError);

  const { data: classes } = useQuery({
    queryKey: ["classes"],
    queryFn: async () => {
      const { data, error } = await supabase.from("classes").select("*").order("name");
      if (error) throw error;
      return data;
    },
  });

  const form = useForm<z.input<typeof formSchema>, unknown, z.output<typeof formSchema>>({
    resolver: zodResolver(formSchema),
    defaultValues: editingAssignment
      ? {
          title: editingAssignment.title,
          description: editingAssignment.description || "",
          instructions: editingAssignment.instructions || "",
          subject: editingAssignment.subject,
          topic: editingAssignment.topic || "",
          class_id: editingAssignment.class_id || "",
          difficulty_level: (editingAssignment.difficulty_level as "easy" | "medium" | "hard") || undefined,
          due_date: new Date(editingAssignment.due_date),
          total_marks: editingAssignment.total_marks || undefined,
          repeat_weeks: 1,
        }
      : {
          repeat_weeks: 1,
        },
  });

  const selectedClassId = form.watch("class_id");

  const { data: classStudents } = useQuery({
    queryKey: ["class-students", selectedClassId],
    queryFn: async () => {
      if (!selectedClassId) return [];
      const { data, error } = await supabase
        .from("student_classes")
        .select("student_id, students(id, full_name, student_id)")
        .eq("class_id", selectedClassId);
      if (error) throw error;
      return data;
    },
    enabled: !!selectedClassId && assignTo === "selected",
  });

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      setUploadedFiles([...uploadedFiles, ...Array.from(e.target.files)]);
    }
  };

  const removeFile = (index: number) => {
    setUploadedFiles(uploadedFiles.filter((_, i) => i !== index));
  };

  /** Returns the names of the files that could not be attached. */
  const uploadFiles = async (assignmentIds: string[], userId: string) => {
    const failed = new Set<string>();
    for (const assignmentId of assignmentIds) {
      for (const [index, file] of uploadedFiles.entries()) {
        const filePath = `${assignmentId}/${Date.now()}-${index}.${file.name.split('.').pop()}`;
        const { error: uploadError } = await supabase.storage.from('assignment-files').upload(filePath, file);
        const { error } = uploadError ? { error: uploadError } : await supabase.from('assignment_attachments').insert({
          assignment_id: assignmentId,
          file_name: file.name,
          file_path: filePath,
          file_size: file.size,
          file_type: file.type,
          uploaded_by: userId,
        });
        if (error) failed.add(file.name);
      }
    }
    return [...failed];
  };

  const onSubmit = async (values: z.infer<typeof formSchema>, status: string) => {
    try {
      const publishing = status === "published" && !isPublished;
      const problem = publishing ? publishProblem(values.due_date) : "";
      if (problem) throw new Error(problem);
      if (recipientsUnavailable) throw new Error("Wait until assigned students have loaded before saving.");
      if (assignTo === "selected" && selectedStudentIds.length === 0) {
        throw new Error("Select at least one student before saving.");
      }
      setUploading(true);
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error("Not authenticated");

      const assignmentPayload = {
        title: values.title,
        description: values.description,
        instructions: values.instructions,
        subject: values.subject,
        topic: values.topic,
        class_id: values.class_id,
        difficulty_level: values.difficulty_level,
        due_date: values.due_date.toISOString(),
        total_marks: values.total_marks,
        // New homework stays a draft until its students and files are in place, so nobody sees half of it.
        status: (publishing ? "draft" : status) as "draft" | "published" | "archived",
        assign_to: assignTo,
      };

      let assignmentIds: string[];

      if (editingAssignment) {
        if (isPublished && status === "draft") {
          const { count, error } = await supabase.from("assignment_submissions")
            .select("id", { count: "exact", head: true }).eq("assignment_id", editingAssignment.id);
          if (error) throw error;
          if (count) throw new Error("Students have already handed in work, so this homework can't go back to a draft.");
        }
        const { data, error } = await supabase
          .from("assignments")
          .update(assignmentPayload)
          .eq("id", editingAssignment.id)
          .select()
          .single();
        if (error) throw error;
        assignmentIds = [data.id];

      } else {
        const now = new Date();
        const weeks = values.repeat_weeks;
        const { data, error } = await supabase
          .from("assignments")
          .insert(Array.from({ length: weeks }, (_, week) => ({
            ...assignmentPayload,
            created_by: user.id,
            due_date: addWeeks(values.due_date, week).toISOString(),
            is_recurring: weeks > 1,
            assigned_date: addWeeks(now, week).toISOString(),
            publish_at: week > 0 ? addWeeks(now, week).toISOString() : null,
          })))
          .select("id");
        if (error) throw error;
        assignmentIds = data.map((assignment) => assignment.id);
      }

      // Preserve unchanged links; add new recipients before removing old ones.
      const desiredRecipients = assignTo === "selected" ? selectedStudentIds : [];
      const addedRecipients = desiredRecipients.filter((id) => !existingRecipients?.includes(id));
      const removedRecipients = (existingRecipients ?? []).filter((id) => !desiredRecipients.includes(id));
      if (addedRecipients.length > 0) {
        const { error: studentError } = await supabase
          .from("assignment_students")
          .insert(
            assignmentIds.flatMap((assignmentId) => addedRecipients.map((studentId) => ({
              assignment_id: assignmentId,
              student_id: studentId,
            })))
          );
        if (studentError) throw studentError;
      }

      if (removedRecipients.length > 0) {
        const { error } = await supabase.from("assignment_students").delete()
          .in("assignment_id", assignmentIds).in("student_id", removedRecipients);
        if (error) throw error;
      }

      const failedFiles = await uploadFiles(assignmentIds, user.id);
      if (publishing && failedFiles.length === 0) {
        const { error } = await supabase.from("assignments").update({ status: "published" }).in("id", assignmentIds);
        if (error) throw error;
      }
      await queryClient.invalidateQueries({ queryKey: ["assignments"] });
      const count = assignmentIds.length > 1 ? `${assignmentIds.length} weekly assignments` : "Assignment";
      toast(failedFiles.length > 0
        ? {
            title: publishing ? "Saved as draft, not published" : "Saved, but some files are missing",
            description: `${failedFiles.join(", ")} could not be attached. Edit the assignment to add them again${publishing ? ", then publish it" : ""}.`,
            variant: "destructive",
          }
        : {
            title: status === "draft" ? `${count} saved as draft` : isPublished ? "Changes saved" : `${count} published`,
            description: status === "draft" ? "Only you can see it until you publish it." : undefined,
          });

      form.reset();
      setUploadedFiles([]);
      setAssignTo("all");
      setSelectedStudentIds([]);
      onSuccess?.();
    } catch (error: any) {
      toast({
        title: "Error",
        description: error.message,
        variant: "destructive",
      });
    } finally {
      setUploading(false);
    }
  };

  const submitAs = (status: string) => form.handleSubmit((values) => onSubmit(values, status));

  return (
    <Form {...form}>
      <form onSubmit={(event) => event.preventDefault()} className="space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <FormField
            control={form.control}
            name="title"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Title*</FormLabel>
                <FormControl>
                  <Input placeholder="Assignment title" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="subject"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Subject*</FormLabel>
                <FormControl>
                  <Input placeholder="Mathematics, Science, etc." {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="topic"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Topic</FormLabel>
                <FormControl>
                  <Input placeholder="Specific topic" {...field} />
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
                <FormLabel>Class*</FormLabel>
                <Select onValueChange={(value) => {
                  field.onChange(value);
                  setSelectedStudentIds([]);
                }} value={field.value} disabled={recipientsUnavailable || uploading}>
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

          {/* Assign To Selection */}
          {selectedClassId && (
            <FormItem className="md:col-span-2">
              <FormLabel>Assign To</FormLabel>
              <RadioGroup
                value={assignTo}
                disabled={recipientsUnavailable || uploading}
                onValueChange={(val) => {
                  setAssignTo(val as "all" | "selected");
                  setSelectedStudentIds([]);
                }}
                className="flex gap-4"
              >
                <div className="flex items-center space-x-2">
                  <RadioGroupItem value="all" id="assign-all" />
                  <Label htmlFor="assign-all">All Students in Class</Label>
                </div>
                <div className="flex items-center space-x-2">
                  <RadioGroupItem value="selected" id="assign-selected" />
                  <Label htmlFor="assign-selected">Selected Students</Label>
                </div>
              </RadioGroup>
              {editingAssignment && recipientsLoading && (
                <p className="text-sm text-muted-foreground">Loading assigned students…</p>
              )}
              {recipientsError && (
                <div className="flex items-center gap-2 text-sm text-destructive">
                  Unable to load assigned students.
                  <Button type="button" variant="outline" size="sm" onClick={() => retryRecipients()}>Try again</Button>
                </div>
              )}

              {assignTo === "selected" && classStudents && classStudents.length > 0 && (
                <div className="mt-3 border rounded-lg p-3 max-h-48 overflow-y-auto space-y-2">
                  {classStudents.map((sc: any) => (
                    <div key={sc.student_id} className="flex items-center space-x-2">
                      <Checkbox
                        id={`student-${sc.student_id}`}
                        checked={selectedStudentIds.includes(sc.student_id)}
                        disabled={recipientsUnavailable || uploading}
                        onCheckedChange={(checked) => {
                          setSelectedStudentIds((prev) =>
                            checked
                              ? [...(prev ?? existingRecipients ?? []), sc.student_id]
                              : (prev ?? existingRecipients ?? []).filter((id) => id !== sc.student_id)
                          );
                        }}
                      />
                      <Label htmlFor={`student-${sc.student_id}`} className="text-sm">
                        {sc.students?.full_name || "Unknown"} ({sc.students?.student_id || ""})
                      </Label>
                    </div>
                  ))}
                  {selectedStudentIds.length > 0 && (
                    <p className="text-xs text-muted-foreground mt-2">
                      {selectedStudentIds.length} student(s) selected
                    </p>
                  )}
                </div>
              )}

              {assignTo === "selected" && classStudents && classStudents.length === 0 && (
                <p className="text-sm text-muted-foreground mt-2">No students enrolled in this class.</p>
              )}
            </FormItem>
          )}

          <FormField
            control={form.control}
            name="difficulty_level"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Difficulty Level</FormLabel>
                <Select onValueChange={field.onChange} value={field.value}>
                  <FormControl>
                    <SelectTrigger>
                      <SelectValue placeholder="Select difficulty" />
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

          <FormField
            control={form.control}
            name="due_date"
            render={({ field }) => (
              <FormItem className="flex flex-col">
                <FormLabel>Due Date*</FormLabel>
                <Popover>
                  <PopoverTrigger asChild>
                    <FormControl>
                      <Button variant="outline" className="justify-start text-left font-normal">
                        {field.value ? format(field.value, "PPP") : <span>Pick a date</span>}
                        <CalendarIcon className="ml-auto h-4 w-4 opacity-50" />
                      </Button>
                    </FormControl>
                  </PopoverTrigger>
                  <PopoverContent className="w-auto p-0" align="start">
                    <Calendar
                      mode="single"
                      selected={field.value}
                      onSelect={field.onChange}
                      disabled={(date) => date < new Date()}
                    />
                  </PopoverContent>
                </Popover>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="total_marks"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Total Marks</FormLabel>
                <FormControl>
                  <Input type="number" placeholder="100" {...field} />
                </FormControl>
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
                <Textarea placeholder="Brief description" {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        <FormField
          control={form.control}
          name="instructions"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Instructions</FormLabel>
              <FormControl>
                <Textarea placeholder="Detailed instructions for students" rows={5} {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        {!editingAssignment && (
          <FormField
            control={form.control}
            name="repeat_weeks"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Repeat</FormLabel>
                <Select value={String(field.value)} onValueChange={(value) => field.onChange(Number(value))}>
                  <FormControl>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    <SelectItem value="1">Does not repeat</SelectItem>
                    {Array.from({ length: MAX_WEEKS - 1 }, (_, index) => index + 2).map((weeks) => (
                      <SelectItem key={weeks} value={String(weeks)}>Every week, {weeks} times</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {field.value > 1 && (
                  <p className="text-sm text-muted-foreground">
                    This makes {field.value} separate assignments. Students see the next one a week after the last, and each is due a week later. You can edit or delete any of them.
                  </p>
                )}
                <FormMessage />
              </FormItem>
            )}
          />
        )}

        <div className="space-y-4">
          <AssignmentFiles title="Files already attached" files={questionFiles} onRemove={async (file) => {
            await removeQuestionFile(file);
            await queryClient.invalidateQueries({ queryKey: ["assignment-question-files", editingAssignment?.id] });
          }} />
          <Label htmlFor="question-files">{questionFiles?.length ? "Add more files" : "Attachments"}</Label>
          <div className="border-2 border-dashed rounded-lg p-4">
            <Input
              id="question-files"
              type="file"
              multiple
              onChange={handleFileSelect}
              className="cursor-pointer"
            />
            {uploadedFiles.length > 0 && (
              <div className="mt-4 space-y-2">
                {uploadedFiles.map((file, index) => (
                  <div key={index} className="flex items-center justify-between bg-muted p-2 rounded">
                    <span className="text-sm">{file.name}</span>
                    <Button aria-label="Remove attachment"
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => removeFile(index)}
                    >
                      <X className="h-4 w-4" />
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="flex flex-wrap gap-3">
          <Button type="button" disabled={uploading || recipientsUnavailable} onClick={submitAs(isPublished ? editingAssignment.status : "published")}>
            {uploading ? "Saving…" : isPublished ? "Save changes" : "Publish"}
          </Button>
          <Button type="button" variant="outline" disabled={uploading || recipientsUnavailable} onClick={submitAs("draft")}>
            {isPublished ? "Move back to draft" : "Save as draft"}
          </Button>
          <Button type="button" variant="ghost" disabled={uploading} onClick={() => form.reset()}>
            Reset
          </Button>
        </div>
      </form>
    </Form>
  );
};

export default AssignmentCreation;