import { useEffect, useState } from "react";
import { Card } from "@/components/ui/card";
import { supabase } from "@/integrations/supabase/client";
import { MissedPaymentCheck } from "./MissedPaymentCheck";
import { toast } from "sonner";
import { CreditCard, TrendingUp, Clock, CheckCircle, XCircle } from "lucide-react";
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts";
import { format, parseISO } from "date-fns";
import { allRows } from "@/lib/allRows";

interface TransactionWithRefunds {
  amount: number;
  payment_refunds: { amount: number; status: string }[];
}

/** What the centre kept of a payment after refunds. */
const netAmount = (transaction: TransactionWithRefunds) =>
  Number(transaction.amount) - transaction.payment_refunds.filter((r) => r.status !== "failed").reduce((sum, r) => sum + Number(r.amount), 0);

interface PaymentStats {
  totalTransactions: number;
  totalAmount: number;
  successfulPayments: number;
  pendingPayments: number;
  failedPayments: number;
  avgTransactionAmount: number;
}

export const OnlinePaymentAnalytics = () => {
  const [stats, setStats] = useState<PaymentStats>({
    totalTransactions: 0,
    totalAmount: 0,
    successfulPayments: 0,
    pendingPayments: 0,
    failedPayments: 0,
    avgTransactionAmount: 0,
  });
  const [chartData, setChartData] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    fetchAnalytics();
  }, []);

  const fetchAnalytics = async () => {
    try {
      // Fetch payment transactions
      const transactions = await allRows((from, to) =>
        supabase.from("payment_transactions").select("*, payment_refunds(amount, status)")
          .order("created_at", { ascending: false }).order("id").range(from, to));

      // Calculate stats
      const successful = transactions?.filter((t) => t.status === "successful") || [];
      const pending = transactions?.filter((t) => t.status === "pending") || [];
      const failed = transactions?.filter((t) => t.status === "failed") || [];

      const totalAmount = successful.reduce((sum, t) => sum + netAmount(t), 0);
      const avgAmount = successful.length > 0 ? totalAmount / successful.length : 0;

      setStats({
        totalTransactions: transactions?.length || 0,
        totalAmount: totalAmount,
        successfulPayments: successful.length,
        pendingPayments: pending.length,
        failedPayments: failed.length,
        avgTransactionAmount: avgAmount,
      });

      // Prepare chart data (last 7 days)
      const last7Days = Array.from({ length: 7 }, (_, i) => {
        const date = new Date();
        date.setDate(date.getDate() - (6 - i));
        return format(date, "yyyy-MM-dd");
      });

      const dailyData = last7Days.map((date) => {
        const dayTransactions = successful.filter(
          (t) => format(new Date(t.created_at), "yyyy-MM-dd") === date
        );
        const dayAmount = dayTransactions.reduce((sum, t) => sum + netAmount(t), 0);

        return {
          date: format(parseISO(date), "MMM d"),
          amount: dayAmount,
          count: dayTransactions.length,
        };
      });

      setChartData(dailyData);
    } catch (error: any) {
      console.error("Error fetching analytics:", error);
      toast.error("Failed to load analytics");
    } finally {
      setIsLoading(false);
    }
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center p-8">
        <div className="animate-spin w-8 h-8 border-4 border-primary border-t-transparent rounded-full" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <MissedPaymentCheck onCredited={fetchAnalytics} />

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        <Card className="p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-muted-foreground">Total Collection After Refunds</p>
              <p className="text-2xl font-bold">₹{stats.totalAmount.toFixed(2)}</p>
            </div>
            <CreditCard className="h-8 w-8 text-primary" />
          </div>
        </Card>

        <Card className="p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-muted-foreground">Successful Payments</p>
              <p className="text-2xl font-bold">{stats.successfulPayments}</p>
            </div>
            <CheckCircle className="h-8 w-8 text-green-700" />
          </div>
        </Card>

        <Card className="p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-muted-foreground">Average Transaction</p>
              <p className="text-2xl font-bold">₹{stats.avgTransactionAmount.toFixed(2)}</p>
            </div>
            <TrendingUp className="h-8 w-8 text-blue-700" />
          </div>
        </Card>

        <Card className="p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-muted-foreground">Pending Payments</p>
              <p className="text-2xl font-bold">{stats.pendingPayments}</p>
            </div>
            <Clock className="h-8 w-8 text-yellow-800" />
          </div>
        </Card>

        <Card className="p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-muted-foreground">Failed Payments</p>
              <p className="text-2xl font-bold">{stats.failedPayments}</p>
            </div>
            <XCircle className="h-8 w-8 text-red-700" />
          </div>
        </Card>

        <Card className="p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-muted-foreground">Total Transactions</p>
              <p className="text-2xl font-bold">{stats.totalTransactions}</p>
            </div>
            <CreditCard className="h-8 w-8 text-primary" />
          </div>
        </Card>
      </div>

      <Card className="p-6">
        <h3 className="text-lg font-semibold mb-4">Payment Trend (Last 7 Days)</h3>
        <ResponsiveContainer width="100%" height={300}>
          <LineChart data={chartData}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis dataKey="date" />
            <YAxis />
            <Tooltip />
            <Line
              type="monotone"
              dataKey="amount"
              stroke="hsl(var(--primary))"
              strokeWidth={2}
              name="Amount (₹)"
            />
          </LineChart>
        </ResponsiveContainer>
      </Card>
    </div>
  );
};
