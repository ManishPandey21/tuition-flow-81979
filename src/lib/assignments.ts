import { supabase } from "@/integrations/supabase/client";
import type { TablesInsert } from "@/integrations/supabase/types";
import { fileProblem, MAX_MB, withFileType } from "@/lib/studyFiles";

const files = () => supabase.storage.from("assignment-files");

export interface StoredFile { id: string; file_name: string; file_path: string }

/** Saves a homework file to the person's device under its own name. */
export const downloadAssignmentFile = async ({ file_path, file_name }: StoredFile) => {
  const { data, error } = await files().download(file_path);
  if (error) throw error;
  const url = URL.createObjectURL(data);
  const link = document.createElement("a");
  link.href = url;
  link.download = file_name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
};

/** Why a chosen corrected copy can't be used, or nothing when it can. */
export const correctedCopyProblem = (file: File) =>
  file.size > MAX_MB * 1024 * 1024 ? `${file.name} is larger than ${MAX_MB} MB.` : fileProblem(file) && `${file.name}: ${fileProblem(file)}`;

/** Adds one corrected copy. The family sees it once the marks are saved. */
export const addCorrectedCopy = async (assignmentId: string, submissionId: string, file: File) => {
  const file_path = `${assignmentId}/corrected/${submissionId}/${crypto.randomUUID()}.${file.name.split(".").pop()!.toLowerCase()}`;
  const typed = withFileType(file);
  const { error } = await files().upload(file_path, typed);
  if (error) throw new Error(`${file.name} could not be uploaded: ${error.message}`);
  // The protected trigger supplies student_id; callers cannot insert that column.
  const { error: rowError } = await supabase.from("submission_corrections")
    .insert({ submission_id: submissionId, file_name: file.name.slice(-255), file_path, file_size: file.size, file_type: typed.type } as TablesInsert<"submission_corrections">);
  if (rowError) {
    await files().remove([file_path]);
    throw new Error(`${file.name} could not be saved: ${rowError.message}`);
  }
};

/** The row goes first: without it nobody in the family can open the file, whatever happens next. */
const removeFile = async (table: "submission_corrections" | "assignment_attachments", file: StoredFile) => {
  const { error } = await supabase.from(table).delete().eq("id", file.id).select("id").single();
  if (error) throw error;
  await files().remove([file.file_path]);
};
export const removeCorrectedCopy = (file: StoredFile) => removeFile("submission_corrections", file);
export const removeQuestionFile = (file: StoredFile) => removeFile("assignment_attachments", file);

/** Why homework can't be published yet, or nothing when it can. */
export const publishProblem = (dueDate: string | Date) =>
  new Date(dueDate) <= new Date() ? "The due date has passed. Choose a later due date first." : "";

export const publishAssignment = async ({ id, due_date }: { id: string; due_date: string }) => {
  const problem = publishProblem(due_date);
  if (problem) throw new Error(problem);
  const { error } = await supabase.from("assignments").update({ status: "published" }).eq("id", id).eq("status", "draft").select("id").single();
  if (error) throw error;
};

/** "8 out of 10", or "8 marks" when the homework has no total. */
export const marksText = (marks: number, total: number | null | undefined) => total == null ? `${marks} marks` : `${marks} out of ${total}`;
