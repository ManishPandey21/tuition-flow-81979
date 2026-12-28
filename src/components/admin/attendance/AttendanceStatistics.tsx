import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";
import { format, startOfToday } from "date-fns";
import { Users, CheckCircle2, XCircle, Clock, TrendingUp } from "lucide-react";
import { allRows } from "@/lib/allRows";
import { ATTENDANCE_RULE, monthBounds, summariseAttendance, type AttendanceSummary } from "@/lib/attendance";

interface Statistics {
  today: AttendanceSummary;
  month: AttendanceSummary;
}

const AttendanceStatistics = () => {
  const [stats, setStats] = useState<Statistics>({ today: summariseAttendance([]), month: summariseAttendance([]) });
  const [loading, setLoading] = useState(true);
  const { toast } = useToast();

  useEffect(() => {
    fetchStatistics();
  }, []);

  const fetchStatistics = async () => {
    setLoading(true);
    try {
      const today = format(startOfToday(), "yyyy-MM-dd");
      const { from: monthStart, to: monthEnd } = monthBounds(new Date());

      const records = await allRows((from, to) =>
        supabase.from("attendance_records").select("status, attendance_date")
          .gte("attendance_date", monthStart).lte("attendance_date", monthEnd)
          .order("id").range(from, to));

      setStats({
        today: summariseAttendance(records.filter((record) => record.attendance_date === today)),
        month: summariseAttendance(records),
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
            <div className="text-2xl font-bold">{stats.today.total}</div>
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
            <div className="text-2xl font-bold text-green-700">{stats.today.present}</div>
            <p className="text-xs text-muted-foreground">
              {stats.today.total > 0
                ? `${Math.round((stats.today.present / stats.today.total) * 100)}%`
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
            <div className="text-2xl font-bold text-red-700">{stats.today.absent}</div>
            <p className="text-xs text-muted-foreground">
              {stats.today.total > 0
                ? `${Math.round((stats.today.absent / stats.today.total) * 100)}%`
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
            <div className="text-2xl font-bold text-yellow-800">{stats.today.late}</div>
            <p className="text-xs text-muted-foreground">
              {stats.today.total > 0
                ? `${Math.round((stats.today.late / stats.today.total) * 100)}%`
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
            <div className="text-2xl font-bold">{stats.month.total}</div>
            <p className="text-xs text-muted-foreground">This month</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Present</CardTitle>
            <CheckCircle2 className="h-4 w-4 text-green-700" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-green-700">{stats.month.present}</div>
            <p className="text-xs text-muted-foreground">Students marked present</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Absent</CardTitle>
            <XCircle className="h-4 w-4 text-red-700" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-red-700">{stats.month.absent}</div>
            <p className="text-xs text-muted-foreground">Students marked absent</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Average Attendance</CardTitle>
            <TrendingUp className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats.month.percentage}%</div>
            <p className="text-xs text-muted-foreground">{ATTENDANCE_RULE}</p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
};

export default AttendanceStatistics;
