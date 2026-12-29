import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { invokeFunction } from "@/lib/invokeFunction";

export type DraftRequest =
  | { kind: "test" | "homework"; submissionId: string }
  | { kind: "remark"; cardId: string; notes?: string }
  | { kind: "summary"; studentId: string; from: string; to: string; notes?: string };

/** `check` means the teacher should look closely: the AI was unsure, or could not see everything. */
interface MarkDraft { reason: string; check: boolean }
export interface TestDraft { answers: (MarkDraft & { answerId: string; marks: number })[]; feedback: string }
export interface HomeworkDraft extends MarkDraft { marks: number | null; feedback: string }

/** Asks for a draft. Nothing is saved: the person has to use it and save it themselves. */
export const draftWithAi = <T>(request: DraftRequest): Promise<T> => invokeFunction("draft-with-ai", { ...request });

/** Whether an administrator has switched AI drafts on. Buttons stay hidden until then. */
export const useAiDraftsOn = () =>
  useQuery({
    queryKey: ["ai-settings"],
    queryFn: async () => {
      const { data, error } = await supabase.from("ai_settings").select("drafts_on").single();
      if (error) throw error;
      return data.drafts_on;
    },
  }).data ?? false;
