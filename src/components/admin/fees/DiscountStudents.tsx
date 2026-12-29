import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { toast } from "@/hooks/use-toast";
import { allRows } from "@/lib/allRows";

interface DiscountStudentsProps {
  discount: { id: string; name: string };
  onClose: () => void;
}

/** Chooses who gets a discount. The database takes it off each new charge. */
export const DiscountStudents = ({ discount, onClose }: DiscountStudentsProps) => {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [siblingsOnly, setSiblingsOnly] = useState(false);
  const [changes, setChanges] = useState<Record<string, boolean>>({});
  const [saving, setSaving] = useState(false);

  const { data, isPending, isError } = useQuery({
    queryKey: ["discount-students", discount.id],
    queryFn: async () => {
      const [students, given] = await Promise.all([
        allRows((from, to) => supabase.from("students").select("id, full_name, student_id, grade, parents(user_id, email)")
          .eq("enrollment_status", "active").order("full_name").order("id").range(from, to)),
        allRows((from, to) => supabase.from("student_discounts").select("id, student_id").eq("discount_id", discount.id).order("id").range(from, to)),
      ]);
      // Two students are siblings when they share a parent account or a parent's email.
      const keys = (student: (typeof students)[number]) =>
        [...new Set(student.parents.flatMap((parent) => [parent.user_id, parent.email?.trim().toLowerCase()]).filter(Boolean))];
      const families = new Map<string, Set<string>>();
      students.forEach((student) => keys(student).forEach((key) => families.set(key!, (families.get(key!) ?? new Set()).add(student.id))));
      return {
        given: new Set(given.map((row) => row.student_id)),
        students: students.map((student) => ({ ...student, hasSibling: keys(student).some((key) => families.get(key!)!.size > 1) })),
      };
    },
  });

  const isChosen = (id: string) => changes[id] ?? data?.given.has(id) ?? false;
  const query = search.trim().toLowerCase();
  const shown = (data?.students ?? []).filter((student) => (!siblingsOnly || student.hasSibling)
    && (student.full_name.toLowerCase().includes(query) || student.student_id?.toLowerCase().includes(query)));

  const save = async () => {
    if (!data) return;
    const added = Object.keys(changes).filter((id) => changes[id] && !data.given.has(id));
    const removed = Object.keys(changes).filter((id) => !changes[id] && data.given.has(id));
    setSaving(true);
    try {
      if (added.length) {
        const { error } = await supabase.from("student_discounts").insert(added.map((student_id) => ({ student_id, discount_id: discount.id })));
        if (error) throw error;
      }
      if (removed.length) {
        const { error } = await supabase.from("student_discounts").delete().eq("discount_id", discount.id).in("student_id", removed);
        if (error) throw error;
      }
      toast({ title: "Discount saved", description: "It applies to new charges from now on." });
      onClose();
    } catch (error) {
      toast({ title: "Could not save the discount", description: (error as { message?: string }).message, variant: "destructive" });
    } finally {
      await queryClient.invalidateQueries({ queryKey: ["discount-students", discount.id] });
      setSaving(false);
    }
  };

  return (
    <Dialog open onOpenChange={(open) => { if (!open && !saving) onClose(); }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Students with {discount.name}</DialogTitle>
          <DialogDescription>The discount is taken off every new charge for the students you tick.</DialogDescription>
        </DialogHeader>
        <Input aria-label="Search students" placeholder="Search by name or student ID" value={search} onChange={(event) => setSearch(event.target.value)} />
        <label className="flex items-center gap-2 text-sm">
          <Checkbox checked={siblingsOnly} onCheckedChange={(checked) => setSiblingsOnly(checked === true)} />
          Only students with a brother or sister here
        </label>
        <div className="max-h-72 overflow-y-auto rounded-md border">
          {isError ? <p className="p-4 text-sm text-destructive" role="alert">The students could not be loaded. Close this and try again.</p>
            : isPending ? <p className="p-4 text-sm text-muted-foreground">Loading…</p>
            : shown.length === 0 ? <p className="p-4 text-sm text-muted-foreground">No students match</p>
            : shown.map((student) => (
              <label key={student.id} className="flex cursor-pointer items-center gap-3 border-b p-3 text-sm last:border-b-0 hover:bg-muted">
                <Checkbox checked={isChosen(student.id)} onCheckedChange={(checked) => setChanges({ ...changes, [student.id]: checked === true })} />
                <span className="flex-1">{student.full_name}</span>
                <span className="text-muted-foreground">{student.grade ? `Class ${student.grade}` : ""}</span>
              </label>
            ))}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={saving}>Cancel</Button>
          <Button onClick={() => void save()} disabled={saving || !data}>{saving ? "Saving…" : "Save"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
