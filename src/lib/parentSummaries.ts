import { dateText } from "@/lib/feeDocuments";

/** What `progress_facts` returns. `before` is the average over the same number of days just before. */
export interface ProgressFacts {
  subjects: { subject: string; tests: number; percentage: number; before: number | null }[];
  attendance: { attended: number; late: number; counted: number };
  homework: { due: number; handed_in: number; late: number };
}

export const periodText = (summary: { date_from: string; date_to: string }) => `${dateText(summary.date_from)} to ${dateText(summary.date_to)}`;
