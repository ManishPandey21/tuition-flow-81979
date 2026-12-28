import { downloadExcel } from "@/lib/safeSpreadsheet";
import { useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Download, IndianRupee, TrendingUp, AlertCircle, Calendar } from "lucide-react";
import { BarChart, Bar, LineChart, Line, PieChart, Pie, Cell, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend } from "recharts";
import { useToast } from "@/hooks/use-toast";
import { startOfMonth, startOfQuarter, startOfWeek, startOfYear } from "date-fns";
import { allRows } from "@/lib/allRows";
import { paymentTotal, unpaidBalance } from "@/lib/feeBalance";
import { recentMonths } from "@/lib/recentMonths";

const RANGES: Record<"all" | "week" | "month" | "quarter" | "year", { label: string; start?: () => Date }> = {
  all: { label: "All Time" },
  week: { label: "This Week", start: () => startOfWeek(new Date(), { weekStartsOn: 1 }) },
  month: { label: "This Month", start: () => startOfMonth(new Date()) },
  quarter: { label: "This Quarter", start: () => startOfQuarter(new Date()) },
  year: { label: "This Year", start: () => startOfYear(new Date()) },
};

const FinancialReports = () => {
  const { toast } = useToast();
  const [timeRange, setTimeRange] = useState<keyof typeof RANGES>("all");

  // Fetch fee payments data
  const { data: allPayments = [] } = useQuery({
    queryKey: ['financial-payments'],
    queryFn: () => allRows((from, to) =>
      supabase.from('fee_payments').select('*, student_fees(*, students(full_name, student_id))')
        .order('payment_date', { ascending: false }).order('id').range(from, to))
  });

  const rangeStart = RANGES[timeRange].start?.();
  const paymentsData = rangeStart ? allPayments.filter((payment) => new Date(payment.payment_date) >= rangeStart) : allPayments;

  // Calculate financial metrics
  const totalRevenue = paymentsData.reduce((sum, payment) => sum + paymentTotal(payment), 0);
  const totalLateFees = paymentsData.reduce((sum, payment) => sum + Number(payment.late_fee || 0), 0);

  // Fetch outstanding fees
  const { data: outstandingData = [] } = useQuery({
    queryKey: ['outstanding-fees'],
    queryFn: async () => {
      const studentFees = await allRows((from, to) =>
        supabase.from('student_fees').select('*, students(full_name, student_id, grade), fee_payments(amount)')
          .order('id').range(from, to));

      return studentFees.map(fee => {
        const outstanding = unpaidBalance(fee);
        return { ...fee, totalPaid: Number(fee.final_amount) - outstanding, outstanding };
      }).filter(fee => fee.outstanding > 0).sort((a, b) => b.outstanding - a.outstanding);
    }
  });

  const totalOutstanding = outstandingData.reduce((sum, fee) => sum + fee.outstanding, 0);

  const studentsOwing = new Set(outstandingData.map(fee => fee.student_id)).size;

  const revenueByMonth = recentMonths(allPayments, payment => payment.payment_date).map(({ month, rows }) => ({
    month,
    amount: rows.reduce((sum, payment) => sum + paymentTotal(payment), 0),
    lateFees: rows.reduce((sum, payment) => sum + Number(payment.late_fee || 0), 0),
  }));

  const handleExport = async (reportType: string) => {
    // Prepare data for export
    const exportRows: unknown[][] = [];
    
    switch (reportType) {
      case 'revenue':
        exportRows.push(["Month", "Revenue", "Late Fees"]);
        revenueByMonth.forEach(item => {
          exportRows.push([item.month, item.amount, item.lateFees]);
        });
        break;
      case 'outstanding':
        exportRows.push(["Student ID", "Student Name", "Grade", "Total Fee", "Paid", "Outstanding"]);
        outstandingData.forEach(fee => {
          exportRows.push([fee.students?.student_id, fee.students?.full_name, fee.students?.grade, fee.final_amount, fee.totalPaid, fee.outstanding]);
        });
        break;
      case 'collection':
        exportRows.push(["Payment Date", "Student", "Amount", "Late Fee", "Method", "Transaction ID"]);
        paymentsData.forEach(payment => {
          exportRows.push([new Date(payment.payment_date).toLocaleDateString(), payment.student_fees?.students?.full_name || 'N/A', payment.amount, payment.late_fee || 0, payment.payment_method || 'N/A', payment.transaction_id || 'N/A']);
        });
        break;
    }

    await downloadExcel(exportRows, `${reportType}-report-${new Date().toISOString().split('T')[0]}.xlsx`);

    toast({
      title: "Export complete",
      description: "Your report has been downloaded successfully.",
    });
  };

  return (
    <div className="space-y-6">
      {/* Controls */}
      <Card>
        <CardHeader>
          <CardTitle>Report Options</CardTitle>
          <CardDescription>Choose the period for revenue, late fees and payments. Outstanding fees are always as of today.</CardDescription>
        </CardHeader>
        <CardContent className="flex gap-4">
          <Select value={timeRange} onValueChange={(range) => setTimeRange(range as keyof typeof RANGES)}>
            <SelectTrigger className="w-40" aria-label="Time range">
              <SelectValue placeholder="Time range" />
            </SelectTrigger>
            <SelectContent>
              {Object.entries(RANGES).map(([value, { label }]) => (
                <SelectItem key={value} value={value}>{label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </CardContent>
      </Card>

      {/* Summary Cards */}
      <div className="grid md:grid-cols-3 gap-4">
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <IndianRupee className="w-5 h-5 text-green-700" />
              Total Revenue
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">₹{totalRevenue.toLocaleString()}</div>
            <p className="text-xs text-muted-foreground mt-1">{RANGES[timeRange].label}, including late fees</p>
            <Button variant="outline" size="sm" className="mt-3" onClick={() => handleExport('revenue')}>
              <Download className="w-4 h-4 mr-2" />
              Export by Month
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <AlertCircle className="w-5 h-5 text-orange-700" />
              Outstanding Fees
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-orange-700">₹{totalOutstanding.toLocaleString()}</div>
            <p className="text-xs text-muted-foreground mt-1">{studentsOwing} student{studentsOwing === 1 ? "" : "s"}</p>
            <Button variant="outline" size="sm" className="mt-3" onClick={() => handleExport('outstanding')}>
              <Download className="w-4 h-4 mr-2" />
              Export
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <TrendingUp className="w-5 h-5 text-blue-700" />
              Late Fees Collected
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">₹{totalLateFees.toLocaleString()}</div>
            <p className="text-xs text-muted-foreground mt-1">{RANGES[timeRange].label}</p>
            <Button variant="outline" size="sm" className="mt-3" onClick={() => handleExport('collection')}>
              <Download className="w-4 h-4 mr-2" />
              Export Payments
            </Button>
          </CardContent>
        </Card>
      </div>

      {/* Revenue Trend Chart */}
      <Card>
        <CardHeader>
          <CardTitle>Revenue Trend</CardTitle>
          <CardDescription>Monthly revenue over the last 6 months</CardDescription>
        </CardHeader>
        <CardContent>
          <ResponsiveContainer width="100%" height={300}>
            <LineChart data={revenueByMonth}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="month" />
              <YAxis />
              <Tooltip />
              <Legend />
              <Line type="monotone" dataKey="amount" stroke="hsl(var(--primary))" name="Revenue (₹)" />
            </LineChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>

      {/* Outstanding Fees Table */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle>Outstanding Fees Details</CardTitle>
              <CardDescription>Students with pending payments</CardDescription>
            </div>
            <Button onClick={() => handleExport('outstanding')}>
              <Download className="w-4 h-4 mr-2" />
              Export Full List
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          <div className="space-y-3">
            {outstandingData.slice(0, 10).map(fee => (
              <div key={fee.id} className="flex items-center justify-between p-3 rounded-lg bg-muted">
                <div>
                  <p className="font-medium">{fee.students?.full_name}</p>
                  <p className="text-sm text-muted-foreground">
                    {fee.students?.student_id} • Grade {fee.students?.grade}
                  </p>
                </div>
                <div className="text-right">
                  <p className="font-bold text-orange-700">₹{fee.outstanding.toLocaleString()}</p>
                  <p className="text-xs text-muted-foreground">
                    Paid: ₹{fee.totalPaid.toLocaleString()}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
};

export default FinancialReports;
