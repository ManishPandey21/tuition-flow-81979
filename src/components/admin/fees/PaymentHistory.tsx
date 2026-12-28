import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Search, FileText } from "lucide-react";
import { toast } from "@/hooks/use-toast";
import { format } from "date-fns";
import { allRows } from "@/lib/allRows";
import { printReceipt } from "@/lib/feeDocuments";
import { useBrandingSettings } from "@/hooks/useBrandingSettings";

type Payment = {
  id: string;
  amount: number;
  payment_date: string;
  payment_method: string;
  transaction_id: string | null;
  notes: string | null;
  late_fee: number;
  receipt_number: string;
  student: {
    student_id: string;
    full_name: string;
  };
  student_fee: {
    fee_structure: {
      name: string;
    };
  };
};

export const PaymentHistory = () => {
  const { data: branding } = useBrandingSettings();
  const [payments, setPayments] = useState<Payment[]>([]);
  const [filteredPayments, setFilteredPayments] = useState<Payment[]>([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [paymentMethodFilter, setPaymentMethodFilter] = useState("all");
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    fetchPayments();
  }, []);

  useEffect(() => {
    filterPayments();
  }, [searchTerm, paymentMethodFilter, payments]);

  const fetchPayments = async () => {
    try {
      const data = await allRows((from, to) => supabase
        .from("fee_payments")
        .select(`
          id,
          amount,
          payment_date,
          payment_method,
          transaction_id,
          notes,
          late_fee,
          receipt_number,
          student:students(student_id, full_name),
          student_fee:student_fees(
            fee_structure:fee_structures(name)
          )
        `)
        .order("payment_date", { ascending: false })
        .order("id")
        .range(from, to));

      setPayments(data);
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to load payment history",
        variant: "destructive",
      });
    } finally {
      setIsLoading(false);
    }
  };

  const filterPayments = () => {
    let filtered = payments;

    if (searchTerm) {
      filtered = filtered.filter(
        (p) =>
          [p.student?.full_name, p.student?.student_id, p.transaction_id, p.receipt_number]
            .some((value) => value?.toLowerCase().includes(searchTerm.trim().toLowerCase()))
      );
    }

    if (paymentMethodFilter !== "all") {
      filtered = filtered.filter((p) => p.payment_method === paymentMethodFilter);
    }

    setFilteredPayments(filtered);
  };

  const getPaymentMethodBadge = (method: string | null) => {
    const variants: { [key: string]: "default" | "secondary" | "outline" } = {
      cash: "default",
      check: "secondary",
      bank_transfer: "outline",
      upi: "default",
      card: "secondary",
      refund: "outline",
    };

    if (!method) return "-";
    return (
      <Badge variant={variants[method] || "default"}>
        {method.replace("_", " ").toUpperCase()}
      </Badge>
    );
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="animate-spin w-8 h-8 border-4 border-primary border-t-transparent rounded-full"></div>
      </div>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <FileText className="w-5 h-5" />
          Payment History
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="space-y-4">
          <div className="grid md:grid-cols-2 gap-4">
            <div>
              <Label>Search</Label>
              <div className="relative">
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                <Input
                  placeholder="Search by student, receipt or transaction..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="pl-10"
                />
              </div>
            </div>

            <div>
              <Label>Payment Method</Label>
              <Select value={paymentMethodFilter} onValueChange={setPaymentMethodFilter}>
                <SelectTrigger aria-label="Payment Method">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Methods</SelectItem>
                  <SelectItem value="cash">Cash</SelectItem>
                  <SelectItem value="check">Check</SelectItem>
                  <SelectItem value="bank_transfer">Bank Transfer</SelectItem>
                  <SelectItem value="upi">UPI</SelectItem>
                  <SelectItem value="card">Card</SelectItem>
                  <SelectItem value="razorpay">Online (Razorpay)</SelectItem>
                  <SelectItem value="refund">Refund</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="rounded-md border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Receipt</TableHead>
                  <TableHead>Date</TableHead>
                  <TableHead>Student</TableHead>
                  <TableHead>Fee Structure</TableHead>
                  <TableHead>Method</TableHead>
                  <TableHead>Transaction ID</TableHead>
                  <TableHead className="text-right">Amount</TableHead>
                  <TableHead className="text-right">Late Fee</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredPayments.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={8} className="text-center text-muted-foreground">
                      No payments found
                    </TableCell>
                  </TableRow>
                ) : (
                  filteredPayments.map((payment) => (
                    <TableRow key={payment.id}>
                      <TableCell>
                        <Button
                          variant="link"
                          className="h-auto p-0"
                          aria-label={`Print receipt ${payment.receipt_number}`}
                          onClick={() => printReceipt(branding?.instituteName ?? "Locus Learning Centre", payment.student?.full_name ?? "Student", payment.student_fee?.fee_structure?.name ?? "Fee", payment)}
                        >
                          {payment.receipt_number}
                        </Button>
                      </TableCell>
                      <TableCell>
                        {format(new Date(payment.payment_date), "dd MMM yyyy")}
                      </TableCell>
                      <TableCell>
                        <div>
                          <div className="font-medium">{payment.student?.full_name}</div>
                          <div className="text-sm text-muted-foreground">
                            {payment.student?.student_id}
                          </div>
                        </div>
                      </TableCell>
                      <TableCell>{payment.student_fee?.fee_structure?.name}</TableCell>
                      <TableCell>{getPaymentMethodBadge(payment.payment_method)}</TableCell>
                      <TableCell className="text-sm">
                        {payment.transaction_id || "-"}
                      </TableCell>
                      <TableCell className="text-right font-medium">
                        {payment.amount < 0 ? "-" : ""}₹{Math.abs(Number(payment.amount)).toFixed(2)}
                      </TableCell>
                      <TableCell className="text-right text-destructive">
                        {payment.late_fee > 0 ? `₹${parseFloat(payment.late_fee.toString()).toFixed(2)}` : "-"}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>

          <div className="flex justify-between items-center pt-4">
            <p className="text-sm text-muted-foreground">
              Showing {filteredPayments.length} of {payments.length} payments
            </p>
            <Button variant="outline" onClick={fetchPayments}>
              Refresh
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  );
};
