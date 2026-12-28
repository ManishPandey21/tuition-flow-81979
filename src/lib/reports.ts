import { supabase } from "@/integrations/supabase/client";
import { rupeeText } from "@/lib/feeBalance";
import { dateText } from "@/lib/feeDocuments";
import { printDocument } from "@/lib/printDocument";
import { csvRow, downloadExcel } from "@/lib/safeSpreadsheet";

type Cell = string | number | null;
type Kind = "text" | "date" | "number" | "money" | "percent";
type Filter = "period" | "class" | "grade" | "subject";

export interface Report {
  columns: [label: string, kind: Kind][];
  rows: Cell[][];
  totals: Cell[] | null;
  from: string | null;
  to: string | null;
}

export interface ReportFilters {
  period: string;
  from?: string;
  to?: string;
  class_id?: string;
  grade?: string;
  subject?: string;
}

/** What can be asked for. The database function `run_report` holds the figures behind each one. */
export const REPORTS: { id: string; group: string; name: string; about: string; filters: Filter[] }[] = [
  { id: "fee_collection", group: "Fees", name: "Payments received", about: "Every payment and refund, with its receipt number", filters: ["period", "class", "grade"] },
  { id: "monthly_collection", group: "Fees", name: "Collection by month", about: "Money received and refunded each month", filters: ["period", "class", "grade"] },
  { id: "outstanding_fees", group: "Fees", name: "Fees owed", about: "Unpaid charges as of today. The period is when they fall due.", filters: ["period", "class", "grade"] },
  { id: "test_results", group: "Learning", name: "Test results", about: "Every final mark, online and offline", filters: ["period", "class", "grade", "subject"] },
  { id: "subject_averages", group: "Learning", name: "Averages by subject", about: "Average, highest and lowest score in each subject", filters: ["period", "class", "grade", "subject"] },
  { id: "attendance_summary", group: "Attendance", name: "Attendance by student", about: "Days present, late and absent. Late counts as attended; excused days are left out.", filters: ["period", "class", "grade"] },
  { id: "attendance_register", group: "Attendance", name: "Attendance register", about: "Every mark, day by day", filters: ["period", "class", "grade"] },
  { id: "students", group: "People", name: "Student list", about: "Contact details, classes and status. The period is when they joined.", filters: ["period", "class", "grade"] },
  { id: "classes", group: "People", name: "Class list", about: "Teacher and number of students in each class", filters: ["grade"] },
  { id: "teachers", group: "People", name: "Teacher list", about: "Contact details and classes", filters: [] },
];
export const reportNamed = (id: string) => REPORTS.find((report) => report.id === id);

export const PERIODS: Record<string, string> = {
  all: "All dates", today: "Today", yesterday: "Yesterday", last_7_days: "Last 7 days", this_month: "This month",
  last_month: "Last month", this_school_year: "This school year", last_school_year: "Last school year", custom: "Choose dates",
};

/** Keeps only the filters that the report uses, so an old choice never narrows another report unseen. */
export const usedFilters = (id: string, filters: ReportFilters): ReportFilters => {
  const allowed = reportNamed(id)?.filters ?? [];
  return {
    period: allowed.includes("period") ? filters.period : "all",
    ...(allowed.includes("period") && filters.period === "custom" ? { from: filters.from, to: filters.to } : {}),
    ...(allowed.includes("class") && filters.class_id ? { class_id: filters.class_id } : {}),
    ...(allowed.includes("grade") && filters.grade ? { grade: filters.grade } : {}),
    ...(allowed.includes("subject") && filters.subject ? { subject: filters.subject } : {}),
  };
};

export const loadReport = async (id: string, filters: ReportFilters): Promise<Report> => {
  const { data, error } = await supabase.rpc("run_report", { p_report: id, p_filters: { ...usedFilters(id, filters) } });
  if (error) throw error;
  return data as unknown as Report;
};

export const isNumeric = (kind: Kind) => kind === "number" || kind === "money" || kind === "percent";

export const cellText = (cell: Cell, kind: Kind) => {
  if (cell === null || cell === "") return "";
  if (kind === "money" && typeof cell === "number") return rupeeText(cell);
  if (kind === "percent" && typeof cell === "number") return `${cell}%`;
  // The totals row has its label in the first column, whatever that column holds.
  return kind === "date" && /^\d{4}-/.test(String(cell)) ? dateText(String(cell)) : String(cell);
};

export const periodText = ({ from, to }: Pick<Report, "from" | "to">) => {
  if (from && to) return from === to ? dateText(from) : `${dateText(from)} to ${dateText(to)}`;
  if (from) return `From ${dateText(from)}`;
  return to ? `Up to ${dateText(to)}` : "All dates";
};

const sheetRows = ({ columns, rows, totals }: Report) => [columns.map(([label]) => label), ...rows, ...(totals ? [totals] : [])];
const fileName = (title: string, { from, to }: Report) => [title, from, to].filter(Boolean).join(" ");

export const downloadReportExcel = (title: string, report: Report) => downloadExcel(sheetRows(report), `${fileName(title, report)}.xlsx`);

export const downloadReportCsv = (title: string, report: Report) => {
  // Negative amounts are numbers, not formulas, so they skip the guard for typed text.
  const lines = sheetRows(report).map((row) => row.map((cell) => (typeof cell === "number" ? String(cell) : csvRow([cell]))).join(","));
  // The byte order mark lets Excel read rupee signs and Hindi names correctly.
  const url = URL.createObjectURL(new Blob(["\ufeff" + lines.join("\r\n")], { type: "text/csv;charset=utf-8" }));
  const link = Object.assign(document.createElement("a"), { href: url, download: `${fileName(title, report)}.csv` });
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

export const printReport = (institute: string, title: string, details: [string, string][], report: Report) =>
  printDocument({
    title,
    institute,
    details,
    landscape: report.columns.length > 7,
    tables: [{
      columns: report.columns.map(([label]) => label),
      right: report.columns.flatMap(([, kind], index) => (isNumeric(kind) ? [index] : [])),
      rows: report.rows.map((row) => row.map((cell, index) => cellText(cell, report.columns[index][1]))),
      footer: report.totals?.map((cell, index) => cellText(cell, report.columns[index][1])),
    }],
  });
