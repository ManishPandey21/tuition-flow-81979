import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { UserCheck, UserMinus } from "lucide-react";
import { toast } from "@/hooks/use-toast";

export function StudentStatusControl({ student, onSaved }: {
  student: { id: string; full_name: string; enrollment_status: string | null };
  onSaved: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const cache = useQueryClient();
  const nextStatus = student.enrollment_status === "active" ? "inactive" : "active";

  const save = async () => {
    setSaving(true);
    try {
      const { data, error } = await supabase.from("students")
        .update({ enrollment_status: nextStatus }).eq("id", student.id)
        .select("id, enrollment_status").single();
      if (error) throw error;
      if (!data || data.enrollment_status !== nextStatus) throw new Error("Student status was not updated.");
      await cache.invalidateQueries({ queryKey: ["class-students"] });
      toast({ title: "Student status updated", description: `${student.full_name} is now ${nextStatus}.` });
      setOpen(false);
      onSaved();
    } catch (error) {
      toast({ title: "Unable to update status", description: error instanceof Error ? error.message : "Please try again.", variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  return <>
    <Button variant="outline" size="sm" onClick={() => setOpen(true)} aria-label={`${nextStatus === "active" ? "Activate" : "Deactivate"} ${student.full_name}`}>
      {nextStatus === "active" ? <UserCheck className="mr-1 h-4 w-4" /> : <UserMinus className="mr-1 h-4 w-4" />}
      {nextStatus === "active" ? "Activate" : "Deactivate"}
    </Button>
    <Dialog open={open} onOpenChange={(value) => { if (!saving) setOpen(value); }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Make {student.full_name} {nextStatus}?</DialogTitle>
          <DialogDescription>Existing student records, class assignments, and email login credentials will be preserved.</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)} disabled={saving}>Cancel</Button>
          <Button onClick={() => void save()} disabled={saving}>{saving ? "Saving…" : `Make ${nextStatus}`}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  </>;
}