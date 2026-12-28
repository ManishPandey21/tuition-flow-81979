import { supabase } from "@/integrations/supabase/client";
import { allRows } from "@/lib/allRows";

export interface MarkedResult {
  id: string;
  testId: string;
  studentId: string;
  studentName: string;
  studentCode: string;
  title: string;
  subject: string;
  topic: string;
  classId: string | null;
  date: string;
  obtained: number;
  total: number;
  percentage: number;
  grade: string;
}

const DETAILS = "*, tests(title, subject, topic, class_id), students(full_name, student_id)";

/**
 * Every final result, online and offline, oldest first. This is the one definition of a result that counts:
 * an online test still waiting for a teacher ("submitted") is left out until it is marked ("graded").
 * Row access rules decide whose results the signed-in person gets.
 */
export const loadMarkedResults = async ({ studentIds }: { studentIds?: string[] } = {}): Promise<MarkedResult[]> => {
  if (studentIds?.length === 0) return [];
  const [online, offline] = await Promise.all([
    allRows((from, to) => {
      let query = supabase.from("test_submissions").select(DETAILS).eq("status", "graded").not("obtained_marks", "is", null);
      if (studentIds) query = query.in("student_id", studentIds);
      return query.order("id").range(from, to);
    }),
    allRows((from, to) => {
      let query = supabase.from("offline_test_scores").select(DETAILS);
      if (studentIds) query = query.in("student_id", studentIds);
      return query.order("id").range(from, to);
    }),
  ]);
  const shape = (row: (typeof online)[number] | (typeof offline)[number], date: string): MarkedResult => ({
    id: row.id,
    testId: row.test_id,
    studentId: row.student_id,
    studentName: row.students?.full_name ?? "",
    studentCode: row.students?.student_id ?? "",
    title: row.tests?.title ?? "Test",
    subject: row.tests?.subject ?? "Other",
    topic: row.tests?.topic ?? "",
    classId: row.tests?.class_id ?? null,
    date,
    obtained: Number(row.obtained_marks),
    total: Number(row.total_marks),
    percentage: Number(row.percentage ?? 0),
    grade: row.grade ?? "",
  });
  return [
    ...online.map((row) => shape(row, row.submitted_at ?? row.created_at)),
    ...offline.map((row) => shape(row, row.created_at)),
  ].sort((a, b) => a.date.localeCompare(b.date));
};

export const average = (values: number[]) =>
  values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0;

export const averageBySubject = (results: MarkedResult[]) => {
  const subjects = new Map<string, number[]>();
  results.forEach(({ subject, percentage }) => subjects.set(subject, [...(subjects.get(subject) ?? []), percentage]));
  return Array.from(subjects, ([subject, scores]) => ({ subject, average: Math.round(average(scores) * 10) / 10, count: scores.length }));
};

export const letterGrade = (percentage: number) => {
  if (percentage >= 90) return "A+";
  if (percentage >= 80) return "A";
  if (percentage >= 70) return "B+";
  if (percentage >= 60) return "B";
  if (percentage >= 50) return "C";
  if (percentage >= 40) return "D";
  return "F";
};

export const marksInRange = (marks: number, maximum: number | null | undefined) =>
  Number.isFinite(marks) && marks >= 0 && (maximum == null || marks <= maximum);
