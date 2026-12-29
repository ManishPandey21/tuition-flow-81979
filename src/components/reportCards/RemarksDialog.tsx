import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { usePortalRole } from "@/components/RequireRole";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { AiTextDraft } from "@/components/ai/AiDraft";
import { useToast } from "@/hooks/use-toast";
import { overallText, subjectMarks, type ReportCard } from "@/lib/reportCards";

export const RemarksDialog = ({ card, onClose }: { card: ReportCard; onClose: () => void }) => {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const isAdmin = usePortalRole() === "admin";
  const [teacher, setTeacher] = useState(card.teacher_remarks ?? "");
  const [principal, setPrincipal] = useState(card.principal_remarks ?? "");
  const [saving, setSaving] = useState(false);

  const save = async () => {
    setSaving(true);
    const { error } = await supabase.from("report_cards")
      .update({ teacher_remarks: teacher.trim() || null, ...(isAdmin ? { principal_remarks: principal.trim() || null } : {}) }).eq("id", card.id).select("id").single();
    if (error) {
      toast({ title: "Could not save the remarks", description: error.message, variant: "destructive" });
      setSaving(false);
      return;
    }
    await queryClient.invalidateQueries({ queryKey: ["report-cards"] });
    toast({ title: "Remarks saved" });
    onClose();
  };

  return (
    <Dialog open onOpenChange={(open) => { if (!open && !saving) onClose(); }}>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Remarks for {card.students?.full_name}</DialogTitle>
          <DialogDescription>
            Overall: {overallText(card)}. {subjectMarks(card).map((mark) => `${mark.subject} ${mark.percentage}%`).join(", ")}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <AiTextDraft request={{ kind: "remark", cardId: card.id }} current={teacher} onUse={setTeacher} what="teacher's remarks" />
          <div className="space-y-2"><Label htmlFor="teacher-remarks">Teacher's remarks</Label><Textarea id="teacher-remarks" rows={4} maxLength={1000} value={teacher} onChange={(event) => setTeacher(event.target.value)} /></div>
          {isAdmin && <div className="space-y-2"><Label htmlFor="principal-remarks">Principal's remarks</Label><Textarea id="principal-remarks" rows={3} maxLength={1000} value={principal} onChange={(event) => setPrincipal(event.target.value)} /></div>}
        </div>
        <DialogFooter>
          <Button variant="outline" disabled={saving} onClick={onClose}>Cancel</Button>
          <Button disabled={saving} onClick={save}>{saving ? "Saving…" : "Save remarks"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
