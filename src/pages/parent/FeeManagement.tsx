import { useState, useEffect, useCallback, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Download, CreditCard, Calendar, Bell } from "lucide-react";
import DashboardLayout from "@/components/dashboard/DashboardLayout";
import { useToast } from "@/hooks/use-toast";
import { ensureUserRole } from "@/lib/auth/ensureUserRole";
import { format } from "date-fns";
import { RecurringPaymentDialog } from "@/components/parent/RecurringPaymentDialog";

declare global {
  interface Window {
    Razorpay: any;
    pdfMake: any;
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
  const [recurringDialogOpen, setRecurringDialogOpen] = useState(false);
  const [selectedFeeForRecurring, setSelectedFeeForRecurring] = useState<any>(null);
  const [recurringPayments, setRecurringPayments] = useState<any[]>([]);
  const [pdfReady, setPdfReady] = useState(false);
  const [downloadingReceiptId, setDownloadingReceiptId] = useState<string | null>(null);
  const [exportingHistory, setExportingHistory] = useState<"csv" | "pdf" | null>(null);
  const [sendingReminder, setSendingReminder] = useState<string | null>(null);
  const [notificationLogs, setNotificationLogs] = useState<Record<string, any>>({});
  const [expandedFeeId, setExpandedFeeId] = useState<string | null>(null);
  const [paymentAmount, setPaymentAmount] = useState<string>("");
  const [paymentEmail, setPaymentEmail] = useState<string>("");
  const [paymentContact, setPaymentContact] = useState<string>("");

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
    const pdfScript = document.createElement("script");
    pdfScript.src = "https://cdnjs.cloudflare.com/ajax/libs/pdfmake/0.2.7/pdfmake.min.js";
    pdfScript.async = true;

    const fontScript = document.createElement("script");
    fontScript.src = "https://cdnjs.cloudflare.com/ajax/libs/pdfmake/0.2.7/vfs_fonts.min.js";
    fontScript.async = true;

    pdfScript.onload = () => {
      document.body.appendChild(fontScript);
    };

    fontScript.onload = () => {
      setPdfReady(true);
    };

    document.body.appendChild(pdfScript);

    return () => {
      document.body.removeChild(pdfScript);
      if (fontScript.parentElement) {
        document.body.removeChild(fontScript);
      }
    };
  }, []);

  useEffect(() => {
    if (selectedChildId && !loading) {
      fetchFeeData();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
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
          full_name,
          email,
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
  const studentName = useMemo(() => {
    if (!selectedChild) return "Student";
    return selectedChild.students?.full_name || selectedChild.full_name || "Student";
  }, [selectedChild]);

  const notifyFeeStatus = useCallback(
    async (status: "due" | "overdue", feesToNotify: any[]) => {
      if (!selectedChildId || feesToNotify.length === 0) {
        return;
      }

      try {
        const storageKey = `fee-notification-${selectedChildId}-${status}`;
        const lastSent = typeof window !== "undefined" ? window.localStorage.getItem(storageKey) : null;

        if (lastSent && Date.now() - Number(lastSent) < 24 * 60 * 60 * 1000) {
          return;
        }

        const { data, error } = await supabase.functions.invoke("send-fee-notifications", {
          body: {
            eventType: status,
            studentId: selectedChildId,
            fees: feesToNotify.map((fee) => ({
              id: fee.id,
              name: fee.fee_structure_items?.fee_name || "Fee",
              dueDate: fee.due_date,
              amount: fee.total_amount || 0,
              balance: Math.max(0, (fee.total_amount || 0) - (fee.paid_amount || 0)),
            })),
          },
        });

        if (error) {
          throw error;
        }

        if (data?.skipped) {
          return;
        }

        if (typeof window !== "undefined") {
          window.localStorage.setItem(storageKey, Date.now().toString());
        }
      } catch (err: any) {
        console.error(`Failed to send ${status} notification`, err);
        toast({
          title: "Notification error",
          description: err.message || `Unable to send ${status} reminder email`,
          variant: "destructive",
        });
      }
    },
    [selectedChildId, toast]
  );

  const downloadBlob = useCallback((blob: Blob, fileName: string) => {
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 500);
  }, []);

  const escapeCsvValue = useCallback((value: string) => {
    return `"${value.replace(/"/g, '""')}"`;
  }, []);

  const fetchFeeData = useCallback(async () => {
    setLoading(true);

    try {
      // Fetch student fees with proper joins
      const { data: fees, error: feesError } = await supabase
        .from("student_fees")
        .select(`
          id,
          student_id,
          fee_structure_id,
          academic_year,
          assigned_date,
          total_amount,
          discount_amount,
          final_amount,
          created_at,
          updated_at,
          fee_structures!inner (
            name,
            grade,
            fee_structure_items (
              fee_name,
              amount,
              frequency,
              fee_type
            )
          )
        `)
        .eq("student_id", selectedChildId)
        .order("assigned_date", { ascending: true });

      if (feesError) throw feesError;

      // Fetch notification logs for each fee
      if (fees && fees.length > 0) {
        const feeIds = fees.map((f) => f.id);
        const { data: logsData } = await supabase
          .from("fee_notification_log")
          .select("student_fee_id, sent_at, notification_type")
          .in("student_fee_id", feeIds)
          .order("sent_at", { ascending: false });

        if (logsData) {
          const logsMap: Record<string, any> = {};
          logsData.forEach((log) => {
            if (!logsMap[log.student_fee_id]) {
              logsMap[log.student_fee_id] = log;
            }
          });
          setNotificationLogs(logsMap);
        }
      }

      // Fetch payment history
      const { data: payments, error: paymentsError } = await supabase
        .from("fee_payments")
        .select("*")
        .eq("student_id", selectedChildId)
        .order("payment_date", { ascending: false });

      if (paymentsError) throw paymentsError;
      setPaymentHistory(payments || []);

      // Calculate paid amounts and status for each fee
      const feesWithStatus = (fees || []).map((fee) => {
        const feePayments = (payments || []).filter(p => p.student_fee_id === fee.id);
        const paid_amount = feePayments.reduce((sum, p) => sum + (Number(p.amount) || 0), 0);
        const balance = (fee.final_amount || 0) - paid_amount;
        
        // Determine due date (use assigned_date + 30 days as default)
        const assignedDate = new Date(fee.assigned_date);
        const due_date = new Date(assignedDate);
        due_date.setDate(due_date.getDate() + 30);
        
        let status = "paid";
        if (balance > 0) {
          status = due_date < new Date() ? "overdue" : "due";
        }

        // Flatten fee_structure_items for easier access
        const feeItem = fee.fee_structures?.fee_structure_items?.[0];

        return {
          ...fee,
          paid_amount,
          due_date: due_date.toISOString(),
          status,
          fee_structure_items: feeItem,
        };
      });

      setFeeDetails(feesWithStatus);

      const dueFees = feesWithStatus.filter((fee) => fee.status === "due");
      const overdueFees = feesWithStatus.filter((fee) => fee.status === "overdue");

      await notifyFeeStatus("due", dueFees);
      await notifyFeeStatus("overdue", overdueFees);

      // Fetch recurring payments
      const { data: recurring, error: recurringError } = await supabase
        .from("recurring_payments")
        .select("*")
        .eq("student_id", selectedChildId)
        .eq("is_active", true);

      if (!recurringError) {
        setRecurringPayments(recurring || []);
      }
    } catch (err: any) {
      toast({ 
        title: "Error loading fee data", 
        description: err.message || "Failed to fetch fee information",
        variant: "destructive" 
      });
    } finally {
      setLoading(false);
    }
  }, [notifyFeeStatus, selectedChildId, toast]);

  useEffect(() => {
    if (selectedChildId) {
      fetchFeeData();
    }
  }, [fetchFeeData, selectedChildId]);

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
        key: import.meta.env.VITE_RAZORPAY_KEY_ID,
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
          color: "#11305F",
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

  const handleSetupRecurring = (fee: any) => {
    setSelectedFeeForRecurring(fee);
    setRecurringDialogOpen(true);
  };

  const handleCancelRecurring = async (recurringPaymentId: string) => {
    try {
      const { error } = await supabase
        .from("recurring_payments")
        .update({ is_active: false })
        .eq("id", recurringPaymentId);

      if (error) throw error;

      toast({
        title: "Recurring payment cancelled",
        description: "Auto-pay has been disabled successfully",
      });
      fetchFeeData();
    } catch (error: any) {
      console.error("Error cancelling recurring payment:", error);
      toast({
        title: "Cancellation failed",
        description: error.message || "Failed to cancel recurring payment",
        variant: "destructive",
      });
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

  const handleSendReminder = async (fee: any) => {
    try {
      setSendingReminder(fee.id);

      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        toast({ title: "Error", description: "Please log in to send reminders", variant: "destructive" });
        return;
      }

      const { data: parentData } = await supabase
        .from("parents")
        .select("email, students!inner(full_name)")
        .eq("user_id", user.id)
        .eq("student_id", selectedChildId)
        .single();

      if (!parentData) {
        toast({ title: "Error", description: "Parent information not found", variant: "destructive" });
        return;
      }

      const dueDate = new Date(fee.assigned_date);
      dueDate.setDate(dueDate.getDate() + 30);

      const { error } = await supabase.functions.invoke("send-fee-notifications", {
        body: {
          studentFeeId: fee.id,
          parentEmail: parentData.email,
          studentName: parentData.students.full_name,
          feeName: fee.fee_structures.name,
          amount: fee.final_amount,
          dueDate: dueDate.toISOString(),
          eventType: "reminder",
        },
      });

      if (error) throw error;

      toast({ title: "Success", description: "Reminder sent successfully!" });
      fetchFeeData();
    } catch (error: any) {
      console.error("Error sending reminder:", error);
      toast({ title: "Error", description: "Failed to send reminder", variant: "destructive" });
    } finally {
      setSendingReminder(null);
    }
  };

  const handleDownloadReceipt = async (payment: any) => {
    if (!pdfReady || !window.pdfMake) {
      toast({
        title: "PDF generator not ready",
        description: "Please wait a moment and try again",
        variant: "destructive",
      });
      return;
    }

    setDownloadingReceiptId(payment.id);

    try {
      const docDefinition = {
        content: [
          { text: "Payment Receipt", style: "header" },
          { text: studentName, style: "subheader" },
          {
            text: `Payment Date: ${format(new Date(payment.payment_date), "PPP")}`,
            margin: [0, 0, 0, 12],
          },
          {
            style: "detailsTable",
            table: {
              widths: ["*", "*"],
              body: [
                ["Amount", `₹${Number(payment.amount).toFixed(2)}`],
                ["Payment Method", payment.payment_method || "N/A"],
                ["Transaction ID", payment.transaction_id || "N/A"],
                ["Notes", payment.notes || "Online fee payment"],
              ],
            },
            layout: "lightHorizontalLines",
          },
        ],
        styles: {
          header: { fontSize: 20, bold: true, margin: [0, 0, 0, 8] },
          subheader: { fontSize: 14, margin: [0, 0, 0, 4] },
          detailsTable: { fontSize: 12 },
        },
        defaultStyle: {
          fontSize: 11,
        },
      };

      await new Promise<void>((resolve, reject) => {
        try {
          window.pdfMake.createPdf(docDefinition).download(`receipt-${payment.id}.pdf`, () => resolve());
        } catch (error) {
          reject(error);
        }
      });

      toast({
        title: "Receipt ready",
        description: "Your payment receipt has been downloaded.",
      });
    } catch (err: any) {
      console.error("Failed to generate receipt", err);
      toast({
        title: "Receipt download failed",
        description: err.message || "Unable to generate the PDF receipt",
        variant: "destructive",
      });
    } finally {
      setDownloadingReceiptId(null);
    }
  };

  const handleExportHistory = async (formatType: "csv" | "pdf") => {
    if (paymentHistory.length === 0) {
      toast({
        title: "No payments found",
        description: "There are no completed payments to export yet.",
      });
      return;
    }

    setExportingHistory(formatType);

    try {
      if (formatType === "csv") {
        const header = ["Payment Date", "Amount", "Method", "Transaction ID", "Notes"];
        const rows = paymentHistory.map((payment) => [
          format(new Date(payment.payment_date), "yyyy-MM-dd"),
          Number(payment.amount).toFixed(2),
          payment.payment_method || "N/A",
          payment.transaction_id || "",
          payment.notes || "",
        ]);

        const csvContent = [header, ...rows]
          .map((row) => row.map((cell) => escapeCsvValue(String(cell))).join(","))
          .join("\n");

        const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
        downloadBlob(blob, `payment-history-${studentName.replace(/\s+/g, "-").toLowerCase()}.csv`);
      } else {
        if (!pdfReady || !window.pdfMake) {
          throw new Error("PDF generator is still loading. Please try again shortly.");
        }

        const tableBody = [
          ["Payment Date", "Amount", "Method", "Transaction ID", "Notes"],
          ...paymentHistory.map((payment) => [
            format(new Date(payment.payment_date), "PPP"),
            `₹${Number(payment.amount).toFixed(2)}`,
            payment.payment_method || "N/A",
            payment.transaction_id || "-",
            payment.notes || "",
          ]),
        ];

        const docDefinition = {
          content: [
            { text: "Payment History", style: "header" },
            { text: studentName, style: "subheader" },
            {
              table: {
                headerRows: 1,
                widths: ["*", "auto", "auto", "auto", "*"],
                body: tableBody,
              },
              layout: "lightHorizontalLines",
              style: "detailsTable",
            },
          ],
          styles: {
            header: { fontSize: 18, bold: true, margin: [0, 0, 0, 6] },
            subheader: { fontSize: 14, margin: [0, 0, 0, 12] },
            detailsTable: { fontSize: 11 },
          },
          defaultStyle: {
            fontSize: 10,
          },
        };

        await new Promise<void>((resolve, reject) => {
          try {
            window.pdfMake
              .createPdf(docDefinition)
              .download(`payment-history-${studentName.replace(/\s+/g, "-").toLowerCase()}.pdf`, () => resolve());
          } catch (error) {
            reject(error);
          }
        });
      }

      toast({
        title: "Export complete",
        description: formatType === "csv" ? "Payment history CSV downloaded." : "Payment history PDF downloaded.",
      });
    } catch (err: any) {
      console.error("Failed to export payment history", err);
      toast({
        title: "Export failed",
        description: err.message || "Unable to export payment history",
        variant: "destructive",
      });
    } finally {
      setExportingHistory(null);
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
          View and manage fee payments for {studentName}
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
                <div className="text-2xl font-bold text-green-700">
                  ₹{feeDetails.reduce((sum, fee) => sum + (fee.paid_amount || 0), 0).toFixed(2)}
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle className="text-sm font-medium">Balance Due</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold text-red-700">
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
                          <p className="text-sm text-green-700">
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
                        <div className="flex flex-col gap-2 ml-4 w-full">
                          {notificationLogs[fee.id] && (
                            <p className="text-xs text-muted-foreground">
                              Last reminder: {format(new Date(notificationLogs[fee.id].sent_at), "PPp")}
                            </p>
                          )}
                          
                          {expandedFeeId === fee.id ? (
                            <Card className="bg-muted/30 border-primary/30 w-full">
                              <CardContent className="pt-4 space-y-4">
                                <div className="space-y-2">
                                  <div className="flex items-center justify-between">
                                    <h4 className="font-semibold text-foreground">Payment for: {fee.fee_structure_items?.fee_name || "Fee"}</h4>
                                    <Button 
                                      variant="ghost" 
                                      size="sm" 
                                      onClick={() => setExpandedFeeId(null)}
                                    >
                                      Cancel
                                    </Button>
                                  </div>
                                  
                                  <div className="grid gap-2 p-3 bg-background rounded-lg">
                                    <div className="flex justify-between text-sm">
                                      <span className="text-muted-foreground">Fee Amount:</span>
                                      <span className="font-medium">₹{fee.total_amount}</span>
                                    </div>
                                    {fee.discount_amount > 0 && (
                                      <div className="flex justify-between text-sm">
                                        <span className="text-muted-foreground">Discount:</span>
                                        <span className="font-medium text-green-700">-₹{fee.discount_amount}</span>
                                      </div>
                                    )}
                                    <div className="h-px bg-border my-1" />
                                    <div className="flex justify-between">
                                      <span className="font-semibold">Final Amount:</span>
                                      <span className="font-bold text-primary text-lg">₹{fee.total_amount - (fee.discount_amount || 0)}</span>
                                    </div>
                                  </div>
                                </div>

                                <div className="space-y-3">
                                  <div className="space-y-2">
                                    <Label htmlFor={`amount-${fee.id}`}>Amount to Pay (₹)</Label>
                                    <Input
                                      id={`amount-${fee.id}`}
                                      type="number"
                                      value={paymentAmount}
                                      onChange={(e) => setPaymentAmount(e.target.value)}
                                      placeholder="Enter amount"
                                    />
                                  </div>

                                  <div className="space-y-2">
                                    <Label htmlFor={`email-${fee.id}`} className="flex items-center gap-2">
                                      <Download className="h-3.5 w-3.5" />
                                      Email
                                    </Label>
                                    <Input
                                      id={`email-${fee.id}`}
                                      type="email"
                                      value={paymentEmail}
                                      onChange={(e) => setPaymentEmail(e.target.value)}
                                      placeholder="Enter email"
                                    />
                                  </div>

                                  <div className="space-y-2">
                                    <Label htmlFor={`contact-${fee.id}`} className="flex items-center gap-2">
                                      <Download className="h-3.5 w-3.5" />
                                      Contact Number
                                    </Label>
                                    <Input
                                      id={`contact-${fee.id}`}
                                      type="tel"
                                      value={paymentContact}
                                      onChange={(e) => setPaymentContact(e.target.value)}
                                      placeholder="Enter contact number"
                                    />
                                  </div>

                                  <Button
                                    className="w-full"
                                    size="lg"
                                    onClick={() => handlePayment(fee)}
                                    disabled={processingPayment || !razorpayLoaded}
                                  >
                                    <CreditCard className="h-4 w-4 mr-2" />
                                    {processingPayment ? "Processing..." : "Proceed to Secure Payment"}
                                  </Button>
                                  
                                  <p className="text-xs text-center text-muted-foreground flex items-center justify-center gap-1">
                                    🔒 Secure payment powered by Razorpay
                                  </p>
                                </div>
                              </CardContent>
                            </Card>
                          ) : (
                            <div className="flex gap-2 flex-wrap">
                              <Button
                                size="sm"
                                onClick={() => {
                                  setExpandedFeeId(fee.id);
                                  setPaymentAmount((fee.total_amount - (fee.discount_amount || 0)).toString());
                                  setPaymentEmail(selectedChild?.students?.email || "");
                                  setPaymentContact(selectedChild?.students?.phone || "");
                                }}
                                disabled={processingPayment || !razorpayLoaded}
                              >
                                <CreditCard className="h-4 w-4 mr-2" />
                                Pay Now
                              </Button>
                              {recurringPayments.find(rp => rp.student_fee_id === fee.id) ? (
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={() => {
                                    const recurring = recurringPayments.find(rp => rp.student_fee_id === fee.id);
                                    if (recurring) handleCancelRecurring(recurring.id);
                                  }}
                                >
                                  Cancel Auto-Pay
                                </Button>
                              ) : (
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={() => handleSetupRecurring(fee)}
                                >
                                  <Calendar className="h-4 w-4 mr-2" />
                                  Set Up Auto-Pay
                                </Button>
                              )}
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => handleSendReminder(fee)}
                                disabled={sendingReminder === fee.id}
                              >
                                <Bell className="h-4 w-4 mr-2" />
                                {sendingReminder === fee.id ? "Sending..." : "Send Reminder"}
                              </Button>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
              <CardTitle>Payment History</CardTitle>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => handleExportHistory("csv")}
                  disabled={exportingHistory !== null}
                >
                  <Download className="h-4 w-4 mr-2" />
                  {exportingHistory === "csv" ? "Exporting..." : "Export CSV"}
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => handleExportHistory("pdf")}
                  disabled={exportingHistory !== null}
                >
                  <Download className="h-4 w-4 mr-2" />
                  {exportingHistory === "pdf" ? "Exporting..." : "Export PDF"}
                </Button>
              </div>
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
                        {payment.notes && (
                          <p className="text-xs text-muted-foreground mt-1">{payment.notes}</p>
                        )}
                      </div>
                      <div className="text-right">
                        <p className="font-bold">₹{payment.amount}</p>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleDownloadReceipt(payment)}
                          disabled={!pdfReady || downloadingReceiptId === payment.id}
                        >
                          <Download className="h-4 w-4 mr-2" />
                          {downloadingReceiptId === payment.id ? "Preparing..." : "Receipt"}
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

      {selectedFeeForRecurring && (
        <RecurringPaymentDialog
          open={recurringDialogOpen}
          onOpenChange={setRecurringDialogOpen}
          fee={selectedFeeForRecurring}
          studentId={selectedChildId}
          onSuccess={fetchFeeData}
        />
      )}
    </DashboardLayout>
  );
}
