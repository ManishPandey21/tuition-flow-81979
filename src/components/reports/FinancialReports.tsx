import { useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Download, DollarSign, TrendingUp, AlertCircle, Calendar } from "lucide-react";
import { BarChart, Bar, LineChart, Line, PieChart, Pie, Cell, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend } from "recharts";
import { useToast } from "@/hooks/use-toast";

const FinancialReports = () => {
  const { toast } = useToast();
  const [timeRange, setTimeRange] = useState("month");
  const [exportFormat, setExportFormat] = useState("pdf");

  // Fetch fee payments data
  const { data: paymentsData = [] } = useQuery({
    queryKey: ['financial-payments', timeRange],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('fee_payments')
        .select('*, student_fees(*, students(full_name, student_id))');
      
      if (error) throw error;
      return data || [];
    }
  });

  // Calculate financial metrics
  const totalRevenue = paymentsData.reduce((sum, payment) => sum + Number(payment.amount), 0);
  const totalLateFees = paymentsData.reduce((sum, payment) => sum + Number(payment.late_fee || 0), 0);

  // Fetch outstanding fees
  const { data: outstandingData = [] } = useQuery({
    queryKey: ['outstanding-fees'],
    queryFn: async () => {
      const { data: studentFees, error } = await supabase
        .from('student_fees')
        .select('*, students(full_name, student_id, grade), fee_payments(amount)');
      
      if (error) throw error;
      
      return studentFees?.map(fee => {
        const totalPaid = fee.fee_payments?.reduce((sum: number, payment: any) => sum + Number(payment.amount), 0) || 0;
        const outstanding = Number(fee.final_amount) - totalPaid;
        return {
          ...fee,
          totalPaid,
          outstanding
        };
      }).filter(fee => fee.outstanding > 0) || [];
    }
  });

  const totalOutstanding = outstandingData.reduce((sum, fee) => sum + fee.outstanding, 0);

  // Revenue by month
  const revenueByMonth = paymentsData.reduce((acc: any[], payment) => {
    const month = new Date(payment.payment_date).toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
    const existing = acc.find(item => item.month === month);
    if (existing) {
      existing.amount += Number(payment.amount);
    } else {
      acc.push({ month, amount: Number(payment.amount) });
    }
    return acc;
  }, []).slice(-6);

  const handleExport = (reportType: string) => {
    toast({
      title: "Exporting report",
      description: `Generating ${reportType} report in ${exportFormat.toUpperCase()} format...`,
    });

    // Prepare data for export
    let csvContent = "";
    
    switch (reportType) {
      case 'revenue':
        csvContent = "Month,Revenue,Late Fees\n";
        revenueByMonth.forEach(item => {
          csvContent += `${item.month},${item.amount},0\n`;
        });
        break;
      case 'outstanding':
        csvContent = "Student ID,Student Name,Grade,Total Fee,Paid,Outstanding\n";
        outstandingData.forEach(fee => {
          csvContent += `${fee.students?.student_id},${fee.students?.full_name},${fee.students?.grade},${fee.final_amount},${fee.totalPaid},${fee.outstanding}\n`;
        });
        break;
      case 'collection':
        csvContent = "Payment Date,Student,Amount,Method,Transaction ID\n";
        paymentsData.forEach(payment => {
          csvContent += `${new Date(payment.payment_date).toLocaleDateString()},${payment.student_fees?.students?.full_name || 'N/A'},${payment.amount},${payment.payment_method || 'N/A'},${payment.transaction_id || 'N/A'}\n`;
        });
        break;
    }

    // Download CSV
    const blob = new Blob([csvContent], { type: 'text/csv' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${reportType}-report-${new Date().toISOString().split('T')[0]}.csv`;
    a.click();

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
          <CardDescription>Customize your financial report</CardDescription>
        </CardHeader>
        <CardContent className="flex gap-4">
          <Select value={timeRange} onValueChange={setTimeRange}>
            <SelectTrigger className="w-40">
              <SelectValue placeholder="Time range" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="week">This Week</SelectItem>
              <SelectItem value="month">This Month</SelectItem>
              <SelectItem value="quarter">This Quarter</SelectItem>
              <SelectItem value="year">This Year</SelectItem>
            </SelectContent>
          </Select>

          <Select value={exportFormat} onValueChange={setExportFormat}>
            <SelectTrigger className="w-32">
              <SelectValue placeholder="Format" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="pdf">PDF</SelectItem>
              <SelectItem value="excel">Excel</SelectItem>
              <SelectItem value="csv">CSV</SelectItem>
            </SelectContent>
          </Select>
        </CardContent>
      </Card>

      {/* Summary Cards */}
      <div className="grid md:grid-cols-3 gap-4">
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <DollarSign className="w-5 h-5 text-green-500" />
              Total Revenue
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">₹{totalRevenue.toLocaleString()}</div>
            <p className="text-xs text-muted-foreground mt-1">Including late fees</p>
            <Button variant="outline" size="sm" className="mt-3" onClick={() => handleExport('revenue')}>
              <Download className="w-4 h-4 mr-2" />
              Export
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <AlertCircle className="w-5 h-5 text-orange-500" />
              Outstanding Fees
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-orange-600">₹{totalOutstanding.toLocaleString()}</div>
            <p className="text-xs text-muted-foreground mt-1">{outstandingData.length} students</p>
            <Button variant="outline" size="sm" className="mt-3" onClick={() => handleExport('outstanding')}>
              <Download className="w-4 h-4 mr-2" />
              Export
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <TrendingUp className="w-5 h-5 text-blue-500" />
              Late Fees Collected
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">₹{totalLateFees.toLocaleString()}</div>
            <p className="text-xs text-muted-foreground mt-1">Additional revenue</p>
            <Button variant="outline" size="sm" className="mt-3" onClick={() => handleExport('collection')}>
              <Download className="w-4 h-4 mr-2" />
              Export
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
                  <p className="font-bold text-orange-600">₹{fee.outstanding.toLocaleString()}</p>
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
