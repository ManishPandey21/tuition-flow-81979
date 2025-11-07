import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Download, CreditCard, AlertCircle } from "lucide-react";
import DashboardLayout from "@/components/dashboard/DashboardLayout";
import { useToast } from "@/hooks/use-toast";
import { ensureUserRole } from "@/lib/auth/ensureUserRole";
import { format } from "date-fns";

declare global {
  interface Window {
    Razorpay: any;
  }
}

export default function FeeManagement() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState<any>(null);
  const [children, setChildren] = useState<any[]>([]);
  const [selectedChildId, setSelectedChildId] = useState<string | null>(null);
  const [feeDetails, setFeeDetails] = useState<any[]>([]);
  const [paymentHistory, setPaymentHistory] = useState<any[]>([]);
  const [processingPayment, setProcessingPayment] = useState(false);
  const [razorpayLoaded, setRazorpayLoaded] = useState(false);

  useEffect(() => {
    checkAuth();
    
    // Load Razorpay script
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.async = true;
    script.onload = () => setRazorpayLoaded(true);
    document.body.appendChild(script);

    return () => {
      document.body.removeChild(script);
    };
  }, []);

  useEffect(() => {
    if (selectedChildId) {
      fetchFeeData();
    }
  }, [selectedChildId]);

  const checkAuth = async () => {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) {
      navigate("/auth");
      return;
    }
    await ensureUserRole(session.user, "parent");
    setUser(session.user);
    await fetchChildren(session.user.id);
  };

  const fetchChildren = async (userId: string) => {
    try {
      const { data, error } = await supabase
        .from("parents")
        .select(`
          id,
          student_id,
          students:students!parents_student_id_fkey (
            id,
            student_id,
            full_name,
            grade,
            email,
            phone
          )
        `)
        .eq("user_id", userId);

      if (error) throw error;

      if (data && data.length > 0) {
        setChildren(data);
        setSelectedChildId(data[0].student_id);
      } else {
        toast({ 
          title: "No children found", 
          description: "Please contact the school to link your account",
          variant: "destructive" 
        });
      }
    } catch (err: any) {
      toast({ 
        title: "Error loading data", 
        description: err.message || "Failed to fetch children information",
        variant: "destructive" 
      });
    } finally {
      setLoading(false);
    }
  };

  const selectedChild = children.find((c) => c.student_id === selectedChildId);

  const fetchFeeData = async () => {
    setLoading(true);

    try {
      // Fetch student fees
      const { data: fees, error: feesError } = await supabase
        .from("student_fees")
        .select(`
          *,
          fee_structure_items (
            fee_name,
            amount,
            frequency,
            fee_type
          ),
          fee_discounts (
            name,
            discount_value,
            discount_type
          )
        `)
        .eq("student_id", selectedChildId)
        .order("due_date", { ascending: true });

      if (feesError) throw feesError;
      setFeeDetails(fees || []);

      // Fetch payment history
      const { data: payments, error: paymentsError } = await supabase
        .from("fee_payments")
        .select("*")
        .eq("student_id", selectedChildId)
        .order("payment_date", { ascending: false });

      if (paymentsError) throw paymentsError;
      setPaymentHistory(payments || []);
    } catch (err: any) {
      toast({ 
        title: "Error loading fee data", 
        description: err.message || "Failed to fetch fee information",
        variant: "destructive" 
      });
    } finally {
      setLoading(false);
    }
  };

  const handlePayment = async (fee: any) => {
    if (!selectedChild) {
      toast({
        title: "No student selected",
        description: "Please choose a student before initiating a payment.",
        variant: "destructive",
      });
      return;
    }

    if (!razorpayLoaded) {
      toast({
        title: "Payment gateway not ready",
        description: "Please wait a moment and try again",
        variant: "destructive",
      });
      return;
    }

    if (!selectedChild.students?.email || !selectedChild.students?.phone) {
      toast({
        title: "Missing contact information",
        description: "Please update your profile with email and phone number",
        variant: "destructive",
      });
      return;
    }

    setProcessingPayment(true);

    try {
      const amount = Math.max(0, (fee.total_amount || 0) - (fee.paid_amount || 0));

      if (amount <= 0) {
        toast({
          title: "Fee already settled",
          description: "No outstanding balance remains for this fee item.",
        });
        return;
      }
      
      const { data, error } = await supabase.functions.invoke("create-razorpay-order", {
        body: {
          studentId: selectedChildId,
          studentFeeId: fee.id,
          amount: amount,
          email: selectedChild.students.email,
          contact: selectedChild.students.phone,
        },
      });

      if (error) throw error;

      const options = {
        key: data.razorpayKeyId,
        amount: data.order.amount,
        currency: data.order.currency,
        name: "School Fee Payment",
        description: fee.fee_structure_items?.fee_name || "Fee Payment",
        order_id: data.order.id,
        handler: async (response: any) => {
          await verifyPayment(response, data.transactionId);
        },
        prefill: {
          email: selectedChild.students.email,
          contact: selectedChild.students.phone,
        },
        theme: {
          color: "#3399cc",
        },
      };

      const razorpay = new window.Razorpay(options);
      razorpay.open();
    } catch (err: any) {
      toast({
        title: "Payment initiation failed",
        description: err.message || "Failed to start payment process",
        variant: "destructive",
      });
    } finally {
      setProcessingPayment(false);
    }
  };

  const verifyPayment = async (response: any, transactionId: string) => {
    try {
      const { error } = await supabase.functions.invoke("verify-razorpay-payment", {
        body: {
          razorpayOrderId: response.razorpay_order_id,
          razorpayPaymentId: response.razorpay_payment_id,
          razorpaySignature: response.razorpay_signature,
          transactionId: transactionId,
        },
      });

      if (error) throw error;

      toast({
        title: "Payment successful",
        description: "Your payment has been recorded successfully",
      });

      // Refresh fee data
      await fetchFeeData();
    } catch (err: any) {
      toast({
        title: "Payment verification failed",
        description: err.message || "Payment may still be processing",
        variant: "destructive",
      });
    }
  };

  if (loading) {
    return (
      <DashboardLayout role="parent" user={user}>
        <Skeleton className="h-10 w-48 mb-6" />
        <Skeleton className="h-64 w-full" />
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout role="parent" user={user}>
      <div className="mb-6">
        <h1 className="text-3xl font-bold">Fee Management</h1>
        <p className="text-muted-foreground">
          View and manage fee payments for {selectedChild?.students?.full_name}
        </p>
      </div>

          {children.length > 1 && (
            <Card className="mb-6">
              <CardHeader>
                <CardTitle>Select Child</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="flex gap-2 flex-wrap">
                  {children.map((child) => (
                    <Button
                      key={child.student_id}
                      variant={selectedChildId === child.student_id ? "default" : "outline"}
                      onClick={() => setSelectedChildId(child.student_id)}
                    >
                      {child.students?.full_name}
                    </Button>
                  ))}
                </div>
              </CardContent>
            </Card>
          )}

          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3 mb-6">
            <Card>
              <CardHeader>
                <CardTitle className="text-sm font-medium">Total Fees</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">
                  ₹{feeDetails.reduce((sum, fee) => sum + (fee.total_amount || 0), 0).toFixed(2)}
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle className="text-sm font-medium">Total Paid</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold text-green-600">
                  ₹{feeDetails.reduce((sum, fee) => sum + (fee.paid_amount || 0), 0).toFixed(2)}
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle className="text-sm font-medium">Balance Due</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold text-red-600">
                  ₹{feeDetails.reduce((sum, fee) => sum + ((fee.total_amount || 0) - (fee.paid_amount || 0)), 0).toFixed(2)}
                </div>
              </CardContent>
            </Card>
          </div>

          <Card className="mb-6">
            <CardHeader>
              <CardTitle>Fee Details</CardTitle>
            </CardHeader>
            <CardContent>
              {feeDetails.length === 0 ? (
                <p className="text-muted-foreground">No fee records found.</p>
              ) : (
                <div className="space-y-4">
                  {feeDetails.map((fee) => (
                    <div key={fee.id} className="flex items-center justify-between p-4 border rounded-lg">
                      <div className="flex-1">
                        <p className="font-medium">{fee.fee_structure_items?.fee_name || "Fee"}</p>
                        <p className="text-sm text-muted-foreground">
                          Due: {fee.due_date ? format(new Date(fee.due_date), "PPP") : "N/A"}
                        </p>
                        {fee.discount_amount > 0 && (
                          <p className="text-sm text-green-600">
                            Discount Applied: ₹{fee.discount_amount}
                          </p>
                        )}
                      </div>
                      <div className="text-right">
                        <p className="font-bold">₹{fee.total_amount}</p>
                        <Badge variant={fee.status === "paid" ? "default" : fee.status === "overdue" ? "destructive" : "secondary"}>
                          {fee.status}
                        </Badge>
                      </div>
                      {fee.status !== "paid" && (
                        <Button 
                          className="ml-4" 
                          size="sm"
                          onClick={() => handlePayment(fee)}
                          disabled={processingPayment || !razorpayLoaded}
                        >
                          <CreditCard className="h-4 w-4 mr-2" />
                          {processingPayment ? "Processing..." : "Pay Now"}
                        </Button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Payment History</CardTitle>
            </CardHeader>
            <CardContent>
              {paymentHistory.length === 0 ? (
                <p className="text-muted-foreground">No payment history.</p>
              ) : (
                <div className="space-y-3">
                  {paymentHistory.map((payment) => (
                    <div key={payment.id} className="flex items-center justify-between p-4 border rounded-lg">
                      <div>
                        <p className="font-medium">Payment</p>
                        <p className="text-sm text-muted-foreground">
                          {format(new Date(payment.payment_date), "PPP")}
                        </p>
                        <p className="text-sm text-muted-foreground">
                          Method: {payment.payment_method || "N/A"}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="font-bold">₹{payment.amount}</p>
                        <Button variant="ghost" size="sm">
                          <Download className="h-4 w-4 mr-2" />
                          Receipt
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
    </DashboardLayout>
  );
}
