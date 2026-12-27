import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";
import { format, startOfMonth, endOfMonth, startOfToday } from "date-fns";
import { Users, CheckCircle2, XCircle, Clock, TrendingUp } from "lucide-react";

interface Statistics {
  todayTotal: number;
  todayPresent: number;
  todayAbsent: number;
  todayLate: number;
  monthlyTotal: number;
  monthlyPresent: number;
  monthlyAbsent: number;
  monthlyAverage: number;
}

const AttendanceStatistics = () => {
  const [stats, setStats] = useState<Statistics>({
    todayTotal: 0,
    todayPresent: 0,
    todayAbsent: 0,
    todayLate: 0,
    monthlyTotal: 0,
    monthlyPresent: 0,
    monthlyAbsent: 0,
    monthlyAverage: 0,
  });
  const [loading, setLoading] = useState(true);
  const { toast } = useToast();

  useEffect(() => {
    fetchStatistics();
  }, []);

  const fetchStatistics = async () => {
    setLoading(true);
    try {
      const today = format(startOfToday(), "yyyy-MM-dd");
      const monthStart = format(startOfMonth(new Date()), "yyyy-MM-dd");
      const monthEnd = format(endOfMonth(new Date()), "yyyy-MM-dd");

      // Today's stats
      const { data: todayData, error: todayError } = await supabase
        .from("attendance_records")
        .select("status")
        .eq("attendance_date", today);

      if (todayError) throw todayError;

      // Monthly stats
      const { data: monthlyData, error: monthlyError } = await supabase
        .from("attendance_records")
        .select("status")
        .gte("attendance_date", monthStart)
        .lte("attendance_date", monthEnd);

      if (monthlyError) throw monthlyError;

      const todayTotal = todayData?.length || 0;
      const todayPresent = todayData?.filter(r => r.status === "present" || r.status === "late").length || 0;
      const todayAbsent = todayData?.filter(r => r.status === "absent").length || 0;
      const todayLate = todayData?.filter(r => r.status === "late").length || 0;

      const monthlyTotal = monthlyData?.length || 0;
      const monthlyPresent = monthlyData?.filter(r => r.status === "present" || r.status === "late").length || 0;
      const monthlyAbsent = monthlyData?.filter(r => r.status === "absent").length || 0;
      const monthlyAverage = monthlyTotal > 0 ? (monthlyPresent / monthlyTotal) * 100 : 0;

      setStats({
        todayTotal,
        todayPresent,
        todayAbsent,
        todayLate,
        monthlyTotal,
        monthlyPresent,
        monthlyAbsent,
        monthlyAverage: Math.round(monthlyAverage * 10) / 10,
      });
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
      <div>
        <h2 className="text-2xl font-bold mb-2">Today's Attendance</h2>
        <p className="text-muted-foreground">{format(new Date(), "PPPP")}</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Students</CardTitle>
            <Users className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats.todayTotal}</div>
            <p className="text-xs text-muted-foreground">
              Recorded today
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Present</CardTitle>
            <CheckCircle2 className="h-4 w-4 text-green-700" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-green-700">{stats.todayPresent}</div>
            <p className="text-xs text-muted-foreground">
              {stats.todayTotal > 0
                ? `${Math.round((stats.todayPresent / stats.todayTotal) * 100)}%`
                : "0%"}{" "}
              of total
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Absent</CardTitle>
            <XCircle className="h-4 w-4 text-red-700" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-red-700">{stats.todayAbsent}</div>
            <p className="text-xs text-muted-foreground">
              {stats.todayTotal > 0
                ? `${Math.round((stats.todayAbsent / stats.todayTotal) * 100)}%`
                : "0%"}{" "}
              of total
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Late</CardTitle>
            <Clock className="h-4 w-4 text-yellow-800" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-yellow-800">{stats.todayLate}</div>
            <p className="text-xs text-muted-foreground">
              {stats.todayTotal > 0
                ? `${Math.round((stats.todayLate / stats.todayTotal) * 100)}%`
                : "0%"}{" "}
              of total
            </p>
          </CardContent>
        </Card>
      </div>

      <div>
        <h2 className="text-2xl font-bold mb-4">Monthly Overview</h2>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Records</CardTitle>
            <Users className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats.monthlyTotal}</div>
            <p className="text-xs text-muted-foreground">This month</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Present</CardTitle>
            <CheckCircle2 className="h-4 w-4 text-green-700" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-green-700">{stats.monthlyPresent}</div>
            <p className="text-xs text-muted-foreground">Students marked present</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Absent</CardTitle>
            <XCircle className="h-4 w-4 text-red-700" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-red-700">{stats.monthlyAbsent}</div>
            <p className="text-xs text-muted-foreground">Students marked absent</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Average Attendance</CardTitle>
            <TrendingUp className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats.monthlyAverage}%</div>
            <p className="text-xs text-muted-foreground">Monthly average</p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
};

export default AttendanceStatistics;
