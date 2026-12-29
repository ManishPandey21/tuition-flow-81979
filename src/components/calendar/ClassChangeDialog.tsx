import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { useToast } from "@/hooks/use-toast";
import { clockText, type AgendaItem } from "@/lib/agenda";
import { dateText } from "@/lib/feeDocuments";
import { todayInIndia } from "@/lib/feeBalance";

/** Moves or cancels one class on one day. The database tells the class's families and teacher. */
export const ClassChangeDialog = ({ session, onClose }: { session: NonNullable<AgendaItem["session"]>; onClose: () => void }) => {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { change } = session;
  const [saving, setSaving] = useState(false);
  const [what, setWhat] = useState(change?.cancelled ? "cancel" : "move");
  const [date, setDate] = useState(change?.new_date ?? session.date);
  const [start, setStart] = useState((change?.new_start ?? session.start).slice(0, 5));
  const [end, setEnd] = useState((change?.new_end ?? session.end).slice(0, 5));
  const [note, setNote] = useState(change?.note ?? "");
  const moving = what === "move";
  const problem = !moving ? "" : !date || !start || !end ? "Fill in the day and both times." : start >= end ? "The class must end after it starts." : date < todayInIndia() ? "Choose today or a later day."
    : !change && date === session.date && start === session.start.slice(0, 5) && end === session.end.slice(0, 5) ? "Choose another day or time." : "";

  const run = async (action: () => PromiseLike<{ error: { message: string } | null }>, done: string) => {
    setSaving(true);
    const { error } = await action();
    if (error) {
      toast({ title: "Could not change the class", description: error.message, variant: "destructive" });
      setSaving(false);
      return;
    }
    await queryClient.invalidateQueries({ queryKey: ["agenda"] });
    toast({ title: done, description: "Families and the teacher get an alert." });
    onClose();
  };
  const save = () => run(() => supabase.from("class_changes").upsert({
    class_id: session.classId, class_date: session.date, cancelled: !moving, note: note.trim() || null,
    new_date: moving ? date : null, new_start: moving ? start : null, new_end: moving ? end : null,
  }, { onConflict: "class_id,class_date" }).select().single(), moving ? "Class moved" : "Class cancelled");
  const restore = () => run(() => supabase.from("class_changes").delete().eq("id", change!.id), "Class is back to its usual time");

  return (
    <Dialog open onOpenChange={(open) => { if (!open && !saving) onClose(); }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{session.className}, {dateText(session.date)}</DialogTitle>
          <DialogDescription>Usually {clockText(session.start)} to {clockText(session.end)}. This changes this one class only.</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <RadioGroup value={what} onValueChange={setWhat} aria-label="What changes" className="flex flex-wrap gap-6">
            <div className="flex items-center gap-2"><RadioGroupItem id="class-move" value="move" /><Label htmlFor="class-move">Move it</Label></div>
            <div className="flex items-center gap-2"><RadioGroupItem id="class-cancel" value="cancel" /><Label htmlFor="class-cancel">Cancel it</Label></div>
          </RadioGroup>
          {moving && (
            <div className="grid gap-4 sm:grid-cols-3">
              <div className="space-y-2"><Label htmlFor="class-day">New day</Label><Input id="class-day" type="date" min={todayInIndia()} value={date} onChange={(event) => setDate(event.target.value)} /></div>
              <div className="space-y-2"><Label htmlFor="class-start">Starts</Label><Input id="class-start" type="time" value={start} onChange={(event) => setStart(event.target.value)} /></div>
              <div className="space-y-2"><Label htmlFor="class-end">Ends</Label><Input id="class-end" type="time" value={end} onChange={(event) => setEnd(event.target.value)} /></div>
            </div>
          )}
          <div className="space-y-2">
            <Label htmlFor="class-note">Note to families (optional)</Label>
            <Input id="class-note" maxLength={300} value={note} onChange={(event) => setNote(event.target.value)} />
          </div>
          {problem && <p className="text-sm text-muted-foreground">{problem}</p>}
        </div>
        <DialogFooter className="gap-2">
          {change && <Button variant="outline" disabled={saving} onClick={restore}>Back to usual time</Button>}
          <Button disabled={saving || Boolean(problem)} onClick={save}>{saving ? "Saving…" : moving ? "Move class" : "Cancel class"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
