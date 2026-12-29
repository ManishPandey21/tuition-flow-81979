import type { Tables } from "@/integrations/supabase/types";
import { dateText } from "@/lib/feeDocuments";
import { printDocument } from "@/lib/printDocument";

export interface SubjectMark { subject: string; tests: number; percentage: number; grade: string }
interface AttendanceMark { attended: number; counted: number; percentage: number | null }
export type ReportCard = Tables<"report_cards"> & { students: { full_name: string; student_id: string | null; grade: string | null } | null };

export const REPORT_CARD_FIELDS = "*, students(full_name, student_id, grade)";
export const subjectMarks = (card: Pick<ReportCard, "subjects">) => card.subjects as unknown as SubjectMark[];
export const attendanceText = (card: Pick<ReportCard, "attendance">) => {
  const days = card.attendance as unknown as AttendanceMark | null;
  return days?.counted ? `${days.percentage}% (${days.attended} of ${days.counted} days)` : "Not recorded";
};
export const overallText = (card: Pick<ReportCard, "overall_percentage" | "overall_grade">) =>
  card.overall_percentage === null ? card.overall_grade ?? "No marked tests" : `${card.overall_percentage}%${card.overall_grade ? `, grade ${card.overall_grade}` : ""}`;

export const printReportCard = (institute: string, card: ReportCard) =>
  printDocument({
    title: `Report card, ${card.term}, ${card.students?.full_name ?? ""}`,
    institute,
    details: [
      ["Student", card.students?.full_name ?? ""],
      ["Student ID", card.students?.student_id ?? ""],
      ["Grade", card.students?.grade ?? ""],
      ["Term", `${card.term}, ${card.academic_year}`],
      ...(card.date_from && card.date_to ? [["Period", `${dateText(card.date_from)} to ${dateText(card.date_to)}`] as [string, string]] : []),
      ["Attendance", attendanceText(card)],
      ["Overall", overallText(card)],
    ],
    tables: [
      ...(subjectMarks(card).length ? [{
        heading: "Subjects",
        columns: ["Subject", "Tests", "Average", "Grade"],
        right: [1, 2],
        rows: subjectMarks(card).map((mark) => [mark.subject, mark.tests, `${mark.percentage}%`, mark.grade]),
      }] : []),
      ...([["Teacher's remarks", card.teacher_remarks], ["Principal's remarks", card.principal_remarks]] as const)
        .flatMap(([heading, text]) => (text ? [{ heading, columns: [], rows: [[text]] }] : [])),
    ],
    note: "The overall figure is the average of the subjects. Late counts as attended and excused days are left out.",
  });
