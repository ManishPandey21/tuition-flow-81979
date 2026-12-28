import { escapeHtml } from './emailSafety.ts';
import { getEmailConfiguration } from './messagingSettings.ts';

export const receiptHtml = (parentName: string, studentName: string, amount: string, paymentDate: string, paymentId: string): string => `
  <p>Hi ${escapeHtml(parentName)},</p>
  <p>We successfully received ${escapeHtml(amount)} for ${escapeHtml(studentName)} on ${escapeHtml(paymentDate)}.</p>
  <p><strong>Transaction ID:</strong> ${escapeHtml(paymentId)}</p>
  <p>You can download a detailed receipt anytime from the Locus Learning Centre parent portal.</p>
  <p>Thank you,<br/>The Locus Learning Centre Team</p>
`;

/** Emails the parent a receipt. Never throws: the payment is already recorded, so a mail problem must not undo the reply. */
export async function sendPaymentReceipt(client: any, studentId: string, paidAmount: number, paymentId: string): Promise<void> {
  try {
    const { apiKey, senderEmail, senderName } = await getEmailConfiguration();
    if (!apiKey) {
      console.warn('MAILEROO_API_KEY not configured; skipping payment confirmation email');
      return;
    }
    const { data: parent, error } = await client
      .from('parents')
      .select('email, full_name, students:students!parents_student_id_fkey(full_name)')
      .eq('student_id', studentId)
      .limit(1)
      .maybeSingle();
    if (error) {
      console.error('Failed to load parent profile for receipt email:', error);
      return;
    }
    if (!parent?.email) {
      console.warn('No parent email found for payment receipt notification');
      return;
    }
    const parentName = parent.full_name ?? 'Parent';
    const studentName = parent.students?.full_name ?? 'your child';
    const paymentDate = new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' });
    const amount = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(paidAmount);

    const formData = new FormData();
    formData.append('from', `${senderName} <${senderEmail}>`);
    formData.append('to', parent.email);
    formData.append('subject', `Payment received for ${studentName}`);
    formData.append('html', receiptHtml(parentName, studentName, amount, paymentDate, paymentId));
    formData.append('text', `Hi ${parentName},\n\nWe successfully received ${amount} for ${studentName} on ${paymentDate}.\nTransaction ID: ${paymentId}.\nYou can download a detailed receipt anytime from the Locus Learning Centre parent portal.\n\nThank you,\nThe Locus Learning Centre Team`);

    const response = await fetch('https://smtp.maileroo.com/send', { method: 'POST', headers: { 'X-API-Key': apiKey }, body: formData });
    if (!response.ok) console.error('Email provider rejected payment confirmation delivery');
    await response.body?.cancel();
  } catch (emailError) {
    console.error('Unexpected error sending payment confirmation email', emailError);
  }
}
