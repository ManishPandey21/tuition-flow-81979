import type { Tables } from "@/integrations/supabase/types";

export type Activity = Tables<"audit_logs">;

/** What each logged table is called, and the group it is filtered under. */
const RECORDS: Record<string, { one: string; many: string; group: string }> = {
  fee_payments: { one: "a payment", many: "payments", group: "Fees" },
  student_fees: { one: "a charge", many: "charges", group: "Fees" },
  payment_refunds: { one: "a refund", many: "refunds", group: "Fees" },
  fee_structures: { one: "a fee plan", many: "fee plans", group: "Fees" },
  fee_structure_items: { one: "a fee plan item", many: "fee plan items", group: "Fees" },
  fee_discounts: { one: "a discount", many: "discounts", group: "Fees" },
  student_discounts: { one: "a student's discount", many: "students' discounts", group: "Fees" },
  late_fee_config: { one: "a late fee rule", many: "late fee rules", group: "Fees" },
  students: { one: "a student", many: "students", group: "Students" },
  student: { one: "a student", many: "students", group: "Students" },
  parents: { one: "a parent", many: "parents", group: "Students" },
  student_health: { one: "health details", many: "students' health details", group: "Students" },
  student_follow_ups: { one: "a follow-up note", many: "follow-up notes", group: "Students" },
  emergency_contacts: { one: "an emergency contact", many: "emergency contacts", group: "Students" },
  student_registrations: { one: "a registration", many: "registrations", group: "Students" },
  student_registration: { one: "a registration", many: "registrations", group: "Students" },
  classes: { one: "a class", many: "classes", group: "Classes" },
  student_classes: { one: "a class place", many: "class places", group: "Classes" },
  class_changes: { one: "a class move or cancellation", many: "class moves or cancellations", group: "Classes" },
  attendance_records: { one: "attendance", many: "attendance records", group: "Classes" },
  school_events: { one: "an event", many: "events", group: "Classes" },
  announcements: { one: "an announcement", many: "announcements", group: "Classes" },
  library_items: { one: "study material", many: "study materials", group: "Classes" },
  doubts: { one: "a doubt", many: "doubts", group: "Classes" },
  tests: { one: "a test", many: "tests", group: "Marks" },
  test_submissions: { one: "test marks", many: "test marks", group: "Marks" },
  offline_test_scores: { one: "a paper test score", many: "paper test scores", group: "Marks" },
  assignments: { one: "homework", many: "pieces of homework", group: "Marks" },
  assignment_submissions: { one: "homework marks", many: "homework marks", group: "Marks" },
  submission_corrections: { one: "a corrected copy of homework", many: "corrected copies of homework", group: "Marks" },
  report_cards: { one: "a report card", many: "report cards", group: "Marks" },
  parent_summaries: { one: "a parent summary", many: "parent summaries", group: "Marks" },
  staff_members: { one: "a staff account", many: "staff accounts", group: "Accounts" },
  teachers: { one: "a teacher", many: "teachers", group: "Accounts" },
  user_roles: { one: "account access", many: "accounts' access", group: "Accounts" },
  authentication: { one: "a sign-in", many: "sign-ins", group: "Accounts" },
  ai_settings: { one: "the AI drafts switch", many: "AI drafts switches", group: "Accounts" },
  settings: { one: "the centre's settings", many: "settings", group: "Accounts" },
};

export const ACTIVITY_GROUPS = ["Fees", "Students", "Classes", "Marks", "Accounts"];
export const recordsInGroup = (group: string) => Object.keys(RECORDS).filter((name) => RECORDS[name].group === group);

const VERBS: Record<string, string> = { added: "Added", changed: "Changed", removed: "Deleted" };
const words = (name: string) => { const text = name.replace(/_/g, " "); return text.charAt(0).toUpperCase() + text.slice(1); };

/** One line saying what happened, such as "Added a payment". Entries written by server functions carry their own words. */
export const activityTitle = ({ action, entity_type, row_count, changes }: Activity) => {
  const record = RECORDS[entity_type ?? ""];
  if (!VERBS[action] || !record) return words(action);
  const status = (changes as Changes | null)?.approval_status?.to;
  if (entity_type === "student_registrations" && (status === "approved" || status === "rejected")) return `${words(status)} a registration`;
  if (entity_type === "report_cards" && (changes as Changes | null)?.published_at) return (changes as Changes).published_at.to ? "Published a report card" : "Took back a report card";
  return `${VERBS[action]} ${row_count > 1 ? `${row_count} ${record.many}` : record.one}`;
};

export const activitySubject = ({ subject, row_count }: Activity) => {
  if (!subject) return "";
  const named = subject.split(", ").length;
  return row_count > named && row_count > 1 ? `${subject} and others` : subject;
};

type Changes = Record<string, { from?: unknown; to?: unknown; hidden?: boolean }>;
const MONEY = ["amount", "total_amount", "discount_amount", "final_amount", "late_fee_amount", "monthly_fee"];
const LABELS: Record<string, string> = { phone: "Phone", grade: "Grade", is_active: "Switched on", drafts_on: "Switched on", permissions: "Areas", enrollment_status: "Enrolment", late_fee: "Late fee", obtained_marks: "Marks", marks_obtained: "Marks" };

const show = (name: string, value: unknown): string => {
  if (value === undefined || value === null || value === "") return "empty";
  if (typeof value === "boolean") return value ? "yes" : "no";
  if (Array.isArray(value)) return value.length ? value.map((entry) => show(name, entry)).join(", ") : "none";
  if (typeof value === "object") return "details";
  if (MONEY.includes(name)) return `₹${Number(value).toLocaleString("en-IN")}`;
  const text = String(value);
  if (/^\d{4}-\d\d-\d\dT/.test(text)) return new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" }).format(new Date(text));
  return text.length > 120 ? `${text.slice(0, 120)}…` : text;
};

/** The fields behind an entry, leaving out internal references that mean nothing to a reader. */
export const activityDetails = ({ action, changes }: Activity) =>
  Object.entries((changes ?? {}) as Changes)
    .filter(([name]) => !/_(id|by)$/.test(name) || name === "transaction_id")
    .map(([name, change]) => ({
      label: LABELS[name] ?? words(name),
      text: change.hidden ? "changed (private, not shown)"
        : action === "changed" ? `${show(name, change.from)} → ${show(name, change.to)}`
        : show(name, action === "removed" ? change.from : change.to),
    }));
