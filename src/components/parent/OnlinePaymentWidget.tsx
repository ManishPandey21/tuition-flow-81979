import { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { supabase } from "@/integrations/supabase/client";
import { payFeeOnline } from "@/lib/razorpayCheckout";
import { unpaidBalance } from "@/lib/feeBalance";
import { toast } from "sonner";
import { CreditCard, Loader2 } from "lucide-react";

interface Student {
  id: string;
  full_name: string;
  email: string;
  phone: string;
}

interface StudentFee {
  id: string;
  total_amount: number;
  final_amount: number;
  fee_structure_id: string;
  fee_structures: {
    name: string;
  };
  /** What is still owed after recorded payments; matches what checkout charges. */
  unpaid: number;
}

interface OnlinePaymentWidgetProps {
  student: Student;
  onPaymentComplete?: () => void;
}

export const OnlinePaymentWidget = ({ student, onPaymentComplete }: OnlinePaymentWidgetProps) => {
  const [fees, setFees] = useState<StudentFee[]>([]);
  const [selectedFee, setSelectedFee] = useState<StudentFee | null>(null);
  const [amount, setAmount] = useState("");
  const [email, setEmail] = useState(student.email || "");
  const [contact, setContact] = useState(student.phone || "");
  const [isLoading, setIsLoading] = useState(false);
  const [loadingFees, setLoadingFees] = useState(true);
  const [outstandingBalance, setOutstandingBalance] = useState(0);

  useEffect(() => {
    fetchStudentFees();
  }, [student.id]);

  const fetchStudentFees = async () => {
    setLoadingFees(true);
    const { data: feesData, error } = await supabase
      .from("student_fees")
      .select(`
        id,
        total_amount,
        final_amount,
        fee_structure_id,
        fee_structures (name),
        fee_payments (amount)
      `)
      .eq("student_id", student.id);

    if (error) {
      toast.error("Failed to load fees");
      setLoadingFees(false);
      return;
    }

    if (feesData) {
      const unpaidFees = feesData
        .map((fee) => ({ ...fee, unpaid: unpaidBalance(fee) }))
        .filter((fee) => fee.unpaid > 0);
      setFees(unpaidFees);
      setOutstandingBalance(unpaidFees.reduce((sum, fee) => sum + fee.unpaid, 0));
    }
    setLoadingFees(false);
  };

  useEffect(() => {
    if (selectedFee) {
      setAmount(selectedFee.unpaid.toFixed(2));
    }
  }, [selectedFee]);

  const handlePayment = async () => {
    if (!selectedFee || !email || !contact) {
      toast.error("Please fill in all fields");
      return;
    }

    setIsLoading(true);
    try {
      const paid = await payFeeOnline({
        studentId: student.id,
        studentFeeId: selectedFee.id,
        email,
        contact,
        name: student.full_name,
        description: `Payment for ${selectedFee.fee_structures?.name || "Fee"}`,
      });
      if (!paid) {
        toast.error("Payment cancelled");
        return;
      }
      toast.success("Payment successful!");
      setSelectedFee(null);
      setAmount("");
      fetchStudentFees();
      onPaymentComplete?.();
    } catch (error: any) {
      console.error("Payment error:", error);
      toast.error(error.message || "Failed to take the payment");
    } finally {
      setIsLoading(false);
    }
  };

  if (loadingFees) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <CreditCard className="h-5 w-5" />
            Quick Payment
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex items-center justify-center py-8">
            <Loader2 className="h-6 w-6 animate-spin text-primary" />
          </div>
        </CardContent>
      </Card>
    );
  }

  if (fees.length === 0) {
    return null;
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <CreditCard className="h-5 w-5" />
          Quick Payment
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex items-center justify-between p-3 bg-muted rounded-lg">
          <span className="text-sm text-muted-foreground">Outstanding Balance</span>
          <span className="text-lg font-bold text-primary flex items-center gap-1">
            ₹{outstandingBalance.toFixed(2)}
          </span>
        </div>

        <div className="space-y-2">
          <Label>Select Fee</Label>
          <Select
            value={selectedFee?.id || ""}
            onValueChange={(value) => {
              const fee = fees.find(f => f.id === value);
              setSelectedFee(fee || null);
            }}
          >
            <SelectTrigger aria-label="Select Fee">
              <SelectValue placeholder="Choose a fee to pay" />
            </SelectTrigger>
            <SelectContent>
              {fees.map((fee) => (
                <SelectItem key={fee.id} value={fee.id}>
                  {fee.fee_structures?.name || "Unknown"} - ₹{fee.unpaid.toFixed(2)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {selectedFee && (
          <>
            <div className="space-y-2">
              <Label htmlFor="widget-amount">Amount (₹)</Label>
              <Input
                id="widget-amount"
                type="number"
                value={amount}
                readOnly
                placeholder="Enter amount"
              />
              <p className="text-sm text-muted-foreground">Checkout charges the full unpaid balance after deducting recorded payments.</p>
            </div>

            <div className="space-y-2">
              <Label htmlFor="widget-email">Email</Label>
              <Input
                id="widget-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Enter email"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="widget-contact">Contact Number</Label>
              <Input
                id="widget-contact"
                type="tel"
                value={contact}
                onChange={(e) => setContact(e.target.value)}
                placeholder="Enter contact number"
              />
            </div>

            <Button
              onClick={handlePayment}
              disabled={isLoading}
              className="w-full"
              size="lg"
            >
              {isLoading ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Processing...
                </>
              ) : (
                <>
                  <CreditCard className="mr-2 h-4 w-4" />
                  Pay with Razorpay
                </>
              )}
            </Button>
          </>
        )}
      </CardContent>
    </Card>
  );
};
