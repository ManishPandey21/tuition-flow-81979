import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Download, CreditCard, AlertCircle } from "lucide-react";
import { SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { ParentSidebar } from "@/components/parent/ParentSidebar";
import { useToast } from "@/hooks/use-toast";
import { format } from "date-fns";

export default function FeeManagement() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [loading, setLoading] = useState(true);
  const [children, setChildren] = useState<any[]>([]);
  const [selectedChildId, setSelectedChildId] = useState<string | null>(null);
  const [feeDetails, setFeeDetails] = useState<any[]>([]);
  const [paymentHistory, setPaymentHistory] = useState<any[]>([]);

  useEffect(() => {
    checkAuth();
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
    await fetchChildren(session.user.id);
  };

  const fetchChildren = async (userId: string) => {
    const { data, error } = await supabase
      .from("parents")
      .select(`
        id,
        student_id,
        students (
          id,
          student_id,
          full_name,
          grade,
          classes (name)
        )
      `)
      .eq("user_id", userId);

    if (error) {
      toast({ title: "Error fetching children", variant: "destructive" });
      setLoading(false);
      return;
    }

    if (data && data.length > 0) {
      setChildren(data);
      setSelectedChildId(data[0].student_id);
    }
    setLoading(false);
  };

  const fetchFeeData = async () => {
    setLoading(true);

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

    if (feesError) {
      toast({ title: "Error fetching fees", variant: "destructive" });
    } else {
      setFeeDetails(fees || []);
    }

    // Fetch payment history
    const { data: payments, error: paymentsError } = await supabase
      .from("fee_payments")
      .select("*")
      .eq("student_id", selectedChildId)
      .order("payment_date", { ascending: false });

    if (paymentsError) {
      toast({ title: "Error fetching payment history", variant: "destructive" });
    } else {
      setPaymentHistory(payments || []);
    }

    setLoading(false);
  };

  const selectedChild = children.find((c) => c.student_id === selectedChildId);

  if (loading) {
    return (
      <SidebarProvider>
        <div className="flex min-h-screen w-full">
          <ParentSidebar />
          <main className="flex-1 p-6">
            <Skeleton className="h-10 w-48 mb-6" />
            <Skeleton className="h-64 w-full" />
          </main>
        </div>
      </SidebarProvider>
    );
  }

  return (
    <SidebarProvider>
      <div className="flex min-h-screen w-full">
        <ParentSidebar />
        <main className="flex-1 p-6">
          <div className="mb-6 flex items-center justify-between">
            <div>
              <h1 className="text-3xl font-bold">Fee Management</h1>
              <p className="text-muted-foreground">
                View and manage fee payments for {selectedChild?.students?.full_name}
              </p>
            </div>
            <SidebarTrigger />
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
                        <Button className="ml-4" size="sm">
                          <CreditCard className="h-4 w-4 mr-2" />
                          Pay Now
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
        </main>
      </div>
    </SidebarProvider>
  );
}
