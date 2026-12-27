import { escapeHtml } from '../_shared/emailSafety.ts';

export const receiptHtml = (parentName: string, studentName: string, amount: string, paymentDate: string, paymentId: string): string => `
  <p>Hi ${escapeHtml(parentName)},</p>
  <p>We successfully received ${escapeHtml(amount)} for ${escapeHtml(studentName)} on ${escapeHtml(paymentDate)}.</p>
  <p><strong>Transaction ID:</strong> ${escapeHtml(paymentId)}</p>
  <p>You can download a detailed receipt anytime from the Locus Learning Centre parent portal.</p>
  <p>Thank you,<br/>The Locus Learning Centre Team</p>
`;