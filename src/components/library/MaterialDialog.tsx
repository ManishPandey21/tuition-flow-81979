import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { FilePicker } from "@/components/FilePicker";
import { usePortalRole } from "@/components/RequireRole";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { BOARDS, GRADES, useSubjectNames } from "@/lib/curriculum";
import { useMyClasses, type Material } from "@/lib/library";
import { saveWithFile } from "@/lib/studyFiles";

const NONE = "none";
const EVERYONE = "everyone";

/** Adds a file or link, or changes what it says and who it is for. Teachers can choose only classes they teach. */
export const MaterialDialog = ({ material, onClose }: { material?: Material; onClose: () => void }) => {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const isAdmin = usePortalRole() === "admin";
  const { data: classes = [] } = useMyClasses();
  const [saving, setSaving] = useState(false);
  const [file, setFile] = useState<File>();
  const [form, setForm] = useState({
    kind: material?.file_path || !material ? "file" : "link", title: material?.title ?? "", url: material?.url ?? "", description: material?.description ?? "",
    audience: material ? material.class_id ?? EVERYONE : "", board: material?.board ?? NONE, grade: material?.grade ?? NONE,
    subject: material?.subject ?? "", topic: material?.topic_id ?? NONE, homework: material?.assignment_id ?? NONE,
  });
  const set = (change: Partial<typeof form>) => setForm((current) => ({ ...current, ...change }));
  const forEveryone = form.audience === EVERYONE;
  const classId = forEveryone ? "" : form.audience;
  const grade = forEveryone ? (form.grade === NONE ? undefined : form.grade) : classes.find(({ id }) => id === classId)?.grade?.match(/\d+/)?.[0];
  const board = forEveryone && form.board !== NONE ? form.board : undefined;

  const known = useSubjectNames(board, grade);
  const subjects = form.subject && !known.includes(form.subject) ? [form.subject, ...known] : known;
  const { data: topics = [] } = useQuery({
    queryKey: ["library-topics", form.subject, board, grade],
    queryFn: async () => {
      let query = supabase.from("curriculum_topics").select("id, topic_name, curriculum_subjects!inner(board, grade, subject_name)")
        .eq("is_active", true).eq("curriculum_subjects.subject_name", form.subject).order("display_order").order("id");
      if (board) query = query.eq("curriculum_subjects.board", board);
      if (grade) query = query.eq("curriculum_subjects.grade", grade);
      const { data, error } = await query;
      if (error) throw error;
      return data;
    },
    enabled: Boolean(form.subject),
  });
  const { data: homework = [] } = useQuery({
    queryKey: ["library-homework", classId],
    queryFn: async () => {
      const { data, error } = await supabase.from("assignments").select("id, title").eq("class_id", classId).order("due_date", { ascending: false }).order("id").limit(50);
      if (error) throw error;
      return data;
    },
    enabled: Boolean(classId),
  });
  // Homework older than the list stays chosen.
  const homeworkChoices = material?.assignment_id && classId === material.class_id && !homework.some(({ id }) => id === material.assignment_id)
    ? [{ id: material.assignment_id, title: material.assignments?.title ?? "Linked homework" }, ...homework] : homework;

  const url = form.url.trim() && !/^[a-z][a-z\d+.-]*:/i.test(form.url.trim()) ? `https://${form.url.trim()}` : form.url.trim();
  const isLink = form.kind === "link";
  const linkProblem = isLink && url && !/^https:\/\/[^\s]+\.[^\s]+$/i.test(url) ? "Paste a full web address that starts with https://" : "";
  const ready = form.title.trim() && form.subject && form.audience && (isLink ? url && !linkProblem : material || file);

  const save = async () => {
    setSaving(true);
    try {
      const values = {
        title: form.title.trim(), description: form.description.trim() || null, subject: form.subject, topic_id: form.topic === NONE ? null : form.topic,
        class_id: classId || null, board: board ?? null, grade: forEveryone ? grade ?? null : null, assignment_id: classId && form.homework !== NONE ? form.homework : null,
        ...(isLink ? { url: url.replace(/^https:/i, "https:") } : {}),
      };
      if (material) {
        const { error } = await supabase.from("library_items").update(values).eq("id", material.id).select("id").single();
        if (error) throw error;
      } else {
        await saveWithFile(isLink ? undefined : file, async (saved) => {
          const { error } = await supabase.from("library_items").insert({ ...values, ...saved, ...(saved ? { file_size: file?.size } : {}) });
          if (error) throw error;
        });
      }
      await queryClient.invalidateQueries({ queryKey: ["library"] });
      toast({ title: material ? "Material changed" : "Material added" });
      onClose();
    } catch (error) {
      toast({ title: "Could not save the material", description: (error as { message?: string }).message, variant: "destructive" });
      setSaving(false);
    }
  };

  const choice = (label: string, value: string, onChange: (value: string) => void, options: [string, string][], placeholder?: string) => (
    <div className="min-w-0 space-y-2">
      <Label>{label}</Label>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger aria-label={label}><SelectValue placeholder={placeholder} /></SelectTrigger>
        <SelectContent>{options.map(([option, text]) => <SelectItem key={option} value={option}>{text}</SelectItem>)}</SelectContent>
      </Select>
    </div>
  );

  return (
    <Dialog open onOpenChange={(open) => { if (!open && !saving) onClose(); }}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{material ? "Change material" : "Add study material"}</DialogTitle>
          <DialogDescription>{material ? "To replace the file itself, delete this material and add it again." : "Students it is for get an alert, and their parents can open it too."}</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          {!material && (
            <RadioGroup aria-label="What to add" className="flex gap-6" value={form.kind} onValueChange={(kind) => { set({ kind }); setFile(undefined); }}>
              {[["file", "A file"], ["link", "A link, such as a video"]].map(([value, text]) => (
                <div key={value} className="flex items-center gap-2"><RadioGroupItem id={`material-${value}`} value={value} /><Label htmlFor={`material-${value}`}>{text}</Label></div>
              ))}
            </RadioGroup>
          )}
          {isLink ? (
            <div className="space-y-2">
              <Label htmlFor="material-url">Link</Label>
              <Input id="material-url" type="url" inputMode="url" placeholder="https://" maxLength={1990} value={form.url} aria-invalid={Boolean(linkProblem)} aria-describedby="material-url-problem" onChange={(change) => set({ url: change.target.value })} />
              <p id="material-url-problem" role="alert" className="text-sm text-destructive empty:hidden">{linkProblem}</p>
            </div>
          ) : !material && (
            <FilePicker label="File" hint="PDF, picture, Word, PowerPoint or Excel, up to 20 MB" disabled={saving}
              onPick={(picked) => { setFile(picked); if (picked && !form.title.trim()) set({ title: picked.name.replace(/\.[^.]+$/, "").slice(0, 150) }); }} />
          )}
          <div className="space-y-2">
            <Label htmlFor="material-title">Title</Label>
            <Input id="material-title" maxLength={150} value={form.title} onChange={(change) => set({ title: change.target.value })} />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            {choice("Who it is for", form.audience, (audience) => set({ audience, topic: NONE, homework: NONE }),
              [...(isAdmin ? [[EVERYONE, "The whole centre, or one grade"] as [string, string]] : []), ...classes.map(({ id, name }): [string, string] => [id, name])], "Choose a class")}
            {forEveryone && choice("Grade", form.grade, (value) => set({ grade: value, topic: NONE }), [[NONE, "All grades"], ...GRADES.map((value): [string, string] => [value, `Grade ${value}`])])}
            {forEveryone && choice("Board", form.board, (value) => set({ board: value, topic: NONE }), [[NONE, "All boards"], ...BOARDS.map((value): [string, string] => [value, value])])}
            {choice("Subject", form.subject, (subject) => set({ subject, topic: NONE }), subjects.map((name) => [name, name]), "Choose a subject")}
            {topics.length > 0 && choice("Chapter or topic (optional)", form.topic, (topic) => set({ topic }),
              [[NONE, "None"], ...topics.map(({ id, topic_name, curriculum_subjects: { board: of, grade: level } }): [string, string] => [id, board && grade ? topic_name : `${topic_name} (${of} ${level})`])])}
            {homeworkChoices.length > 0 && choice("Goes with homework (optional)", form.homework, (value) => set({ homework: value }), [[NONE, "None"], ...homeworkChoices.map(({ id, title }): [string, string] => [id, title])])}
          </div>
          <div className="space-y-2">
            <Label htmlFor="material-description">Note for students (optional)</Label>
            <Textarea id="material-description" rows={2} maxLength={1000} value={form.description} onChange={(change) => set({ description: change.target.value })} />
          </div>
        </div>
        <DialogFooter className="gap-2">
          <Button variant="outline" disabled={saving} onClick={onClose}>Cancel</Button>
          <Button disabled={!ready || saving} onClick={save}>{saving ? "Saving…" : material ? "Save changes" : "Add material"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
