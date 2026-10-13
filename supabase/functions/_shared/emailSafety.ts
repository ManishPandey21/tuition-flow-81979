// Encode dynamic text, including attribute values, before email interpolation.
export const escapeHtml = (value: unknown): string => String(value ?? "")
  .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
  .replace(/"/g, "&quot;").replace(/'/g, "&#39;");

export const safeEmailUrl = (value: string): string => {
  const url = new URL(value);
  if (url.protocol !== "https:") throw new Error("Invalid email link");
  return escapeHtml(url.href);
};