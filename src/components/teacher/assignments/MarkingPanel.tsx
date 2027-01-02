import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Loader2, Save, X } from "lucide-react";
import { AiDraftButton, AiSuggestion } from "@/components/ai/AiDraft";
import { AssignmentFiles } from "@/components/assignments/AssignmentFiles";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { draftWithAi, useAiDraftsOn, type HomeworkDraft } from "@/lib/aiDrafts";
import { addCorrectedCopy, correctedCopyProblem, removeCorrectedCopy, type StoredFile } from "@/lib/assignments";
import { ANY_STUDY_FILE } from "@/lib/studyFiles";
import { marksInRange } from "@/lib/testResults";

export type Submission = Tables<"assignment_submissions"> & { submission_attachments: StoredFile[]; submission_corrections: StoredFile[] };

/** Marks one student's work. Marks, feedback and the corrected copy reach the family together. */
export const MarkingPanel = ({ assignment, student, submission, teacherId, onClose }: {
  assignment: { id: string; total_marks: number | null }; student: { id: string; full_name: string }; submission?: Submission; teacherId: string; onClose: () => void;
}) => {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const aiOn = useAiDraftsOn();
  const heading = useRef<HTMLHeadingElement>(null);
  const [marks, setMarks] = useState(submission?.marks_obtained?.toString() ?? "");
  const [feedback, setFeedback] = useState(submission?.feedback ?? "");
  const [chosen, setChosen] = useState<File[]>([]);
  const [fileError, setFileError] = useState("");
  const [saving, setSaving] = useState(false);
  const [draft, setDraft] = useState<HomeworkDraft>();
  const marked = submission?.marks_obtained != null;
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["assignment-submissions", assignment.id] });

  // On a phone the panel opens below the list, so bring it into view.
  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
    heading.current?.scrollIntoView({ block: window.matchMedia("(min-width: 1024px)").matches ? "nearest" : "start" });
  }, []);

  const pick = (event: React.ChangeEvent<HTMLInputElement>) => {
    const picked = Array.from(event.target.files ?? []);
    event.target.value = "";
    setFileError(picked.map(correctedCopyProblem).filter(Boolean).join(" "));
    setChosen((current) => [...current, ...picked.filter((file) => !correctedCopyProblem(file))]);
  };

  const save = async () => {
    const value = Number(marks);
    if (!marks.trim() || !marksInRange(value, assignment.total_marks)) {
      toast({ title: "Check the marks", description: assignment.total_marks == null ? "Marks can't be negative." : `Marks must be from 0 to ${assignment.total_marks}.`, variant: "destructive" });
      return;
    }
    setSaving(true);
    try {
      let submissionId = submission?.id;
      if (!submissionId) {
        const { data, error } = await supabase.from("assignment_submissions").insert({ assignment_id: assignment.id, student_id: student.id }).select("id").single();
        if (error) throw error.code === "23505" ? new Error(`${student.full_name} has just handed in their work. Please look at it and save again.`) : error;
        submissionId = data.id;
      }
      // Files first, marks last: saving the marks is what shows everything to the family.
      for (const file of chosen) {
        await addCorrectedCopy(assignment.id, submissionId, file);
        setChosen((current) => current.filter((other) => other !== file));
      }
      const { error } = await supabase.from("assignment_submissions")
        .update({ marks_obtained: value, feedback: feedback.trim() || null, graded_by: teacherId, graded_at: new Date().toISOString() })
        .eq("id", submissionId).select("id").single();
      if (error) throw error;
      toast({ title: "Marks saved", description: `${student.full_name} and their parents can see them now.` });
      queryClient.invalidateQueries({ queryKey: ["pending-grading"] });
      await refresh();
      onClose();
    } catch (error) {
      toast({ title: "The marks were not saved", description: (error as { message?: string }).message || "Please try again.", variant: "destructive" });
      await refresh();
      setSaving(false);
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle ref={heading} tabIndex={-1} className="scroll-mt-28 break-words text-xl outline-none">{student.full_name}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-5">
        {!submission ? (
          <p className="text-sm text-muted-foreground">Nothing has been handed in on the website. If you have the work on paper, mark it here and it will count as handed in.</p>
        ) : submission.submission_text ? (
          <div>
            <h3 className="text-sm font-medium">Typed answer</h3>
            <div className="mt-2 max-h-72 overflow-y-auto whitespace-pre-wrap break-words rounded-lg bg-muted p-3 text-sm" tabIndex={0}>{submission.submission_text}</div>
          </div>
        ) : !submission.submission_attachments.length && <p className="text-sm text-muted-foreground">Handed in on paper.</p>}
        <AssignmentFiles title="Files handed in" files={submission?.submission_attachments} />

        {aiOn && submission && (submission.submission_text?.trim() ? (
          <AiDraftButton label="Suggest marks and feedback" onDraft={async () => setDraft(await draftWithAi<HomeworkDraft>({ kind: "homework", submissionId: submission.id }))} />
        ) : (
          <p className="text-sm text-muted-foreground">AI can suggest marks for typed answers only. Please mark this one by hand.</p>
        ))}
        {draft && (
          <AiSuggestion
            title={draft.marks === null ? "Suggested feedback" : `Suggested: ${draft.marks} out of ${assignment.total_marks}`}
            check={draft.check}
            useLabel={draft.marks === null ? "Use this feedback" : "Use marks and feedback"}
            onUse={() => { if (draft.marks !== null) setMarks(String(draft.marks)); setFeedback(draft.feedback); setDraft(undefined); }}
            onDismiss={() => setDraft(undefined)}
          >
            {[submission?.submission_attachments.length ? "The attached files were not read." : "", draft.reason, `Feedback: ${draft.feedback}`].filter(Boolean).join("\n\n")}
          </AiSuggestion>
        )}

        <div className="space-y-2">
          <Label htmlFor="marks">{assignment.total_marks == null ? "Marks" : `Marks (out of ${assignment.total_marks})`}</Label>
          <Input id="marks" type="number" inputMode="decimal" min="0" max={assignment.total_marks ?? undefined} step="any" value={marks} disabled={saving} onChange={(event) => setMarks(event.target.value)} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="feedback">Feedback (optional)</Label>
          <Textarea id="feedback" rows={4} value={feedback} disabled={saving} onChange={(event) => setFeedback(event.target.value)} />
        </div>

        <div className="space-y-3">
          <AssignmentFiles title="Corrected copy" files={submission?.submission_corrections} onRemove={async (file) => { await removeCorrectedCopy(file); await refresh(); }} />
          <div className="space-y-2">
            <Label htmlFor="corrected-copy">{submission?.submission_corrections.length ? "Add another corrected file" : "Corrected copy (optional)"}</Label>
            <Input id="corrected-copy" type="file" multiple accept={ANY_STUDY_FILE} disabled={saving} onChange={pick} aria-describedby="corrected-copy-hint" className="cursor-pointer" />
            <p id="corrected-copy-hint" role={fileError ? "alert" : undefined} className={`break-words text-sm ${fileError ? "text-destructive" : "text-muted-foreground"}`}>
              {fileError || "A photo or scan of the marked work, or a PDF or Word file. Up to 20 MB each."}
            </p>
          </div>
          {chosen.length > 0 && (
            <ul aria-label="Files to send" className="divide-y rounded-lg border">
              {chosen.map((file, index) => (
                <li key={`${file.name}-${index}`} className="flex items-center gap-2 p-2 pl-3">
                  <span className="min-w-0 flex-1 break-words text-sm">{file.name}</span>
                  <Button type="button" variant="ghost" size="sm" disabled={saving} aria-label={`Don't send ${file.name}`} onClick={() => setChosen(chosen.filter((other) => other !== file))}><X aria-hidden /></Button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="space-y-2">
          <div className="flex gap-2">
            <Button className="flex-1" onClick={save} disabled={saving || !marks.trim()}>
              {saving ? <Loader2 aria-hidden className="animate-spin" /> : <Save aria-hidden />}{saving ? "Saving…" : marked ? "Save changes" : "Save and share"}
            </Button>
            <Button variant="outline" onClick={onClose} disabled={saving}>Cancel</Button>
          </div>
          <p className="text-sm text-muted-foreground">The student and their parents see the marks, feedback and corrected copy as soon as you save.</p>
        </div>
      </CardContent>
    </Card>
  );
};
