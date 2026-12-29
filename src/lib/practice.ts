import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";

/** Levels are worked out in the database by `topic_levels`; this only names them. */
export const LEVELS: Record<string, { label: string; badge: string; bar: string }> = {
  needs_work: { label: "Needs work", badge: "bg-orange-700 hover:bg-orange-700", bar: "bg-orange-700" },
  getting_there: { label: "Getting there", badge: "bg-blue-700 hover:bg-blue-700", bar: "bg-blue-700" },
  strong: { label: "Strong", badge: "bg-green-700 hover:bg-green-700", bar: "bg-green-700" },
  too_little: { label: "Too early to say", badge: "", bar: "bg-muted-foreground" },
  not_started: { label: "Not started", badge: "", bar: "bg-muted-foreground" },
};
export const PROGRESS_RULE =
  "Based on about the last 20 questions of each topic, from tests and practice. 80% or more is strong; under 60% needs work.";

export type Topic = Database["public"]["Functions"]["topic_progress"]["Returns"][number];

export interface Solution {
  selected: string | null;
  is_correct: boolean;
  correct: string[] | null;
  explanation: string | null;
  answer_image_url: string | null;
}
export interface PracticeQuestion extends Partial<Solution> {
  id: string;
  topic: string;
  text: string;
  type: "mcq" | "true_false";
  choices: string[];
  image_url: string | null;
  answered: boolean;
}
export interface Practice {
  subject: string;
  topic: string | null;
  questions: PracticeQuestion[];
}

export const loadTopics = async (studentId: string) => {
  const { data, error } = await supabase.rpc("topic_progress", { p_student: studentId });
  if (error) throw error;
  return data;
};

export const loadPractice = async (id: string) => {
  const { data, error } = await supabase.rpc("get_practice", { p_session: id });
  if (error) throw error;
  return data as unknown as Practice;
};

export const answerPractice = async (session: string, question: string, selected?: string) => {
  const { data, error } = await supabase.rpc("answer_practice", { p_session: session, p_question: question, p_selected: selected });
  if (error) throw error;
  return data as unknown as Solution;
};

export const startPractice = async (choice: { subject: string; topic?: string; count?: number } | { again: string }) => {
  const { data, error } = await supabase.rpc("start_practice", "again" in choice
    ? { p_subject: "", p_again: choice.again }
    : { p_subject: choice.subject, p_topic: choice.topic, p_count: choice.count });
  if (error) throw error;
  return data;
};

export interface ClassTopic {
  subject: string;
  topic: string;
  average: number | null;
  students: { id: string; name: string; level: string; percentage: number }[];
}

export const loadClassTopics = async (classId: string) => {
  const { data, error } = await supabase.rpc("class_topics", { p_class: classId });
  if (error) throw error;
  return data as unknown as { students: number; topics: ClassTopic[] };
};
