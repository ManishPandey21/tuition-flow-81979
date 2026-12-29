import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { FilePicker } from "@/components/FilePicker";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { useMyClasses } from "@/lib/library";
import { PICTURE_OR_PDF, saveWithFile } from "@/lib/studyFiles";

/** A student asks the teacher of one of their classes. */
export const AskDialog = ({ onClose }: { onClose: () => void }) => {
  const { toast } = useToast();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { data: classes = [], isPending } = useMyClasses();
  const [chosen, setChosen] = useState("");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [file, setFile] = useState<File>();
  const [saving, setSaving] = useState(false);
  const classId = chosen || (classes.length === 1 ? classes[0].id : "");

  const save = async () => {
    setSaving(true);
    try {
      const id = await saveWithFile(file, async (saved) => {
        // The database fills student_id from the signed-in student.
        const { data, error } = await supabase.from("doubts").insert({ class_id: classId, title: title.trim(), body: body.trim() || null, ...saved } as never).select("id").single();
        if (error) throw error;
        return data.id;
      });
      await queryClient.invalidateQueries({ queryKey: ["doubts"] });
      toast({ title: "Question sent", description: "You get an alert when your teacher replies." });
      navigate(`/doubts/${id}`);
    } catch (error) {
      toast({ title: "Could not send the question", description: (error as { message?: string }).message, variant: "destructive" });
      setSaving(false);
    }
  };

  return (
    <Dialog open onOpenChange={(open) => { if (!open && !saving) onClose(); }}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Ask a doubt</DialogTitle>
          <DialogDescription>Your class can read the question and the answer. Only your teacher and the centre see your name, so leave it out of the question and the photo.</DialogDescription>
        </DialogHeader>
        {!isPending && classes.length === 0 ? <p className="text-sm">You are not in a class yet. Please contact the centre.</p> : (
          <div className="space-y-4">
            {classes.length > 1 && (
              <div className="space-y-2">
                <Label>Class</Label>
                <Select value={classId} onValueChange={setChosen}>
                  <SelectTrigger aria-label="Class"><SelectValue placeholder="Choose a class" /></SelectTrigger>
                  <SelectContent>{classes.map(({ id, name }) => <SelectItem key={id} value={id}>{name}</SelectItem>)}</SelectContent>
                </Select>
              </div>
            )}
            <div className="space-y-2">
              <Label htmlFor="doubt-title">Your question</Label>
              <Input id="doubt-title" maxLength={150} value={title} onChange={(change) => setTitle(change.target.value)} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="doubt-body">What have you tried? (optional)</Label>
              <Textarea id="doubt-body" rows={4} maxLength={3000} value={body} onChange={(change) => setBody(change.target.value)} />
            </div>
            <FilePicker label="Photo or PDF (optional)" hint="A photo of the question or your working, up to 20 MB" accept={PICTURE_OR_PDF} disabled={saving} onPick={setFile} />
          </div>
        )}
        <DialogFooter className="gap-2">
          <Button variant="outline" disabled={saving} onClick={onClose}>Cancel</Button>
          <Button disabled={!classId || !title.trim() || saving} onClick={save}>{saving ? "Sending…" : "Ask"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
