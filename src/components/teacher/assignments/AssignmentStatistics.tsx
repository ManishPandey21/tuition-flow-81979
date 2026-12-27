import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { CheckCircle, Clock, AlertCircle, TrendingUp } from "lucide-react";

interface AssignmentStatisticsProps {
  assignmentId: string;
}

const AssignmentStatistics = ({ assignmentId }: AssignmentStatisticsProps) => {
  const { data: stats } = useQuery({
    queryKey: ["assignment-stats", assignmentId],
    queryFn: async () => {
      const { data: submissions, error } = await supabase
        .from("assignment_submissions")
        .select("*")
        .eq("assignment_id", assignmentId);

      if (error) throw error;

      const total = submissions.length;
      const graded = submissions.filter(s => s.marks_obtained !== null).length;
      const onTime = submissions.filter(s => s.status === "submitted").length;
      const late = submissions.filter(s => s.status === "late").length;
      
      const avgMarks = submissions
        .filter(s => s.marks_obtained !== null)
        .reduce((sum, s) => sum + (s.marks_obtained || 0), 0) / graded || 0;

      return {
        total,
        graded,
        onTime,
        late,
        avgMarks: avgMarks.toFixed(2),
        completionRate: total > 0 ? (graded / total) * 100 : 0,
      };
    },
    enabled: !!assignmentId,
  });

  if (!stats) return null;

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
          <CardTitle className="text-sm font-medium">Total Submissions</CardTitle>
          <CheckCircle className="h-4 w-4 text-muted-foreground" />
        </CardHeader>
        <CardContent>
          <div className="text-2xl font-bold">{stats.total}</div>
          <Progress value={stats.completionRate} className="mt-2" />
          <p className="text-xs text-muted-foreground mt-1">
            {stats.completionRate.toFixed(0)}% completion rate
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
          <CardTitle className="text-sm font-medium">Graded</CardTitle>
          <CheckCircle className="h-4 w-4 text-green-700" />
        </CardHeader>
        <CardContent>
          <div className="text-2xl font-bold text-green-700">{stats.graded}</div>
          <p className="text-xs text-muted-foreground mt-1">
            {stats.total - stats.graded} pending
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
          <CardTitle className="text-sm font-medium">On Time</CardTitle>
          <Clock className="h-4 w-4 text-blue-700" />
        </CardHeader>
        <CardContent>
          <div className="text-2xl font-bold text-blue-700">{stats.onTime}</div>
          <p className="text-xs text-muted-foreground mt-1">
            <span className="text-orange-700">{stats.late}</span> late submissions
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
          <CardTitle className="text-sm font-medium">Average Marks</CardTitle>
          <TrendingUp className="h-4 w-4 text-purple-700" />
        </CardHeader>
        <CardContent>
          <div className="text-2xl font-bold text-purple-700">{stats.avgMarks}</div>
          <p className="text-xs text-muted-foreground mt-1">
            Class average
          </p>
        </CardContent>
      </Card>
    </div>
  );
};

export default AssignmentStatistics;