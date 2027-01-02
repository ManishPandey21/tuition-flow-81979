import { supabase } from "@/integrations/supabase/client";

const BUCKET = "study-files";
export const MAX_MB = 20;
const OFFICE = "application/vnd.openxmlformats-officedocument.";
/** The storage bucket accepts the same types and size. */
const TYPES: Record<string, string> = {
  pdf: "application/pdf", jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp",
  doc: "application/msword", docx: `${OFFICE}wordprocessingml.document`, ppt: "application/vnd.ms-powerpoint", pptx: `${OFFICE}presentationml.presentation`,
  xls: "application/vnd.ms-excel", xlsx: `${OFFICE}spreadsheetml.sheet`,
};
const PICTURES = ["jpg", "jpeg", "png", "webp"];
const extension = (name: string) => name.split(".").pop()?.toLowerCase() ?? "";
const list = (extensions: string[]) => extensions.map((entry) => `.${entry}`).join(",");

export const ANY_STUDY_FILE = list(Object.keys(TYPES));
export const PICTURE_OR_PDF = list([...PICTURES, "pdf"]);
export const isPicture = (name: string) => PICTURES.includes(extension(name));

/** Why a chosen file can't be used, or nothing when it can. */
export const fileProblem = (file: File, accept = ANY_STUDY_FILE) => {
  if (!accept.split(",").includes(`.${extension(file.name)}`)) {
    return accept === PICTURE_OR_PDF ? "Choose a photo (JPG, PNG or WebP) or a PDF." : "Choose a PDF, a picture, or a Word, PowerPoint or Excel file.";
  }
  if (file.size > MAX_MB * 1024 * 1024) return `This file is larger than ${MAX_MB} MB. Make it smaller, or share it as a link.`;
  return "";
};

/** The file with its type filled in, because some computers don't tell the browser what a Word or PowerPoint file is. */
export const withFileType = (file: File) => new File([file], file.name, { type: TYPES[extension(file.name)] });

/** Uploads a file, then saves the row that uses it. If the row can't be saved, the file is taken away again. */
export const saveWithFile = async <T>(file: File | undefined, save: (saved: { file_path: string; file_name: string } | undefined) => Promise<T>): Promise<T> => {
  if (!file) return save(undefined);
  const file_path = `${crypto.randomUUID()}.${extension(file.name)}`;
  const { error } = await supabase.storage.from(BUCKET).upload(file_path, withFileType(file));
  if (error) throw new Error(`The file could not be uploaded: ${error.message}`);
  try {
    return await save({ file_path, file_name: file.name.slice(-255) });
  } catch (problem) {
    await supabase.storage.from(BUCKET).remove([file_path]);
    throw problem;
  }
};

/** Files go before their rows, because the row is what lets a teacher remove someone else's file. */
export const removeStudyFiles = async (paths: (string | null)[]) => {
  const files = paths.filter((path): path is string => Boolean(path));
  if (!files.length) return;
  const { error } = await supabase.storage.from(BUCKET).remove(files);
  if (error) throw error;
};

export const studyFileUrl = async (path: string) => {
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(path, 300);
  if (error) throw error;
  return data.signedUrl;
};

/** Opens a file in a new tab. The tab opens before the address is known, because browsers block tabs that open later. */
export const openStudyFile = async (path: string) => {
  const tab = window.open("", "_blank");
  if (tab) tab.opener = null;
  try {
    const url = await studyFileUrl(path);
    if (tab) tab.location.href = url;
    else window.location.assign(url);
  } catch (error) {
    tab?.close();
    throw error;
  }
};
