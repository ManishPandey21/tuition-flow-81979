import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export interface Warning {
  studentId: string;
  name: string;
  code: string | null;
  grade: string | null;
  classes: string | null;
  /** Two or more signs together. */
  urgent: boolean;
  signs: { sign: string; detail: string }[];
  /** Followed up in the last 14 days, with no new sign since. */
  handled: boolean;
  followUp: { note: string; at: string; by: string } | null;
}

export const SIGN_NAMES: Record<string, string> = { attendance: "Attendance", marks: "Marks", homework: "Homework" };

/** The rules are in the database function `warning_signs`. Staff see only the students they may see. */
export const useEarlyWarnings = () =>
  useQuery({
    queryKey: ["early-warnings"],
    queryFn: async (): Promise<Warning[]> => {
      const { data, error } = await supabase.rpc("early_warnings");
      if (error) throw error;
      return data.map((row) => ({
        studentId: row.student_id, name: row.full_name, code: row.student_code, grade: row.grade, classes: row.classes, urgent: row.level === "act",
        signs: row.signs as unknown as Warning["signs"], handled: row.handled, followUp: row.follow_up as unknown as Warning["followUp"],
      }));
    },
  });
