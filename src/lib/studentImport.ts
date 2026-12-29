import { z } from "zod";
import { BOARDS, GRADES } from "@/lib/curriculum";
import type { NewStudent } from "@/lib/registerStudent";

export const IMPORT_COLUMNS = [
  "full_name", "email", "phone", "date_of_birth", "address", "grade", "board", "subjects", "parent_name", "parent_email", "parent_phone",
];

/** Reads CSV text, including quoted cells that hold commas, quotes or line breaks. */
export const parseCsv = (text: string): string[][] => {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  const endRow = () => {
    row.push(cell.trim());
    if (row.some(Boolean)) rows.push(row);
    row = [];
    cell = "";
  };
  const source = text.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  for (let index = 0; index < source.length; index++) {
    const letter = source[index];
    if (quoted) {
      if (letter !== '"') cell += letter;
      else if (source[index + 1] === '"') { cell += '"'; index++; }
      else quoted = false;
    } else if (letter === '"' && !cell.trim()) { quoted = true; cell = ""; }
    else if (letter === ",") { row.push(cell.trim()); cell = ""; }
    else if (letter === "\n") endRow();
    else cell += letter;
  }
  endRow();
  return rows;
};

/** Accepts 15/08/2011, 15-08-2011 and 2011-08-15, and returns yyyy-MM-dd. Days come before months, as written in India. */
export const parseDate = (text: string): string | null => {
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(text);
  const indian = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(text);
  const [year, month, day] = iso ? [iso[1], iso[2], iso[3]] : indian ? [indian[3], indian[2], indian[1]] : [];
  if (!year) return null;
  const date = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)));
  if (date.getUTCMonth() !== Number(month) - 1 || date.getUTCDate() !== Number(day) || date > new Date()) return null;
  return date.toISOString().slice(0, 10);
};

const phone = (whose: string) => z.string().refine((value) => /^\+?[\d\s-]{10,20}$/.test(value) && value.replace(/\D/g, "").length >= 10, `${whose} must have at least 10 digits`);

const rowSchema = z.object({
  full_name: z.string().min(2, "full_name is missing").max(100, "full_name is too long"),
  email: z.email("email is not valid"),
  phone: phone("phone"),
  date_of_birth: z.string().transform((value, context) => {
    const date = parseDate(value);
    if (!date) context.addIssue({ code: "custom", message: "date_of_birth must be a past date like 15/08/2011" });
    return date ?? "";
  }),
  address: z.string().min(5, "address is missing").max(500, "address is too long"),
  grade: z.string().transform((value) => value.replace(/^(class|grade)\s*/i, "")).pipe(z.enum(GRADES as [string, ...string[]], "grade must be 1 to 12")),
  board: z.string().transform((value) => value.toUpperCase()).pipe(z.enum(BOARDS as [string, ...string[]], `board must be ${BOARDS.join(", ")}`)),
  subjects: z.string().transform((value) => value.split(/[,;]/).map((subject) => subject.trim()).filter(Boolean)).pipe(z.array(z.string()).min(1, "subjects is missing")),
  parent_name: z.string().min(2, "parent_name is missing").max(100, "parent_name is too long"),
  parent_email: z.email("parent_email is not valid"),
  parent_phone: phone("parent_phone"),
});

export interface ImportPlan {
  ready: { line: number; student: NewStudent }[];
  problems: { line: number; name: string; message: string }[];
}

/** Checks a whole file before anything is saved. `line` is the row number a spreadsheet shows. */
export const planImport = (text: string): ImportPlan => {
  const [header, ...rows] = parseCsv(text);
  if (!header || !rows.length) throw new Error("The file has no student rows");
  const names = header.map((name) => name.toLowerCase().replace(/\s+/g, "_"));
  const missing = IMPORT_COLUMNS.filter((column) => !names.includes(column));
  if (missing.length) throw new Error(`These columns are missing: ${missing.join(", ")}. Download the template to see all of them.`);

  const plan: ImportPlan = { ready: [], problems: [] };
  const seen = new Set<string>();
  rows.forEach((cells, index) => {
    const line = index + 2;
    const values = Object.fromEntries(names.map((name, column) => [name, cells[column] ?? ""]));
    const checked = rowSchema.safeParse(values);
    const refuse = (message: string) => plan.problems.push({ line, name: values.full_name || "No name", message });
    if (cells.length > names.length) return refuse("This row has more cells than the header. Put quotes around text that holds a comma");
    if (!checked.success) return refuse(checked.error.issues.map((issue) => issue.message).join(", "));
    const row = checked.data;
    if (seen.has(row.email.toLowerCase())) return refuse(`${row.email} appears twice in this file`);
    seen.add(row.email.toLowerCase());
    plan.ready.push({
      line,
      student: {
        fullName: row.full_name, email: row.email, phone: row.phone, dateOfBirth: row.date_of_birth, address: row.address,
        grade: row.grade, board: row.board, subjects: row.subjects,
        parentName: row.parent_name, parentEmail: row.parent_email, parentPhone: row.parent_phone, parentWhatsapp: row.parent_phone,
      },
    });
  });
  return plan;
};
