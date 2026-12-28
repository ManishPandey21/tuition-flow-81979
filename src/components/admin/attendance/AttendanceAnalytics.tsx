import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";
import { format, subDays, startOfMonth, endOfMonth } from "date-fns";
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
  attendance: number;
  totalStudents: number;
  percentage: number;
}

const COLORS = ["#22c55e", "#ef4444", "#f59e0b"];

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
      const { data: records, error: recordsError } = await supabase
        .from("attendance_records")
        .select("attendance_date, status")
        .gte("attendance_date", startDate)
        .lte("attendance_date", endDate)
        .order("attendance_date");

      if (recordsError) throw recordsError;

      // Process trend data
      const dateMap = new Map<string, any>();
      records?.forEach((record) => {
        const date = record.attendance_date;
        if (!dateMap.has(date)) {
          dateMap.set(date, { present: 0, absent: 0, late: 0, total: 0 });
        }
        const stats = dateMap.get(date);
        stats.total++;
        if (record.status === "present") stats.present++;
        else if (record.status === "absent") stats.absent++;
        else if (record.status === "late") stats.late++;
      });

      const trends: TrendData[] = Array.from(dateMap.entries()).map(([date, stats]) => ({
        date: format(new Date(date), "MMM dd"),
        ...stats,
        percentage: stats.total > 0 ? Math.round(((stats.present + stats.late) / stats.total) * 100) : 0,
      }));
      setTrendData(trends);

      // Fetch class comparison
      const { data: classes, error: classError } = await supabase
        .from("classes")
        .select(`
          id,
          name,
          student_classes(count)
        `);

      if (classError) throw classError;

      const classStats: ClassComparison[] = await Promise.all(
        (classes || []).map(async (cls: any) => {
          const { data: attendance } = await supabase
            .from("attendance_records")
            .select("status")
            .eq("class_id", cls.id)
            .gte("attendance_date", startDate)
            .lte("attendance_date", endDate);

          const presentCount = attendance?.filter(
            (a) => a.status === "present" || a.status === "late"
          ).length || 0;
          const totalRecords = attendance?.length || 0;

          return {
            className: cls.name,
            attendance: presentCount,
            totalStudents: totalRecords,
            percentage: totalRecords > 0 ? Math.round((presentCount / totalRecords) * 100) : 0,
          };
        })
      );
      setClassComparison(classStats);

      // Calculate status distribution
      const totalPresent = records?.filter((r) => r.status === "present").length || 0;
      const totalAbsent = records?.filter((r) => r.status === "absent").length || 0;
      const totalLate = records?.filter((r) => r.status === "late").length || 0;

      setStatusDistribution([
        { name: "Present", value: totalPresent },
        { name: "Absent", value: totalAbsent },
        { name: "Late", value: totalLate },
      ]);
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
      <div className="flex justify-between items-center">
        <div>
          <h2 className="text-2xl font-bold">Attendance Analytics</h2>
          <p className="text-muted-foreground">Detailed attendance insights and trends</p>
        </div>
        <Select value={timeRange} onValueChange={setTimeRange}>
          <SelectTrigger className="w-[180px]" aria-label="Select time range">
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
          <CardDescription>Daily attendance percentage over time</CardDescription>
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
                    <Cell key={`cell-${index}`} aria-label={`${entry.name}: ${entry.value}`} fill={COLORS[index % COLORS.length]} />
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
