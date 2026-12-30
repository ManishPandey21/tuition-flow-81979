import { supabase } from "@/integrations/supabase/client";
import { invokeFunction } from "@/lib/invokeFunction";

const escapeHtml = (value: string) =>
  value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/**
 * Emails every parent of a student and returns the addresses that were accepted.
 * Throws unless at least one message went out, so callers never report a message that was not sent.
 */
export const emailParents = async (studentId: string, subject: string, paragraphs: string[]) => {
  const { data: parents, error } = await supabase
    .from("parents").select("full_name, email, notification_email").eq("student_id", studentId);
  if (error) throw error;

  // Sign-in names made by the portal look like email addresses but have no inbox.
  const recipients = new Map<string, { email: string; name: string; type: "parent" }>();
  parents.forEach((parent) => {
    const address = (parent.notification_email || parent.email || "").trim();
    if (address && !/@locuslearningcentre\.com$/i.test(address)) {
      recipients.set(address.toLowerCase(), { email: address, name: parent.full_name, type: "parent" });
    }
  });
  if (recipients.size === 0) throw new Error("No parent email address is saved for this student.");

  const result = await invokeFunction("send-bulk-email", {
    recipientType: "single",
    recipientAudience: "parents",
    recipientFilter: { type: "single", studentId },
    recipients: [...recipients.values()],
    subject,
    body: ["Dear Parent,", ...paragraphs, "Locus Learning Centre"].map((text) => `<p>${escapeHtml(text)}</p>`).join(""),
  });
  if (!result?.sent) throw new Error("The email could not be sent. Check the email settings.");
  return { sent: result.sent as number, failed: (result.failed ?? 0) as number };
};
