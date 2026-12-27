import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { toast } from "sonner";

interface SubjectFormProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  subject?: any;
}

interface SubjectFormData {
  board: string;
  grade: string;
  subject_name: string;
  subject_code: string;
  description: string;
  display_order: number;
  is_active: boolean;
}

const SubjectForm = ({ open, onOpenChange, subject }: SubjectFormProps) => {
  const queryClient = useQueryClient();
  const { register, handleSubmit, reset, setValue, watch } = useForm<SubjectFormData>({
    defaultValues: {
      board: "",
      grade: "",
      subject_name: "",
      subject_code: "",
      description: "",
      display_order: 0,
      is_active: true,
    },
  });

  const isActive = watch("is_active");
  const board = watch("board");
  const grade = watch("grade");

  useEffect(() => {
    if (subject) {
      reset({
        board: subject.board,
        grade: subject.grade,
        subject_name: subject.subject_name,
        subject_code: subject.subject_code || "",
        description: subject.description || "",
        display_order: subject.display_order,
        is_active: subject.is_active,
      });
    } else {
      reset({
        board: "",
        grade: "",
        subject_name: "",
        subject_code: "",
        description: "",
        display_order: 0,
        is_active: true,
      });
    }
  }, [subject, reset]);

  const mutation = useMutation({
    mutationFn: async (data: SubjectFormData) => {
      if (subject) {
        const { error } = await supabase
          .from("curriculum_subjects")
          .update(data)
          .eq("id", subject.id);
        if (error) throw error;
      } else {
        const { error } = await supabase
          .from("curriculum_subjects")
          .insert([data]);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["curriculum-subjects"] });
      toast.success(subject ? "Subject updated successfully" : "Subject added successfully");
      onOpenChange(false);
    },
    onError: (error: any) => {
      toast.error(error.message || "Failed to save subject");
    },
  });

  const onSubmit = (data: SubjectFormData) => {
    mutation.mutate(data);
  };

  const boards = ["CBSE", "ICSE", "IGCSE", "IB", "State Board"];
  const grades = Array.from({ length: 12 }, (_, i) => (i + 1).toString());

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{subject ? "Edit Subject" : "Add Subject"}</DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label>Board *</Label>
              <Select value={board} onValueChange={(value) => setValue("board", value)}>
                <SelectTrigger aria-label="Board">
                  <SelectValue placeholder="Select board" />
                </SelectTrigger>
                <SelectContent>
                  {boards.map((b) => (
                    <SelectItem key={b} value={b}>
                      {b}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label>Grade *</Label>
              <Select value={grade} onValueChange={(value) => setValue("grade", value)}>
                <SelectTrigger aria-label="Grade">
                  <SelectValue placeholder="Select grade" />
                </SelectTrigger>
                <SelectContent>
                  {grades.map((g) => (
                    <SelectItem key={g} value={g}>
                      Grade {g}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-2">
            <Label>Subject Name *</Label>
            <Input
              {...register("subject_name", { required: true })}
              placeholder="e.g., Mathematics"
            />
          </div>

          <div className="space-y-2">
            <Label>Subject Code (Optional)</Label>
            <Input
              {...register("subject_code")}
              placeholder="e.g., MAT-10-CBSE"
            />
          </div>

          <div className="space-y-2">
            <Label>Description (Optional)</Label>
            <Textarea
              {...register("description")}
              placeholder="Brief description of the subject"
              rows={3}
            />
          </div>

          <div className="space-y-2">
            <Label>Display Order</Label>
            <Input
              type="number"
              {...register("display_order", { valueAsNumber: true })}
              placeholder="0"
            />
          </div>

          <div className="flex items-center justify-between">
            <Label>Active Status</Label>
            <Switch
              checked={isActive}
              aria-label="Active status"
              onCheckedChange={(checked) => setValue("is_active", checked)}
            />
          </div>

          <div className="flex justify-end gap-2 pt-4">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={mutation.isPending}>
              {mutation.isPending ? "Saving..." : subject ? "Update" : "Add Subject"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
};

export default SubjectForm;
