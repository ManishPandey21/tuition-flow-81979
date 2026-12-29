import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";
import { format } from "date-fns";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Trophy } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { allRows } from "@/lib/allRows";
import { ATTENDANCE_RULE, attendanceByStudent, monthBounds } from "@/lib/attendance";

type StudentRanking = ReturnType<typeof attendanceByStudent>[number] & { rank: number };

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
      const { from: monthStart, to: monthEnd } = monthBounds(new Date());

      const records = await allRows((from, to) => {
        let query = supabase.from("attendance_records")
          .select("student_id, status, students!inner(full_name, student_id)")
          .gte("attendance_date", monthStart).lte("attendance_date", monthEnd);
        if (selectedClass !== "all") query = query.eq("class_id", selectedClass);
        return query.order("id").range(from, to);
      });

      // Students with the same percentage share a rank.
      const ranked = attendanceByStudent(records).filter((student) => student.counted > 0)
        .sort((a, b) => b.percentage - a.percentage || a.studentName.localeCompare(b.studentName));
      setRankings(ranked.map((student) => ({
        ...student,
        rank: ranked.findIndex((other) => other.percentage === student.percentage) + 1,
      })));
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
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-2xl font-bold">Student Attendance Ranking</h2>
          <p className="text-muted-foreground">Students ranked by attendance percentage. {ATTENDANCE_RULE}</p>
        </div>
        <Select value={selectedClass} onValueChange={setSelectedClass}>
          <SelectTrigger className="w-full shrink-0 sm:w-[200px]" aria-label="Select class">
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
              </TableRow>
            </TableHeader>
            <TableBody>
              {rankings.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={8} className="text-center py-8 text-muted-foreground">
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
                      <span className="text-green-700 font-semibold">{student.present}</span>
                    </TableCell>
                    <TableCell className="text-center">
                      <span className="text-red-700 font-semibold">{student.absent}</span>
                    </TableCell>
                    <TableCell className="text-center">
                      <span className="text-yellow-800 font-semibold">{student.late}</span>
                    </TableCell>
                    <TableCell className="text-center">
                      <span className="text-lg font-bold">{student.percentage}%</span>
                    </TableCell>
                    <TableCell className="text-center">{getAttendanceBadge(student.percentage)}</TableCell>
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
