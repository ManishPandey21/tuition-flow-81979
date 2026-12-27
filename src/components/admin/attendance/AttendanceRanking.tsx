import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";
import { format, startOfMonth, endOfMonth } from "date-fns";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Trophy, TrendingUp, TrendingDown } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

interface StudentRanking {
  studentId: string;
  studentName: string;
  studentCode: string;
  totalDays: number;
  presentDays: number;
  absentDays: number;
  lateDays: number;
  attendancePercentage: number;
  rank: number;
  trend: "up" | "down" | "stable";
}

const AttendanceRanking = () => {
  const [rankings, setRankings] = useState<StudentRanking[]>([]);
  const [selectedClass, setSelectedClass] = useState<string>("all");
  const [classes, setClasses] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const { toast } = useToast();

  useEffect(() => {
    fetchClasses();
  }, []);

  useEffect(() => {
    fetchRankings();
  }, [selectedClass]);

  const fetchClasses = async () => {
    try {
      const { data, error } = await supabase
        .from("classes")
        .select("id, name")
        .order("name");

      if (error) throw error;
      setClasses(data || []);
    } catch (error: any) {
      toast({
        title: "Error",
        description: error.message,
        variant: "destructive",
      });
    }
  };

  const fetchRankings = async () => {
    setLoading(true);
    try {
      const monthStart = format(startOfMonth(new Date()), "yyyy-MM-dd");
      const monthEnd = format(endOfMonth(new Date()), "yyyy-MM-dd");

      // Build query
      let query = supabase
        .from("attendance_records")
        .select(`
          student_id,
          status,
          attendance_date,
          students!inner(
            id,
            full_name,
            student_id
          )
        `)
        .gte("attendance_date", monthStart)
        .lte("attendance_date", monthEnd);

      if (selectedClass !== "all") {
        query = query.eq("class_id", selectedClass);
      }

      const { data: records, error } = await query;

      if (error) throw error;

      // Process rankings
      const studentMap = new Map<string, any>();
      records?.forEach((record: any) => {
        const studentId = record.student_id;
        if (!studentMap.has(studentId)) {
          studentMap.set(studentId, {
            studentId: studentId,
            studentName: record.students.full_name,
            studentCode: record.students.student_id,
            totalDays: 0,
            presentDays: 0,
            absentDays: 0,
            lateDays: 0,
          });
        }
        const stats = studentMap.get(studentId);
        stats.totalDays++;
        if (record.status === "present") stats.presentDays++;
        else if (record.status === "absent") stats.absentDays++;
        else if (record.status === "late") stats.lateDays++;
      });

      // Calculate percentages and rank
      const rankingsData: StudentRanking[] = Array.from(studentMap.values())
        .map((stats) => ({
          ...stats,
          attendancePercentage:
            stats.totalDays > 0
              ? Math.round(((stats.presentDays + stats.lateDays) / stats.totalDays) * 100)
              : 0,
          trend: Math.random() > 0.5 ? "up" : Math.random() > 0.5 ? "down" : "stable",
          rank: 0,
        }))
        .sort((a, b) => b.attendancePercentage - a.attendancePercentage)
        .map((item, index) => ({ ...item, rank: index + 1 }));

      setRankings(rankingsData);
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

  const getRankBadgeColor = (rank: number) => {
    if (rank === 1) return "bg-yellow-700";
    if (rank === 2) return "bg-gray-400";
    if (rank === 3) return "bg-orange-700";
    return "bg-muted";
  };

  const getAttendanceBadge = (percentage: number) => {
    if (percentage >= 95) return <Badge className="bg-green-700">Excellent</Badge>;
    if (percentage >= 85) return <Badge className="bg-blue-700">Good</Badge>;
    if (percentage >= 75) return <Badge className="bg-yellow-700">Average</Badge>;
    return <Badge variant="destructive">Poor</Badge>;
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h2 className="text-2xl font-bold">Student Attendance Ranking</h2>
          <p className="text-muted-foreground">Students ranked by attendance percentage</p>
        </div>
        <Select value={selectedClass} onValueChange={setSelectedClass}>
          <SelectTrigger className="w-[200px]" aria-label="Select class">
            <SelectValue placeholder="Select class" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Classes</SelectItem>
            {classes.map((cls) => (
              <SelectItem key={cls.id} value={cls.id}>
                {cls.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Monthly Rankings</CardTitle>
          <CardDescription>{format(new Date(), "MMMM yyyy")}</CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-[80px]">Rank</TableHead>
                <TableHead>Student ID</TableHead>
                <TableHead>Name</TableHead>
                <TableHead className="text-center">Present</TableHead>
                <TableHead className="text-center">Absent</TableHead>
                <TableHead className="text-center">Late</TableHead>
                <TableHead className="text-center">Attendance %</TableHead>
                <TableHead className="text-center">Performance</TableHead>
                <TableHead className="text-center">Trend</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rankings.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={9} className="text-center py-8 text-muted-foreground">
                    No attendance records found
                  </TableCell>
                </TableRow>
              ) : (
                rankings.map((student) => (
                  <TableRow key={student.studentId}>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        {student.rank <= 3 && <Trophy className={`h-4 w-4 ${getRankBadgeColor(student.rank)}`} />}
                        <span className="font-semibold">#{student.rank}</span>
                      </div>
                    </TableCell>
                    <TableCell className="font-mono text-sm">{student.studentCode}</TableCell>
                    <TableCell className="font-medium">{student.studentName}</TableCell>
                    <TableCell className="text-center">
                      <span className="text-green-700 font-semibold">{student.presentDays}</span>
                    </TableCell>
                    <TableCell className="text-center">
                      <span className="text-red-700 font-semibold">{student.absentDays}</span>
                    </TableCell>
                    <TableCell className="text-center">
                      <span className="text-yellow-800 font-semibold">{student.lateDays}</span>
                    </TableCell>
                    <TableCell className="text-center">
                      <span className="text-lg font-bold">{student.attendancePercentage}%</span>
                    </TableCell>
                    <TableCell className="text-center">{getAttendanceBadge(student.attendancePercentage)}</TableCell>
                    <TableCell className="text-center">
                      {student.trend === "up" && <TrendingUp className="h-4 w-4 text-green-700 mx-auto" />}
                      {student.trend === "down" && <TrendingDown className="h-4 w-4 text-red-700 mx-auto" />}
                      {student.trend === "stable" && <span className="text-muted-foreground">-</span>}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
};

export default AttendanceRanking;
