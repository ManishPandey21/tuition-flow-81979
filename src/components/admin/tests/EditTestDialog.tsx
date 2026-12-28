import { useEffect, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { supabase } from "@/integrations/supabase/client";
import type { Tables, Enums } from "@/integrations/supabase/types";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";

const STATUSES: { value: Enums<"test_status">; label: string; help: string }[] = [
  { value: "draft", label: "Draft", help: "Students can't see it." },
  { value: "scheduled", label: "Announced", help: "Students see it on their dashboard but can't start it." },
  { value: "active", label: "Open", help: "Students in the class can take it online, between the opening and closing times if you set them." },
  { value: "completed", label: "Completed", help: "Closed to students. Results stay available." },
  { value: "archived", label: "Archived", help: "Closed and put away. Results stay available." },
];

const toLocalInput = (value: string | null) => (value ? format(new Date(value), "yyyy-MM-dd'T'HH:mm") : "");
const toInstant = (value: string) => (value ? new Date(value).toISOString() : null);

interface EditTestDialogProps {
  test: Tables<"tests"> | null;
  onClose: () => void;
}

const EditTestDialog = ({ test, onClose }: EditTestDialogProps) => {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [form, setForm] = useState({ title: "", instructions: "", duration: "", passing: "", status: "draft" as Enums<"test_status">, opens: "", closes: "" });

  useEffect(() => {
    if (!test) return;
    setForm({
      title: test.title,
      instructions: test.instructions ?? "",
      duration: String(test.duration_minutes),
      passing: String(test.passing_marks),
      status: test.status ?? "draft",
      opens: toLocalInput(test.starts_at),
      closes: toLocalInput(test.ends_at),
    });
  }, [test]);

  const set = (key: keyof typeof form) => (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setForm((current) => ({ ...current, [key]: event.target.value }));

  const save = useMutation({
    mutationFn: async () => {
      if (!test) return;
      const duration = Number(form.duration);
      const passing = Number(form.passing);
      if (form.title.trim().length < 3) throw new Error("The title must have at least 3 characters");
      if (!Number.isInteger(duration) || duration < 1) throw new Error("The duration must be at least 1 minute");
      if (!Number.isInteger(passing) || passing < 0 || passing > test.total_marks) throw new Error(`Passing marks must be between 0 and ${test.total_marks}`);
      if (form.opens && form.closes && form.closes <= form.opens) throw new Error("The closing time must be after the opening time");
      if (form.status === "active" && !test.class_id) throw new Error("This test has no class, so no student could take it. Create it again with a class.");

      const { data, error } = await supabase
        .from("tests")
        .update({
          title: form.title.trim(),
          instructions: form.instructions.trim() || null,
          duration_minutes: duration,
          passing_marks: passing,
          status: form.status,
          starts_at: toInstant(form.opens),
          ends_at: toInstant(form.closes),
        })
        .eq("id", test.id)
        .select("id");
      if (error) throw error;
      if (!data.length) throw new Error("You can only change tests for classes you teach");
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["tests"] });
      toast({ title: "Test updated" });
      onClose();
    },
    onError: (error: Error) => toast({ title: "Test not saved", description: error.message, variant: "destructive" }),
  });

  return (
    <Dialog open={!!test} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Edit test</DialogTitle>
          <DialogDescription>Change the details, or open the test to students.</DialogDescription>
        </DialogHeader>
        <form id="edit-test" className="space-y-4" onSubmit={(event) => { event.preventDefault(); save.mutate(); }}>
          <div className="space-y-2">
            <Label htmlFor="edit-title">Title</Label>
            <Input id="edit-title" value={form.title} onChange={set("title")} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="edit-status">Status</Label>
            <Select value={form.status} onValueChange={(status) => setForm((current) => ({ ...current, status: status as Enums<"test_status"> }))}>
              <SelectTrigger id="edit-status" aria-describedby="edit-status-help"><SelectValue /></SelectTrigger>
              <SelectContent>
                {STATUSES.map(({ value, label }) => <SelectItem key={value} value={value}>{label}</SelectItem>)}
              </SelectContent>
            </Select>
            <p id="edit-status-help" className="text-sm text-muted-foreground">{STATUSES.find(({ value }) => value === form.status)?.help}</p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="edit-opens">Opens (optional)</Label>
              <Input id="edit-opens" type="datetime-local" value={form.opens} onChange={set("opens")} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="edit-closes">Closes (optional)</Label>
              <Input id="edit-closes" type="datetime-local" value={form.closes} onChange={set("closes")} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="edit-duration">Duration (minutes)</Label>
              <Input id="edit-duration" type="number" min={1} value={form.duration} onChange={set("duration")} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="edit-passing">Passing marks (out of {test?.total_marks})</Label>
              <Input id="edit-passing" type="number" min={0} max={test?.total_marks} value={form.passing} onChange={set("passing")} />
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="edit-instructions">Instructions</Label>
            <Textarea id="edit-instructions" rows={3} value={form.instructions} onChange={set("instructions")} />
          </div>
        </form>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
          <Button type="submit" form="edit-test" disabled={save.isPending}>{save.isPending ? "Saving..." : "Save changes"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default EditTestDialog;
