import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { SIGN_NAMES, useEarlyWarnings, type Warning } from "@/lib/earlyWarnings";
import { dateText } from "@/lib/feeDocuments";

const FollowUpDialog = ({ warning, onClose }: { warning: Warning; onClose: () => void }) => {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const save = async () => {
    setSaving(true);
    const { error } = await supabase.rpc("follow_up_student", { p_student: warning.studentId, p_note: note.trim() });
    if (error) {
      toast({ title: "Could not save the note", description: error.message, variant: "destructive" });
      setSaving(false);
      return;
    }
    await queryClient.invalidateQueries({ queryKey: ["early-warnings"] });
    toast({ title: "Follow-up saved" });
    onClose();
  };
  return (
    <Dialog open onOpenChange={(open) => { if (!open && !saving) onClose(); }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Follow up with {warning.name}</DialogTitle>
          <DialogDescription>{warning.name} leaves the open list for 14 days, unless a new sign appears. Only teachers of this student and administrators can read the note.</DialogDescription>
        </DialogHeader>
        <div className="space-y-2">
          <Label htmlFor="follow-up-note">What did you do?</Label>
          <Textarea id="follow-up-note" rows={4} maxLength={500} value={note} onChange={(event) => setNote(event.target.value)} placeholder="Example: called home, extra help on Tuesday" />
        </div>
        <DialogFooter>
          <Button variant="outline" disabled={saving} onClick={onClose}>Cancel</Button>
          <Button disabled={saving || !note.trim()} onClick={save}>{saving ? "Saving…" : "Save follow-up"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

/** Students with falling attendance, marks or homework, most signs first. */
export const EarlyWarnings = ({ onTopics }: { onTopics: (student: { id: string; name: string }) => void }) => {
  const { data, isPending, isError } = useEarlyWarnings();
  const [following, setFollowing] = useState<Warning>();
  if (isError) return <p role="alert" className="text-sm text-destructive">The list could not be loaded. Reload the page to try again.</p>;
  if (isPending) return <p className="text-sm text-muted-foreground">Loading…</p>;

  const groups = [
    { title: "Act now", about: "Two or more signs at the same time", list: data.filter((warning) => !warning.handled && warning.urgent) },
    { title: "Keep an eye on", about: "One sign", list: data.filter((warning) => !warning.handled && !warning.urgent) },
    { title: "Followed up", about: "In the last 14 days, with no new sign since", list: data.filter((warning) => warning.handled) },
  ].filter(({ list }) => list.length);

  return (
    <div className="space-y-6">
      {groups.length === 0 && <Card><CardContent className="py-10 text-center text-muted-foreground">Nobody stands out in attendance, marks or homework.</CardContent></Card>}
      {groups.map(({ title, about, list }) => (
        <Card key={title}>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">{title} <Badge variant={title === "Act now" ? "destructive" : "secondary"}>{list.length}</Badge></CardTitle>
            <CardDescription>{about}</CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="divide-y">
              {list.map((warning) => (
                <li key={warning.studentId} className="flex flex-wrap items-start justify-between gap-4 py-4 first:pt-0 last:pb-0">
                  <div className="min-w-0 flex-1 basis-72 space-y-2">
                    <div>
                      <p className="font-semibold">{warning.name}</p>
                      <p className="text-sm text-muted-foreground">{[warning.code, warning.grade && `Grade ${warning.grade}`, warning.classes].filter(Boolean).join(" · ")}</p>
                    </div>
                    <dl className="space-y-1 text-sm">
                      {warning.signs.map(({ sign, detail }) => (
                        <div key={sign} className="flex flex-wrap gap-x-2"><dt className="font-medium">{SIGN_NAMES[sign]}:</dt><dd>{detail}</dd></div>
                      ))}
                    </dl>
                    {warning.followUp && <p className="text-sm text-muted-foreground">Last follow-up, {dateText(warning.followUp.at)}, {warning.followUp.by}: {warning.followUp.note}</p>}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button size="sm" variant="outline" aria-label={`See ${warning.name}'s topics`} onClick={() => onTopics({ id: warning.studentId, name: warning.name })}>See topics</Button>
                    <Button size="sm" aria-label={`Follow up with ${warning.name}`} onClick={() => setFollowing(warning)}>Follow up</Button>
                  </div>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      ))}
      <Card>
        <CardHeader><CardTitle className="text-base">When a student is listed</CardTitle></CardHeader>
        <CardContent>
          <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
            <li>Attendance: absent from the last 3 classes, under 75% in 30 days, or down 20 points from the 60 days before.</li>
            <li>Marks: average under 50% in the latest tests, or down 15 points from the tests before them.</li>
            <li>Homework: at least half of 3 or more tasks not handed in online in 30 days. Tasks that nobody handed in online are left out.</li>
          </ul>
        </CardContent>
      </Card>
      {following && <FollowUpDialog warning={following} onClose={() => setFollowing(undefined)} />}
    </div>
  );
};
