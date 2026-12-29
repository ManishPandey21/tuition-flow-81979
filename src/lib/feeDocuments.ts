import { printDocument } from "@/lib/printDocument";
import { rupeeText, unpaidBalance } from "@/lib/feeBalance";

interface Payment {
  receipt_number: string;
  amount: number;
  payment_date: string;
  payment_method: string | null;
  transaction_id: string | null;
}

interface Charge {
  name: string;
  due_date: string;
  total_amount: number;
  discount_amount: number | null;
  late_fee_amount: number;
  final_amount: number;
  payments: { amount: number }[];
}

const METHODS: Record<string, string> = {
  cash: "Cash", check: "Cheque", bank_transfer: "Bank transfer", upi: "UPI", card: "Card", razorpay: "Online (Razorpay)", refund: "Refund",
};
export const paymentMethodName = (method: string | null) => (method ? METHODS[method] ?? method.replace(/_/g, " ") : "Not recorded");

/** A calendar date in India, from a date or a moment. */
export const dateText = (value: string) =>
  new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric" })
    .format(new Date(value.length === 10 ? `${value}T12:00:00+05:30` : value));

const NOTE = "This receipt was made by the centre's portal and needs no signature.";

export const printReceipt = (institute: string, student: string, feeName: string, payment: Payment) =>
  printDocument({
    title: `${payment.amount < 0 ? "Refund" : "Receipt"} ${payment.receipt_number.replace(/\//g, "-")}`,
    institute,
    details: [
      [payment.amount < 0 ? "Refund number" : "Receipt number", payment.receipt_number],
      ["Date", dateText(payment.payment_date)],
      ["Student", student],
      ["Fee", feeName],
      [payment.amount < 0 ? "Amount returned" : "Amount received", rupeeText(Math.abs(payment.amount))],
      ["Paid by", paymentMethodName(payment.payment_method)],
      ...(payment.transaction_id ? [["Reference", payment.transaction_id] as [string, string]] : []),
    ],
    note: NOTE,
  });

/** Everything charged and paid for one child in one school year. Charges belong to the year they fall due in. */
export const printStatement = (institute: string, student: string, year: string, charges: Charge[], payments: Payment[]) => {
  const billed = charges.reduce((sum, charge) => sum + charge.final_amount, 0);
  const paid = payments.reduce((sum, payment) => sum + payment.amount, 0);
  const owed = charges.reduce((sum, charge) => sum + unpaidBalance({ final_amount: charge.final_amount, fee_payments: charge.payments }), 0);
  printDocument({
    title: `Fee statement ${year}`,
    institute,
    details: [["Student", student], ["School year", `April to March, ${year}`], ["Printed on", dateText(new Date().toISOString())]],
    tables: [
      {
        heading: "Charges",
        columns: ["Fee", "Due", "Amount", "Discount", "Late fee", "Total", "Still to pay"],
        right: [2, 3, 4, 5, 6],
        rows: charges.map((charge) => [
          charge.name, dateText(charge.due_date), rupeeText(charge.total_amount), rupeeText(charge.discount_amount ?? 0),
          rupeeText(charge.late_fee_amount), rupeeText(charge.final_amount),
          rupeeText(unpaidBalance({ final_amount: charge.final_amount, fee_payments: charge.payments })),
        ]),
        footer: ["Total", "", "", "", "", rupeeText(billed), rupeeText(owed)],
      },
      {
        heading: "Payments and refunds",
        columns: ["Receipt", "Date", "Method", "Amount"],
        right: [3],
        rows: payments.map((payment) => [payment.receipt_number, dateText(payment.payment_date), paymentMethodName(payment.payment_method), rupeeText(payment.amount)]),
        footer: ["Total", "", "", rupeeText(paid)],
      },
    ],
    note: "A payment is listed in the year it was made, so it can belong to a charge from another year.",
  });
};
