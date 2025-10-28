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
  DialogTrigger,
} from "@/components/ui/dialog";
import { supabase } from "@/integrations/supabase/client";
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
}

interface Refund {
  id: string;
  razorpay_refund_id: string;
  amount: number;
  status: string;
  reason: string;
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
  const [isLoading, setIsLoading] = useState(false);
  const [isDialogOpen, setIsDialogOpen] = useState(false);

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
        students (full_name)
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
    if (isNaN(amount) || amount <= 0 || amount > selectedTransaction.amount) {
      toast.error("Please enter a valid refund amount");
      return;
    }

    setIsLoading(true);

    try {
      const { data, error } = await supabase.functions.invoke("process-refund", {
        body: {
          transactionId: selectedTransaction.id,
          amount: amount,
          reason: refundReason,
          notes: refundNotes,
        },
      });

      if (error) throw error;

      toast.success("Refund processed successfully!");
      setIsDialogOpen(false);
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
                      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
                        <DialogTrigger asChild>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              setSelectedTransaction(transaction);
                              setRefundAmount(transaction.amount.toString());
                            }}
                          >
                            <RotateCcw className="mr-2 h-4 w-4" />
                            Refund
                          </Button>
                        </DialogTrigger>
                        <DialogContent>
                          <DialogHeader>
                            <DialogTitle>Process Refund</DialogTitle>
                            <DialogDescription>
                              Refund payment for {transaction.students.full_name}
                            </DialogDescription>
                          </DialogHeader>

                          <div className="space-y-4 py-4">
                            <div className="space-y-2">
                              <Label htmlFor="refund-amount">Refund Amount (₹) *</Label>
                              <Input
                                id="refund-amount"
                                type="number"
                                step="0.01"
                                max={transaction.amount}
                                value={refundAmount}
                                onChange={(e) => setRefundAmount(e.target.value)}
                              />
                              <p className="text-xs text-muted-foreground">
                                Max: ₹{transaction.amount}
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
                      </Dialog>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      </Card>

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
                    <TableCell>{refund.reason.replace(/_/g, " ")}</TableCell>
                    <TableCell>
                      <span
                        className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${
                          refund.status === "processed"
                            ? "bg-green-100 text-green-800"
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
