import { supabase } from "@/integrations/supabase/client";

declare global {
  interface Window {
    Razorpay: any;
  }
}

let script: Promise<void> | null = null;

const loadCheckout = () => {
  if (window.Razorpay) return Promise.resolve();
  script ??= new Promise<void>((resolve, reject) => {
    const element = document.createElement("script");
    element.src = "https://checkout.razorpay.com/v1/checkout.js";
    element.async = true;
    element.onload = () => resolve();
    element.onerror = () => {
      element.remove();
      script = null;
      reject(new Error("The payment window could not load. Check your connection and try again."));
    };
    document.body.appendChild(element);
  });
  return script;
};

/** Calls a server function and surfaces its own message instead of "non-2xx status code". */
const invoke = async (name: string, body: Record<string, unknown>) => {
  const { data, error } = await supabase.functions.invoke(name, { body });
  if (error) {
    const details = await (error as { context?: Response }).context?.json?.().catch(() => null);
    throw new Error(details?.error || error.message);
  }
  return data;
};

interface FeeCheckout {
  studentId: string;
  studentFeeId: string;
  email: string;
  contact: string;
  description: string;
  name?: string;
}

/**
 * Charges a fee's whole unpaid balance; the server works out the amount.
 * Resolves to true once the payment is recorded, or false if the payer closes the window.
 */
export const payFeeOnline = async ({ studentId, studentFeeId, email, contact, description, name }: FeeCheckout): Promise<boolean> => {
  await loadCheckout();
  const order = await invoke("create-razorpay-order", { studentId, studentFeeId, email, contact: contact.replace(/[\s-]/g, "") });

  return new Promise<boolean>((resolve, reject) => {
    new window.Razorpay({
      key: order.keyId,
      amount: order.amount,
      currency: order.currency,
      name: "Locus Learning Centre",
      description,
      order_id: order.orderId,
      prefill: { name, email, contact },
      theme: { color: "#11305F" },
      handler: (response: any) => {
        invoke("verify-razorpay-payment", {
          razorpayOrderId: response.razorpay_order_id,
          razorpayPaymentId: response.razorpay_payment_id,
          razorpaySignature: response.razorpay_signature,
          transactionId: order.transactionId,
        }).then(
          () => resolve(true),
          () => reject(new Error(`We could not confirm the payment yet. If money left your account, contact the centre with payment ID ${response.razorpay_payment_id} before paying again.`)),
        );
      },
      modal: { ondismiss: () => resolve(false) },
    }).open();
  });
};
