import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { IndianRupee, TrendingUp, Users, Calendar } from "lucide-react";
import { toast } from "@/hooks/use-toast";
import { format, startOfMonth, endOfMonth, isSameDay } from "date-fns";
import { allRows } from "@/lib/allRows";
import { paymentTotal, summariseCollections } from "@/lib/feeBalance";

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
      const monthPayments = await allRows((from, to) =>
        supabase.from("fee_payments").select("amount, late_fee, payment_date")
          .gte("payment_date", startOfMonth(today).toISOString())
          .lte("payment_date", endOfMonth(today).toISOString())
          .order("id").range(from, to));
      const collected = (payments: typeof monthPayments) => payments.reduce((sum, payment) => sum + paymentTotal(payment), 0);

      const { outstanding, studentsWithDues } = summariseCollections(await allRows((from, to) =>
        supabase.from("student_fees").select("student_id, final_amount, fee_payments(amount)").order("id").range(from, to)));

      setStats({
        todayCollection: collected(monthPayments.filter((payment) => isSameDay(new Date(payment.payment_date), today))),
        monthlyCollection: collected(monthPayments),
        totalOutstanding: outstanding,
        totalStudentsWithDues: studentsWithDues,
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
