import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";
import { format, parseISO, subDays } from "date-fns";
import {
  LineChart,
  Line,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from "recharts";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { allRows } from "@/lib/allRows";
import { ATTENDANCE_RULE, summariseAttendance } from "@/lib/attendance";

interface TrendData {
  date: string;
  present: number;
  absent: number;
  late: number;
  total: number;
  percentage: number;
}

interface ClassComparison {
  className: string;
  percentage: number;
  counted: number;
}

const COLORS: Record<string, string> = { Present: "#22c55e", Absent: "#ef4444", Late: "#f59e0b", Excused: "#64748b" };

const AttendanceAnalytics = () => {
  const [trendData, setTrendData] = useState<TrendData[]>([]);
  const [classComparison, setClassComparison] = useState<ClassComparison[]>([]);
  const [statusDistribution, setStatusDistribution] = useState<any[]>([]);
  const [timeRange, setTimeRange] = useState("7");
  const [loading, setLoading] = useState(true);
  const { toast } = useToast();

  useEffect(() => {
    fetchAnalytics();
  }, [timeRange]);

  const fetchAnalytics = async () => {
    setLoading(true);
    try {
      const days = parseInt(timeRange);
      const startDate = format(subDays(new Date(), days - 1), "yyyy-MM-dd");
      const endDate = format(new Date(), "yyyy-MM-dd");

      // Fetch attendance trends
      const records = await allRows((from, to) =>
        supabase.from("attendance_records").select("class_id, attendance_date, status")
          .gte("attendance_date", startDate).lte("attendance_date", endDate)
          .order("attendance_date").order("id").range(from, to));

      const dates = [...new Set(records.map((record) => record.attendance_date))];
      setTrendData(dates.map((date) => ({
        date: format(parseISO(date), "MMM dd"),
        ...summariseAttendance(records.filter((record) => record.attendance_date === date)),
      })));

      // Fetch class comparison
      const { data: classes, error: classError } = await supabase
        .from("classes")
        .select("id, name")
        .order("name");

      if (classError) throw classError;

      setClassComparison((classes || []).map((cls) => {
        const summary = summariseAttendance(records.filter((record) => record.class_id === cls.id));
        return { className: cls.name, percentage: summary.percentage, counted: summary.counted };
      }).filter((cls) => cls.counted > 0));

      const overall = summariseAttendance(records);
      setStatusDistribution([
        { name: "Present", value: overall.present },
        { name: "Absent", value: overall.absent },
        { name: "Late", value: overall.late },
        { name: "Excused", value: overall.excused },
      ].filter((status) => status.value > 0));
    } catch (error: any) {
      toast({
        title: "Error",
        description: error.message,
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-2xl font-bold">Attendance Analytics</h2>
          <p className="text-muted-foreground">Detailed attendance insights and trends</p>
        </div>
        <Select value={timeRange} onValueChange={setTimeRange}>
          <SelectTrigger className="w-full shrink-0 sm:w-[180px]" aria-label="Select time range">
            <SelectValue placeholder="Select time range" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="7">Last 7 days</SelectItem>
            <SelectItem value="14">Last 14 days</SelectItem>
            <SelectItem value="30">Last 30 days</SelectItem>
            <SelectItem value="90">Last 90 days</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {/* Attendance Trend Chart */}
      <Card>
        <CardHeader>
          <CardTitle>Attendance Trends</CardTitle>
          <CardDescription>Daily attendance percentage over time. {ATTENDANCE_RULE}</CardDescription>
        </CardHeader>
        <CardContent>
          <ResponsiveContainer width="100%" height={300}>
            <LineChart data={trendData}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="date" />
              <YAxis />
              <Tooltip />
              <Legend />
              <Line
                type="monotone"
                dataKey="percentage"
                stroke="hsl(var(--primary))"
                strokeWidth={2}
                name="Attendance %"
              />
            </LineChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Status Distribution */}
        <Card>
          <CardHeader>
            <CardTitle>Status Distribution</CardTitle>
            <CardDescription>Breakdown of attendance statuses</CardDescription>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={300}>
              <PieChart>
                <Pie
                  data={statusDistribution}
                  cx="50%"
                  cy="50%"
                  labelLine={false}
                  label={(entry) => `${entry.name}: ${entry.value}`}
                  outerRadius={80}
                  fill="hsl(var(--chart-1))"
                  dataKey="value"
                >
                  {statusDistribution.map((entry, index) => (
                    <Cell key={`cell-${index}`} aria-label={`${entry.name}: ${entry.value}`} fill={COLORS[entry.name]} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        {/* Class Comparison */}
        <Card>
          <CardHeader>
            <CardTitle>Class-wise Comparison</CardTitle>
            <CardDescription>Attendance percentage by class</CardDescription>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={300}>
              <BarChart data={classComparison}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="className" />
                <YAxis />
                <Tooltip />
                <Legend />
                <Bar dataKey="percentage" fill="hsl(var(--primary))" name="Attendance %" />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      {/* Daily Status Breakdown */}
      <Card>
        <CardHeader>
          <CardTitle>Daily Status Breakdown</CardTitle>
          <CardDescription>Present, absent, and late counts by day</CardDescription>
        </CardHeader>
        <CardContent>
          <ResponsiveContainer width="100%" height={300}>
            <BarChart data={trendData}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="date" />
              <YAxis />
              <Tooltip />
              <Legend />
              <Bar dataKey="present" fill="#22c55e" name="Present" />
              <Bar dataKey="absent" fill="#ef4444" name="Absent" />
              <Bar dataKey="late" fill="#f59e0b" name="Late" />
            </BarChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>
    </div>
  );
};

export default AttendanceAnalytics;
