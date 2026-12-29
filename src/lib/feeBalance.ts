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
