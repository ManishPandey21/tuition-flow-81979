import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { IndianRupee, Receipt } from "lucide-react";
import { toast } from "@/hooks/use-toast";
import { format } from "date-fns";

type Student = {
  id: string;
  student_id: string;
  full_name: string;
};

type StudentFee = {
  id: string;
  total_amount: number;
  discount_amount: number;
  final_amount: number;
  academic_year: string;
  billing_month: string | null;
  fee_structure: {
    name: string;
  };
};

export const PaymentRecording = () => {
  const [students, setStudents] = useState<Student[]>([]);
  const [selectedStudent, setSelectedStudent] = useState("");
  const [studentFees, setStudentFees] = useState<StudentFee[]>([]);
  const [selectedFee, setSelectedFee] = useState("");
  const [amount, setAmount] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("");
  const [transactionId, setTransactionId] = useState("");
  const [notes, setNotes] = useState("");
  const [isOpen, setIsOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    fetchStudents();
  }, []);

  useEffect(() => {
    if (selectedStudent) {
      fetchStudentFees(selectedStudent);
    }
  }, [selectedStudent]);

  const fetchStudents = async () => {
    const { data, error } = await supabase
      .from("students")
      .select("id, student_id, full_name")
      .eq("enrollment_status", "active")
      .order("full_name");

    if (error) {
      toast({
        title: "Error",
        description: "Failed to load students",
        variant: "destructive",
      });
      return;
    }

    setStudents(data || []);
  };

  const fetchStudentFees = async (studentId: string) => {
    const { data, error } = await supabase
      .from("student_fees")
      .select(`
        id,
        total_amount,
        discount_amount,
        final_amount,
        academic_year,
        billing_month,
        fee_structure:fee_structures(name)
      `)
      .eq("student_id", studentId);

    if (error) {
      toast({
        title: "Error",
        description: "Failed to load fee structures",
        variant: "destructive",
      });
      return;
    }

    setStudentFees(data || []);
  };

  const calculateOutstandingBalance = async (studentFeeId: string, finalAmount: number) => {
    const { data: payments } = await supabase
      .from("fee_payments")
      .select("amount")
      .eq("student_fee_id", studentFeeId);

    const totalPaid = payments?.reduce((sum, p) => sum + parseFloat(p.amount.toString()), 0) || 0;
    return finalAmount - totalPaid;
  };

  const handlePayment = async () => {
    if (!selectedStudent || !selectedFee || !amount || !paymentMethod) {
      toast({
        title: "Validation Error",
        description: "Please fill all required fields",
        variant: "destructive",
      });
      return;
    }

    setIsLoading(true);

    try {
      const selectedFeeData = studentFees.find(f => f.id === selectedFee);
      if (!selectedFeeData) return;

      const outstanding = await calculateOutstandingBalance(selectedFee, selectedFeeData.final_amount);
      const paymentAmount = parseFloat(amount);

      if (!Number.isFinite(paymentAmount) || paymentAmount <= 0) {
        throw new Error("Enter a positive payment amount");
      }
      if (paymentAmount > outstanding) {
        toast({
          title: "Validation Error",
          description: `Payment amount (${paymentAmount}) exceeds outstanding balance (${outstanding})`,
          variant: "destructive",
        });
        setIsLoading(false);
        return;
      }

      const { error } = await supabase.rpc("record_student_fee_payment", {
        p_student_fee_id: selectedFee,
        p_amount: paymentAmount,
        p_payment_method: paymentMethod,
        p_transaction_id: transactionId || null,
        p_notes: notes || null,
      });

      if (error) throw error;

      toast({
        title: "Success",
        description: "Payment recorded successfully",
      });

      setIsOpen(false);
      resetForm();
    } catch (error: any) {
      toast({
        title: "Error",
        description: error.message || "Failed to record payment",
        variant: "destructive",
      });
    } finally {
      setIsLoading(false);
    }
  };

  const resetForm = () => {
    setSelectedStudent("");
    setSelectedFee("");
    setAmount("");
    setPaymentMethod("");
    setTransactionId("");
    setNotes("");
    setStudentFees([]);
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <IndianRupee className="w-5 h-5" />
          Record Payment
        </CardTitle>
      </CardHeader>
      <CardContent>
        <Dialog open={isOpen} onOpenChange={setIsOpen}>
          <DialogTrigger asChild>
            <Button className="w-full" size="lg">
              <Receipt className="w-4 h-4 mr-2" />
              Record New Payment
            </Button>
          </DialogTrigger>
          <DialogContent className="max-w-2xl">
            <DialogHeader>
              <DialogTitle>Record Fee Payment</DialogTitle>
            </DialogHeader>
            <div className="space-y-4">
              <div>
                <Label>Student</Label>
                <Select value={selectedStudent} onValueChange={setSelectedStudent}>
                  <SelectTrigger aria-label="Student">
                    <SelectValue placeholder="Select student" />
                  </SelectTrigger>
                  <SelectContent>
                    {students.map((student) => (
                      <SelectItem key={student.id} value={student.id}>
                        {student.student_id} - {student.full_name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {selectedStudent && studentFees.length > 0 && (
                <div>
                  <Label>Fee Structure</Label>
                  <Select value={selectedFee} onValueChange={setSelectedFee}>
                    <SelectTrigger aria-label="Fee Structure">
                      <SelectValue placeholder="Select fee structure" />
                    </SelectTrigger>
                    <SelectContent>
                      {studentFees.map((fee) => (
                        <SelectItem key={fee.id} value={fee.id}>
                          {fee.fee_structure?.name} - {fee.billing_month ? format(new Date(`${fee.billing_month}T12:00:00`), "MMMM yyyy") : fee.academic_year} (₹{fee.final_amount})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label>Amount *</Label>
                  <Input
                    type="number"
                    step="0.01"
                    placeholder="Enter amount"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                  />
                </div>

                <div>
                  <Label>Payment Method *</Label>
                  <Select value={paymentMethod} onValueChange={setPaymentMethod}>
                    <SelectTrigger aria-label="Payment Method">
                      <SelectValue placeholder="Select method" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="cash">Cash</SelectItem>
                      <SelectItem value="check">Check</SelectItem>
                      <SelectItem value="bank_transfer">Bank Transfer</SelectItem>
                      <SelectItem value="upi">UPI</SelectItem>
                      <SelectItem value="card">Card</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div>
                <Label>Transaction ID (Optional)</Label>
                <Input
                  placeholder="Enter transaction/reference ID"
                  value={transactionId}
                  onChange={(e) => setTransactionId(e.target.value)}
                />
              </div>

              <div>
                <Label>Notes (Optional)</Label>
                <Textarea
                  placeholder="Add any notes about this payment"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  rows={3}
                />
              </div>

              <Button onClick={handlePayment} className="w-full" disabled={isLoading}>
                {isLoading ? "Recording..." : "Record Payment"}
              </Button>
            </div>
          </DialogContent>
        </Dialog>

        <p className="text-sm text-muted-foreground mt-4">
          Record cash, check, or online payments received from students.
        </p>
      </CardContent>
    </Card>
  );
};
