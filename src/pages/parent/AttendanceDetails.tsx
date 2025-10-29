import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Calendar } from "@/components/ui/calendar";
import { SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { ParentSidebar } from "@/components/parent/ParentSidebar";
import { useToast } from "@/hooks/use-toast";
import { format, startOfMonth, endOfMonth } from "date-fns";

export default function AttendanceDetails() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [loading, setLoading] = useState(true);
  const [children, setChildren] = useState<any[]>([]);
  const [selectedChildId, setSelectedChildId] = useState<string | null>(null);
  const [attendanceRecords, setAttendanceRecords] = useState<any[]>([]);
  const [selectedDate, setSelectedDate] = useState<Date>(new Date());
  const [stats, setStats] = useState({ present: 0, absent: 0, late: 0, total: 0 });

  useEffect(() => {
    checkAuth();
  }, []);

  useEffect(() => {
    if (selectedChildId) {
      fetchAttendanceData();
    }
  }, [selectedChildId, selectedDate]);

  const checkAuth = async () => {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) {
      navigate("/auth");
      return;
    }
    await fetchChildren(session.user.id);
  };

  const fetchChildren = async (userId: string) => {
    const { data, error } = await supabase
      .from("parents")
      .select(`
        id,
        student_id,
        students (
          id,
          student_id,
          full_name,
          grade
        )
      `)
      .eq("user_id", userId);

    if (error) {
      toast({ title: "Error fetching children", variant: "destructive" });
      setLoading(false);
      return;
    }

    if (data && data.length > 0) {
      setChildren(data);
      setSelectedChildId(data[0].student_id);
    }
    setLoading(false);
  };

  const fetchAttendanceData = async () => {
    const start = startOfMonth(selectedDate);
    const end = endOfMonth(selectedDate);

    const { data, error } = await supabase
      .from("attendance_records")
      .select("*")
      .eq("student_id", selectedChildId)
      .gte("attendance_date", format(start, "yyyy-MM-dd"))
      .lte("attendance_date", format(end, "yyyy-MM-dd"))
      .order("attendance_date", { ascending: false });

    if (error) {
      toast({ title: "Error fetching attendance", variant: "destructive" });
      return;
    }

    setAttendanceRecords(data || []);
    
    // Calculate stats
    const present = data?.filter(r => r.status === "present").length || 0;
    const absent = data?.filter(r => r.status === "absent").length || 0;
    const late = data?.filter(r => r.status === "late").length || 0;
    const total = data?.length || 0;

    setStats({ present, absent, late, total });
  };

  const getAttendanceColor = (date: Date) => {
    const record = attendanceRecords.find(
      r => format(new Date(r.attendance_date), "yyyy-MM-dd") === format(date, "yyyy-MM-dd")
    );
    if (!record) return "";
    if (record.status === "present") return "bg-green-100 hover:bg-green-200";
    if (record.status === "absent") return "bg-red-100 hover:bg-red-200";
    if (record.status === "late") return "bg-yellow-100 hover:bg-yellow-200";
    return "";
  };

  const selectedChild = children.find((c) => c.student_id === selectedChildId);

  if (loading) {
    return (
      <SidebarProvider>
        <div className="flex min-h-screen w-full">
          <ParentSidebar />
          <main className="flex-1 p-6">
            <Skeleton className="h-10 w-48 mb-6" />
            <Skeleton className="h-96 w-full" />
          </main>
        </div>
      </SidebarProvider>
    );
  }

  return (
    <SidebarProvider>
      <div className="flex min-h-screen w-full">
        <ParentSidebar />
        <main className="flex-1 p-6">
          <div className="mb-6 flex items-center justify-between">
            <div>
              <h1 className="text-3xl font-bold">Attendance Details</h1>
              <p className="text-muted-foreground">
                Track attendance for {selectedChild?.students?.full_name}
              </p>
            </div>
            <SidebarTrigger />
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

          <div className="grid gap-6 md:grid-cols-4 mb-6">
            <Card>
              <CardHeader>
                <CardTitle className="text-sm font-medium">Present</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold text-green-600">{stats.present}</div>
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle className="text-sm font-medium">Absent</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold text-red-600">{stats.absent}</div>
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle className="text-sm font-medium">Late</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold text-yellow-600">{stats.late}</div>
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle className="text-sm font-medium">Percentage</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">
                  {stats.total > 0 ? ((stats.present / stats.total) * 100).toFixed(1) : 0}%
                </div>
              </CardContent>
            </Card>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Attendance Calendar</CardTitle>
              </CardHeader>
              <CardContent className="flex justify-center">
                <Calendar
                  mode="single"
                  selected={selectedDate}
                  onSelect={(date) => date && setSelectedDate(date)}
                  month={selectedDate}
                  onMonthChange={setSelectedDate}
                  className="rounded-md border"
                  modifiers={{
                    present: (date) => {
                      const record = attendanceRecords.find(
                        r => format(new Date(r.attendance_date), "yyyy-MM-dd") === format(date, "yyyy-MM-dd")
                      );
                      return record?.status === "present";
                    },
                    absent: (date) => {
                      const record = attendanceRecords.find(
                        r => format(new Date(r.attendance_date), "yyyy-MM-dd") === format(date, "yyyy-MM-dd")
                      );
                      return record?.status === "absent";
                    },
                    late: (date) => {
                      const record = attendanceRecords.find(
                        r => format(new Date(r.attendance_date), "yyyy-MM-dd") === format(date, "yyyy-MM-dd")
                      );
                      return record?.status === "late";
                    },
                  }}
                  modifiersStyles={{
                    present: { backgroundColor: "rgb(134 239 172)", color: "rgb(22 101 52)" },
                    absent: { backgroundColor: "rgb(252 165 165)", color: "rgb(127 29 29)" },
                    late: { backgroundColor: "rgb(253 224 71)", color: "rgb(113 63 18)" },
                  }}
                />
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Recent Records</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-3">
                  {attendanceRecords.slice(0, 10).map((record) => (
                    <div key={record.id} className="flex items-center justify-between p-3 border rounded-lg">
                      <div>
                        <p className="font-medium">{format(new Date(record.attendance_date), "PPP")}</p>
                        {record.notes && (
                          <p className="text-sm text-muted-foreground">{record.notes}</p>
                        )}
                      </div>
                      <div className={`px-3 py-1 rounded-full text-sm font-medium ${
                        record.status === "present" ? "bg-green-100 text-green-800" :
                        record.status === "absent" ? "bg-red-100 text-red-800" :
                        "bg-yellow-100 text-yellow-800"
                      }`}>
                        {record.status}
                      </div>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </div>
        </main>
      </div>
    </SidebarProvider>
  );
}
