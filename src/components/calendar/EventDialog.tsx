import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { usePortalRole } from "@/components/RequireRole";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { EVENT_TYPES, type SchoolEvent } from "@/lib/agenda";
import { GRADES } from "@/lib/curriculum";

const AUDIENCES: Record<string, string> = { all: "Everyone", parents: "Parents", students: "Students", teachers: "Teachers", class: "One class" };

/** Adds or changes an event. Teachers can add events only for classes they teach. */
export const EventDialog = ({ event, date, onClose }: { event?: SchoolEvent; date: string; onClose: () => void }) => {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const isTeacher = usePortalRole() === "teacher";
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    title: event?.title ?? "", event_date: event?.event_date ?? date, event_type: event?.event_type.toLowerCase() ?? "other",
    audience: isTeacher ? "class" : event?.class_id ? "class" : event?.audience ?? "all", class_id: event?.class_id ?? "", grade: event?.grade ?? "", description: event?.description ?? "",
  });
  const { data: classes = [] } = useQuery({
    queryKey: ["calendar-classes"],
    queryFn: async () => {
      const { data, error } = await supabase.from("classes").select("id, name").order("name");
      if (error) throw error;
      return data;
    },
  });
  const forClass = form.audience === "class";
  const ready = form.title.trim() && form.event_date && (!forClass || form.class_id);

  const save = async () => {
    setSaving(true);
    try {
      const values = {
        title: form.title.trim(), event_date: form.event_date, event_type: form.event_type, audience: form.audience, description: form.description.trim() || null,
        class_id: forClass ? form.class_id : null, grade: !forClass && form.audience !== "teachers" && form.grade ? form.grade : null,
      };
      if (event) {
        // A new day needs a new reminder.
        const { error } = await supabase.from("school_events").update({ ...values, ...(event.event_date !== values.event_date ? { alerted_at: null } : {}) }).eq("id", event.id).select().single();
        if (error) throw error;
      } else {
        const { data: { user } } = await supabase.auth.getUser();
        const { error } = await supabase.from("school_events").insert({ ...values, created_by: user?.id });
        if (error) throw error;
      }
      await queryClient.invalidateQueries({ queryKey: ["agenda"] });
      toast({ title: event ? "Event changed" : "Event added" });
      onClose();
    } catch (error) {
      toast({ title: "Could not save the event", description: (error as { message?: string }).message, variant: "destructive" });
      setSaving(false);
    }
  };

  const choice = (id: keyof typeof form, label: string, options: [string, string][], placeholder?: string) => (
    <div className="space-y-2">
      <Label>{label}</Label>
      <Select value={form[id]} onValueChange={(value) => setForm({ ...form, [id]: value })}>
        <SelectTrigger aria-label={label}><SelectValue placeholder={placeholder} /></SelectTrigger>
        <SelectContent>{options.map(([value, text]) => <SelectItem key={value} value={value}>{text}</SelectItem>)}</SelectContent>
      </Select>
    </div>
  );

  return (
    <Dialog open onOpenChange={(open) => { if (!open && !saving) onClose(); }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{event ? "Change event" : "Add an event"}</DialogTitle>
          <DialogDescription>People it is for see it on their calendar and get an alert the day before.</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="event-title">Title</Label>
            <Input id="event-title" maxLength={120} value={form.title} onChange={(change) => setForm({ ...form, title: change.target.value })} />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="event-date">Date</Label>
              <Input id="event-date" type="date" value={form.event_date} onChange={(change) => setForm({ ...form, event_date: change.target.value })} />
            </div>
            {choice("event_type", "Type", Object.entries(EVENT_TYPES))}
            {!isTeacher && choice("audience", "Who it is for", Object.entries(AUDIENCES))}
            {forClass ? choice("class_id", "Class", classes.map(({ id, name }) => [id, name]), "Choose a class")
              : form.audience !== "teachers" && (
                <div className="space-y-2">
                  <Label>Grade</Label>
                  <Select value={form.grade || "all"} onValueChange={(grade) => setForm({ ...form, grade: grade === "all" ? "" : grade })}>
                    <SelectTrigger aria-label="Grade"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All grades</SelectItem>
                      {GRADES.map((grade) => <SelectItem key={grade} value={grade}>Grade {grade}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
              )}
          </div>
          <div className="space-y-2">
            <Label htmlFor="event-details">Details (optional)</Label>
            <Textarea id="event-details" rows={3} maxLength={1000} value={form.description} onChange={(change) => setForm({ ...form, description: change.target.value })} />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" disabled={saving} onClick={onClose}>Cancel</Button>
          <Button disabled={!ready || saving} onClick={save}>{saving ? "Saving…" : event ? "Save changes" : "Add event"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
