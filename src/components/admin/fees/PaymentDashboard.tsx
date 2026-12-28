import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { IndianRupee, TrendingUp, Users, Calendar } from "lucide-react";
import { toast } from "@/hooks/use-toast";
import { format, startOfMonth, endOfMonth, startOfDay, endOfDay } from "date-fns";

type DashboardStats = {
  todayCollection: number;
  monthlyCollection: number;
  totalOutstanding: number;
  totalStudentsWithDues: number;
};

export const PaymentDashboard = () => {
  const [stats, setStats] = useState<DashboardStats>({
    todayCollection: 0,
    monthlyCollection: 0,
    totalOutstanding: 0,
    totalStudentsWithDues: 0,
  });
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    fetchDashboardStats();
  }, []);

  const fetchDashboardStats = async () => {
    try {
      const today = new Date();
      const todayStart = startOfDay(today).toISOString();
      const todayEnd = endOfDay(today).toISOString();
      const monthStart = startOfMonth(today).toISOString();
      const monthEnd = endOfMonth(today).toISOString();

      // Today's collection
      const { data: todayPayments } = await supabase
        .from("fee_payments")
        .select("amount, late_fee")
        .gte("payment_date", todayStart)
        .lte("payment_date", todayEnd);

      const todayCollection = todayPayments?.reduce(
        (sum, p) => sum + parseFloat(p.amount.toString()) + parseFloat(p.late_fee?.toString() || "0"),
        0
      ) || 0;

      // Monthly collection
      const { data: monthlyPayments } = await supabase
        .from("fee_payments")
        .select("amount, late_fee")
        .gte("payment_date", monthStart)
        .lte("payment_date", monthEnd);

      const monthlyCollection = monthlyPayments?.reduce(
        (sum, p) => sum + parseFloat(p.amount.toString()) + parseFloat(p.late_fee?.toString() || "0"),
        0
      ) || 0;

      // Get all student fees and calculate outstanding
      const { data: studentFees } = await supabase
        .from("student_fees")
        .select(`
          id,
          final_amount,
          student_id
        `);

      if (!studentFees) {
        setIsLoading(false);
        return;
      }

      // Get all payments
      const { data: allPayments } = await supabase
        .from("fee_payments")
        .select("student_fee_id, amount");

      const paymentsByFee = (allPayments || []).reduce((acc, payment) => {
        if (!acc[payment.student_fee_id]) {
          acc[payment.student_fee_id] = 0;
        }
        acc[payment.student_fee_id] += parseFloat(payment.amount.toString());
        return acc;
      }, {} as { [key: string]: number });

      let totalOutstanding = 0;
      const studentsWithDues = new Set<string>();

      studentFees.forEach((fee) => {
        const paid = paymentsByFee[fee.id] || 0;
        const outstanding = parseFloat(fee.final_amount.toString()) - paid;
        if (outstanding > 0) {
          totalOutstanding += outstanding;
          studentsWithDues.add(fee.student_id);
        }
      });

      setStats({
        todayCollection,
        monthlyCollection,
        totalOutstanding,
        totalStudentsWithDues: studentsWithDues.size,
      });
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to load dashboard statistics",
        variant: "destructive",
      });
    } finally {
      setIsLoading(false);
    }
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="animate-spin w-8 h-8 border-4 border-primary border-t-transparent rounded-full"></div>
      </div>
    );
  }

  const StatCard = ({
    title,
    value,
    icon: Icon,
    variant = "default",
  }: {
    title: string;
    value: string | number;
    icon: any;
    variant?: "default" | "success" | "warning" | "destructive";
  }) => {
    const variantClasses = {
      default: "bg-primary/10 text-primary",
      success: "bg-green-500/10 text-green-700",
      warning: "bg-yellow-500/10 text-yellow-800",
      destructive: "bg-destructive/10 text-destructive",
    };

    return (
      <Card>
        <CardHeader className="flex flex-row items-center justify-between pb-2">
          <CardTitle className="text-sm font-medium text-muted-foreground">
            {title}
          </CardTitle>
          <div className={`p-2 rounded-lg ${variantClasses[variant]}`}>
            <Icon className="w-4 h-4" />
          </div>
        </CardHeader>
        <CardContent>
          <div className="text-2xl font-bold">{value}</div>
        </CardContent>
      </Card>
    );
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold mb-1">Payment Dashboard</h2>
        <p className="text-sm text-muted-foreground">
          Overview of fee collections and outstanding payments
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <StatCard
          title="Today's Collection"
          value={`₹${stats.todayCollection.toFixed(2)}`}
          icon={IndianRupee}
          variant="success"
        />
        <StatCard
          title={`${format(new Date(), "MMMM")} Collection`}
          icon={Calendar}
          value={`₹${stats.monthlyCollection.toFixed(2)}`}
          variant="default"
        />
        <StatCard
          title="Total Outstanding"
          value={`₹${stats.totalOutstanding.toFixed(2)}`}
          icon={TrendingUp}
          variant="destructive"
        />
        <StatCard
          title="Students with Dues"
          value={stats.totalStudentsWithDues}
          icon={Users}
          variant="warning"
        />
      </div>
    </div>
  );
};
