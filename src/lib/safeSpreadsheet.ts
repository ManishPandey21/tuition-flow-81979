import { toast } from "sonner";

export const csvCell = (value: unknown): string => {
  let text = String(value ?? "");
  if (/^[\s\u0000-\u001f]*[=+@-]/.test(text)) text = "'" + text;
  return '"' + text.replace(/"/g, '""') + '"';
};

export const csvRow = (values: unknown[]): string => values.map(csvCell).join(",");

export const downloadExcel = async (rows: unknown[][], filename: string): Promise<void> => {
  const XLSX = await import("xlsx").catch((error) => {
    toast.error("The file couldn't be created. Check your connection and try again.");
    throw error;
  });
  // String cells have an explicit string type, never a formula field.
  const sheet = XLSX.utils.aoa_to_sheet(rows.map(row => row.map(value =>
    typeof value === "number" && Number.isFinite(value) ? value : String(value ?? "")
  )));
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, sheet, "Report");
  XLSX.writeFile(book, filename.replace(/\.csv$/i, ".xlsx"));
};