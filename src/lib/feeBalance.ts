interface FeeWithPayments {
  final_amount: number | string | null;
  fee_payments?: { amount: number | string }[] | null;
}

const rupees = (value: number) => Math.round(value * 100) / 100;

/** What is still owed on one fee after recorded payments. */
export const unpaidBalance = (fee: FeeWithPayments) =>
  Math.max(0, rupees(Number(fee.final_amount) - (fee.fee_payments ?? []).reduce((sum, payment) => sum + Number(payment.amount), 0)));

/** Totals over all of a student's fees. */
export const summariseFees = (fees: FeeWithPayments[]) => {
  const total = rupees(fees.reduce((sum, fee) => sum + Number(fee.final_amount), 0));
  const pending = rupees(fees.reduce((sum, fee) => sum + unpaidBalance(fee), 0));
  return { total, pending, status: fees.length === 0 ? "none" : pending > 0 ? "pending" : "paid" };
};
