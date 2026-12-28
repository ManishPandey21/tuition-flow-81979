import { useState, useEffect } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { supabase } from "@/integrations/supabase/client";
import { invokeFunction } from "@/lib/invokeFunction";
import { toast } from "sonner";
import { RotateCcw, Loader2 } from "lucide-react";
import { format } from "date-fns";

interface Transaction {
  id: string;
  razorpay_payment_id: string;
  amount: number;
  status: string;
  created_at: string;
  students: {
    full_name: string;
  };
  payment_refunds: { amount: number; status: string }[];
}

const refundable = (transaction: Transaction) =>
  Math.round(
    (Number(transaction.amount) -
      transaction.payment_refunds.filter((refund) => refund.status !== "failed").reduce((sum, refund) => sum + Number(refund.amount), 0)) * 100,
  ) / 100;

interface Refund {
  id: string;
  razorpay_refund_id: string;
  amount: number;
  status: string;
  reason: string | null;
  processed_at: string;
  payment_transactions: {
    students: {
      full_name: string;
    };
  };
}

export const RefundManagement = () => {
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [refunds, setRefunds] = useState<Refund[]>([]);
  const [selectedTransaction, setSelectedTransaction] = useState<Transaction | null>(null);
  const [refundAmount, setRefundAmount] = useState("");
  const [refundReason, setRefundReason] = useState("");
  const [refundNotes, setRefundNotes] = useState("");
  // One id per opened form, so that pressing the button again after a lost reply cannot refund twice.
  const [requestId, setRequestId] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    fetchTransactions();
    fetchRefunds();
  }, []);

  const fetchTransactions = async () => {
    const { data, error } = await supabase
      .from("payment_transactions")
      .select(`
        id,
        razorpay_payment_id,
        amount,
        status,
        created_at,
        students (full_name),
        payment_refunds (amount, status)
      `)
      .eq("status", "successful")
      .order("created_at", { ascending: false })
      .limit(20);

    if (error) {
      toast.error("Failed to load transactions");
      return;
    }

    setTransactions(data || []);
  };

  const fetchRefunds = async () => {
    const { data, error } = await supabase
      .from("payment_refunds")
      .select(`
        id,
        razorpay_refund_id,
        amount,
        status,
        reason,
        processed_at,
        payment_transactions (
          students (full_name)
        )
      `)
      .order("processed_at", { ascending: false })
      .limit(20);

    if (error) {
      toast.error("Failed to load refunds");
      return;
    }

    setRefunds(data || []);
  };

  const handleRefund = async () => {
    if (!selectedTransaction || !refundAmount || !refundReason) {
      toast.error("Please fill in all required fields");
      return;
    }

    const amount = parseFloat(refundAmount);
    if (isNaN(amount) || amount <= 0 || amount > refundable(selectedTransaction)) {
      toast.error("Please enter a valid refund amount");
      return;
    }

    setIsLoading(true);

    try {
      await invokeFunction("process-refund", {
        transactionId: selectedTransaction.id,
        amount,
        reason: refundReason,
        notes: refundNotes,
        requestId,
      });

      toast.success("Refund sent. The amount paid towards the fee has been lowered.");
      resetForm();
      fetchTransactions();
      fetchRefunds();
    } catch (error: any) {
      console.error("Refund error:", error);
      toast.error(error.message || "Failed to process refund");
    } finally {
      setIsLoading(false);
    }
  };

  const openRefund = (transaction: Transaction) => {
    setSelectedTransaction(transaction);
    setRefundAmount(refundable(transaction).toString());
    setRefundReason("");
    setRefundNotes("");
    setRequestId(crypto.randomUUID());
  };

  const resetForm = () => {
    setSelectedTransaction(null);
    setRefundAmount("");
    setRefundReason("");
    setRefundNotes("");
  };

  return (
    <div className="space-y-6">
      <Card className="p-6">
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-semibold">Process Refund</h3>
          </div>

          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Student</TableHead>
                <TableHead>Payment ID</TableHead>
                <TableHead>Amount</TableHead>
                <TableHead>Date</TableHead>
                <TableHead>Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {transactions.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={5} className="text-center text-muted-foreground">
                    No successful payments found
                  </TableCell>
                </TableRow>
              ) : (
                transactions.map((transaction) => (
                  <TableRow key={transaction.id}>
                    <TableCell>{transaction.students.full_name}</TableCell>
                    <TableCell className="font-mono text-xs">
                      {transaction.razorpay_payment_id}
                    </TableCell>
                    <TableCell>₹{transaction.amount}</TableCell>
                    <TableCell>{format(new Date(transaction.created_at), "PPp")}</TableCell>
                    <TableCell>
                      {refundable(transaction) > 0 ? (
                        <Button variant="outline" size="sm" onClick={() => openRefund(transaction)}>
                          <RotateCcw className="mr-2 h-4 w-4" />
                          Refund
                        </Button>
                      ) : (
                        <span className="text-sm text-muted-foreground">Refunded</span>
                      )}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      </Card>

      {/* One form for the whole list: a form per row would open them all at once, under the wrong student's name. */}
      <Dialog open={selectedTransaction !== null} onOpenChange={(open) => !open && !isLoading && resetForm()}>
        {selectedTransaction && (
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Process Refund</DialogTitle>
              <DialogDescription>
                Refund payment for {selectedTransaction.students.full_name}. The amount comes off what is paid towards this fee, so it may show as owed again.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4 py-4">
              <div className="space-y-2">
                <Label htmlFor="refund-amount">Refund Amount (₹) *</Label>
                <Input
                  id="refund-amount"
                  type="number"
                  step="0.01"
                  max={refundable(selectedTransaction)}
                  value={refundAmount}
                  onChange={(e) => setRefundAmount(e.target.value)}
                />
                <p className="text-xs text-muted-foreground">
                  Max: ₹{refundable(selectedTransaction).toFixed(2)}
                </p>
              </div>

              <div className="space-y-2">
                <Label htmlFor="reason">Reason *</Label>
                <Select value={refundReason} onValueChange={setRefundReason}>
                  <SelectTrigger id="reason">
                    <SelectValue placeholder="Select reason" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="duplicate_payment">Duplicate Payment</SelectItem>
                    <SelectItem value="student_withdrawal">Student Withdrawal</SelectItem>
                    <SelectItem value="overpayment">Overpayment</SelectItem>
                    <SelectItem value="error">Payment Error</SelectItem>
                    <SelectItem value="other">Other</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label htmlFor="notes">Notes</Label>
                <Textarea
                  id="notes"
                  placeholder="Additional notes (optional)"
                  value={refundNotes}
                  onChange={(e) => setRefundNotes(e.target.value)}
                />
              </div>

              <Button
                onClick={handleRefund}
                disabled={isLoading}
                className="w-full"
              >
                {isLoading ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Processing...
                  </>
                ) : (
                  "Process Refund"
                )}
              </Button>
            </div>
          </DialogContent>
        )}
      </Dialog>

      <Card className="p-6">
        <div className="space-y-4">
          <h3 className="text-lg font-semibold">Refund History</h3>

          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Student</TableHead>
                <TableHead>Refund ID</TableHead>
                <TableHead>Amount</TableHead>
                <TableHead>Reason</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Date</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {refunds.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="text-center text-muted-foreground">
                    No refunds found
                  </TableCell>
                </TableRow>
              ) : (
                refunds.map((refund) => (
                  <TableRow key={refund.id}>
                    <TableCell>
                      {refund.payment_transactions.students.full_name}
                    </TableCell>
                    <TableCell className="font-mono text-xs">
                      {refund.razorpay_refund_id}
                    </TableCell>
                    <TableCell>₹{refund.amount}</TableCell>
                    <TableCell>{(refund.reason ?? "other").replace(/_/g, " ")}</TableCell>
                    <TableCell>
                      <span
                        className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${
                          refund.status === "processed"
                            ? "bg-green-100 text-green-800"
                            : refund.status === "failed"
                            ? "bg-red-100 text-red-800"
                            : "bg-yellow-100 text-yellow-800"
                        }`}
                      >
                        {refund.status}
                      </span>
                    </TableCell>
                    <TableCell>{format(new Date(refund.processed_at), "PPp")}</TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      </Card>
    </div>
  );
};
