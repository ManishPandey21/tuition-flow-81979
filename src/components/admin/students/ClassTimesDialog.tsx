import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { clockText, WEEKDAYS } from "@/lib/agenda";

interface ClassTimesDialogProps {
  item: { id: string; name: string; teacher_id?: string | null; start_time?: string | null; end_time?: string | null; weekdays?: string[] | null };
  onClose: () => void;
  onSaved: () => void;
}

/** Changes a class's weekly times. The database tells its families and teacher. */
export const ClassTimesDialog = ({ item, onClose, onSaved }: ClassTimesDialogProps) => {
  const { toast } = useToast();
  const [start, setStart] = useState(item.start_time?.slice(0, 5) ?? "");
  const [end, setEnd] = useState(item.end_time?.slice(0, 5) ?? "");
  const [days, setDays] = useState(item.weekdays ?? []);
  const [saving, setSaving] = useState(false);
  const wrongOrder = Boolean(start && end && start >= end);

  const save = async () => {
    setSaving(true);
    try {
      if (item.teacher_id) {
        const { data, error } = await supabase.rpc("check_class_time_overlap", { p_teacher_id: item.teacher_id, p_start_time: start, p_end_time: end, p_weekdays: days, p_class_id: item.id });
        if (error) throw error;
        if (data.length) throw new Error(`The teacher already has ${data[0].conflicting_class_name} then.`);
      }
      const { error } = await supabase.from("classes")
        .update({ start_time: start, end_time: end, weekdays: WEEKDAYS.filter((day) => days.includes(day)), class_timings: `${clockText(start)} - ${clockText(end)}`.toUpperCase() })
        .eq("id", item.id).select("id").single();
      if (error) throw error;
      toast({ title: "Class times changed", description: "Families and the teacher get an alert." });
      onSaved();
      onClose();
    } catch (error) {
      toast({ title: "Could not change the times", description: (error as { message?: string }).message, variant: "destructive" });
      setSaving(false);
    }
  };

  return (
    <Dialog open onOpenChange={(open) => { if (!open && !saving) onClose(); }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Weekly times for {item.name}</DialogTitle>
          <DialogDescription>To move or cancel one day only, use the Calendar.</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2"><Label htmlFor="times-start">Starts</Label><Input id="times-start" type="time" value={start} onChange={(event) => setStart(event.target.value)} /></div>
            <div className="space-y-2">
              <Label htmlFor="times-end">Ends</Label>
              <Input id="times-end" type="time" value={end} aria-invalid={wrongOrder} aria-describedby={wrongOrder ? "times-problem" : undefined} onChange={(event) => setEnd(event.target.value)} />
              {wrongOrder && <p id="times-problem" role="alert" className="text-sm text-destructive">The class must end after it starts.</p>}
            </div>
          </div>
          <fieldset>
            <legend className="mb-2 text-sm font-medium">Days</legend>
            <div className="grid grid-cols-2 gap-3">
              {WEEKDAYS.map((day) => (
                <label key={day} className="flex items-center gap-2 text-sm">
                  <Checkbox checked={days.includes(day)} onCheckedChange={(checked) => setDays(checked === true ? [...days, day] : days.filter((other) => other !== day))} />{day}
                </label>
              ))}
            </div>
          </fieldset>
        </div>
        <DialogFooter>
          <Button variant="outline" disabled={saving} onClick={onClose}>Cancel</Button>
          <Button disabled={saving || !start || !end || wrongOrder || !days.length} onClick={save}>{saving ? "Saving…" : "Save times"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
