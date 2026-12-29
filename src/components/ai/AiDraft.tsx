import { useState, type ReactNode } from "react";
import { Loader2, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { draftWithAi, useAiDraftsOn, type DraftRequest } from "@/lib/aiDrafts";

export const AiDraftButton = ({ label, disabled, onDraft }: { label: string; disabled?: boolean; onDraft: () => Promise<void> }) => {
  const [writing, setWriting] = useState(false);
  const [problem, setProblem] = useState("");
  const start = async () => {
    setWriting(true);
    setProblem("");
    try {
      await onDraft();
    } catch (error) {
      setProblem((error as Error).message || "The draft could not be written. Please try again.");
    } finally {
      setWriting(false);
    }
  };
  return (
    <div className="space-y-2">
      <Button type="button" variant="outline" disabled={disabled || writing} onClick={start}>
        {writing ? <Loader2 aria-hidden className="mr-2 h-4 w-4 animate-spin" /> : <Sparkles aria-hidden className="mr-2 h-4 w-4" />}
        {writing ? "Writing a draft…" : label}
      </Button>
      {problem && <p role="alert" className="text-sm text-destructive">{problem}</p>}
    </div>
  );
};

interface SuggestionProps { title: string; check?: boolean; useLabel: string; onUse: () => void; onDismiss: () => void; children: ReactNode }

/** One AI suggestion. It changes nothing until the person presses the use button. */
export const AiSuggestion = ({ title, check, useLabel, onUse, onDismiss, children }: SuggestionProps) => (
  <section aria-label={title} className="space-y-3 rounded-lg border border-primary/30 bg-muted p-4">
    <p className="flex items-center gap-2 text-sm font-semibold"><Sparkles aria-hidden className="h-4 w-4 shrink-0" />{title}</p>
    {check && <p className="text-sm font-medium">Look closely: the AI was unsure or could not see everything.</p>}
    <p className="whitespace-pre-line text-sm">{children}</p>
    <div className="flex flex-wrap gap-2">
      <Button type="button" size="sm" onClick={onUse}>{useLabel}</Button>
      <Button type="button" size="sm" variant="ghost" onClick={onDismiss}>Dismiss</Button>
    </div>
  </section>
);

type TextRequest = Extract<DraftRequest, { kind: "remark" | "summary" }>;

/** Drafts a piece of writing from saved figures and the teacher's own points. */
export const AiTextDraft = ({ request, current, onUse, what, disabled }: { request: TextRequest; current: string; onUse: (text: string) => void; what: string; disabled?: boolean }) => {
  const on = useAiDraftsOn();
  const [notes, setNotes] = useState("");
  const [draft, setDraft] = useState("");
  if (!on) return null;
  return (
    <div className="space-y-3">
      <div className="space-y-2">
        <Label htmlFor="ai-notes">Points for the AI draft (optional)</Label>
        <Textarea id="ai-notes" rows={2} maxLength={600} value={notes} placeholder="For example: asks good questions, rushes the last page" onChange={(event) => setNotes(event.target.value)} />
        <p className="text-xs text-muted-foreground">These points are sent to the AI service. Leave out health and family matters.</p>
      </div>
      <AiDraftButton label={draft ? "Write another draft" : "Write a draft"} disabled={disabled} onDraft={async () => {
        setDraft((await draftWithAi<{ text: string }>({ ...request, notes })).text);
      }} />
      {draft && (
        <AiSuggestion title={`Draft of the ${what}`} useLabel={current.trim() ? "Replace my text with this draft" : "Use this draft"} onUse={() => { onUse(draft); setDraft(""); }} onDismiss={() => setDraft("")}>
          {draft}
        </AiSuggestion>
      )}
    </div>
  );
};
