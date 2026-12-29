import { format } from "date-fns";
import { academicYear } from "@/lib/academicYear";

interface FeeWithPayments {
  final_amount: number | string | null;
  fee_payments?: { amount: number | string }[] | null;
}

const rupees = (value: number) => Math.round(value * 100) / 100;

/** What is still owed on one fee after recorded payments. */
export const unpaidBalance = (fee: FeeWithPayments) =>
  Math.max(0, rupees(Number(fee.final_amount) - (fee.fee_payments ?? []).reduce((sum, payment) => sum + Number(payment.amount), 0)));

/** Money received with one payment, late fee included. */
export const paymentTotal = (payment: { amount: number | string; late_fee?: number | string | null }) =>
  Number(payment.amount) + Number(payment.late_fee ?? 0);

export const rupeeText = (amount: number) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" }).format(amount);

/** Today's date in India as yyyy-MM-dd, wherever the browser is. */
const indiaDay = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" });
/** The day in India a saved time falls on, as yyyy-MM-dd text that can be compared with a date box. */
export const dayInIndia = (time: string) => indiaDay.format(new Date(time));
export const todayInIndia = () => indiaDay.format(new Date());

/** Owed after its due date. The due date itself is still on time. */
export const isOverdue = (fee: FeeWithPayments & { due_date: string }) => unpaidBalance(fee) > 0 && fee.due_date < todayInIndia();

/** The school year, April to March, that a yyyy-MM-dd date falls in. */
export const schoolYearOf = (date: string) => academicYear(new Date(`${date.slice(0, 10)}T12:00:00`));

const FREQUENCIES: Record<string, string> = { monthly: "Monthly", quarterly: "Quarterly", annual: "Yearly", one_time: "One time" };
export const frequencyName = (frequency: string | null) => (frequency ? FREQUENCIES[frequency] ?? frequency : "Whole plan");

/** How one charge is named to staff and families, such as "Class 10 plan, December 2026". */
export const chargeName = (fee: { billing_month: string | null; billing_frequency: string | null; fee_structures?: { name: string } | null }) => {
  const plan = fee.fee_structures?.name || "Fee";
  if (fee.billing_month) return `${plan}, ${format(new Date(`${fee.billing_month}T12:00:00`), "MMMM yyyy")}`;
  return fee.billing_frequency ? `${plan}, ${frequencyName(fee.billing_frequency).toLowerCase()}` : plan;
};

/** Totals over all of a student's fees. */
export const summariseFees = (fees: FeeWithPayments[]) => {
  const total = rupees(fees.reduce((sum, fee) => sum + Number(fee.final_amount), 0));
  const pending = rupees(fees.reduce((sum, fee) => sum + unpaidBalance(fee), 0));
  return { total, pending, status: fees.length === 0 ? "none" : pending > 0 ? "pending" : "paid" };
};

/** Portal-wide collection figures. A student who owes on several fees is one student with dues. */
export const summariseCollections = (fees: (FeeWithPayments & { student_id: string })[]) => {
  const { total, pending } = summariseFees(fees);
  return {
    billed: total,
    outstanding: pending,
    studentsWithDues: new Set(fees.filter((fee) => unpaidBalance(fee) > 0).map((fee) => fee.student_id)).size,
    /** Share of the money billed so far that has been paid, from 0 to 100. */
    collectionRate: total > 0 ? Math.round(((total - pending) / total) * 100) : 0,
  };
};
