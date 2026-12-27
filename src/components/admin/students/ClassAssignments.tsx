import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { BookOpen, Users, Calendar } from "lucide-react";
import { toast } from "@/hooks/use-toast";

type ClassAssignment = {
  id: string;
  class_id: string;
  enrolled_date: string;
  class: {
    name: string;
    grade: string;
    section: string;
    academic_year: string;
    teacher: {
      full_name: string;
    } | null;
  };
};

type ClassAssignmentsProps = {
  studentId: string;
};

export const ClassAssignments = ({ studentId }: ClassAssignmentsProps) => {
  const [assignments, setAssignments] = useState<ClassAssignment[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    fetchClassAssignments();
  }, [studentId]);

  const fetchClassAssignments = async () => {
    try {
      const { data, error } = await supabase
        .from("student_classes")
        .select(`
          id,
          class_id,
          enrolled_date,
          class:classes(
            name,
            grade,
            section,
            academic_year,
            teacher:teachers(
              full_name
            )
          )
        `)
        .eq("student_id", studentId)
        .order("enrolled_date", { ascending: false });

      if (error) throw error;
      setAssignments(data as any || []);
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to load class assignments",
        variant: "destructive",
      });
    } finally {
      setIsLoading(false);
    }
  };

  if (isLoading) {
    return (
      <Card>
        <CardContent className="flex items-center justify-center py-12">
          <div className="animate-spin w-8 h-8 border-4 border-primary border-t-transparent rounded-full"></div>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      {/* Summary Cards */}
      <div className="grid md:grid-cols-3 gap-4">
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center gap-3">
              <div className="p-3 rounded-lg bg-primary/10">
                <BookOpen className="w-6 h-6 text-primary" />
              </div>
              <div>
                <p className="text-sm text-muted-foreground">Total Classes</p>
                <p className="text-2xl font-bold">{assignments.length}</p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center gap-3">
              <div className="p-3 rounded-lg bg-accent/10">
                <Users className="w-6 h-6 text-accent" />
              </div>
              <div>
                <p className="text-sm text-muted-foreground">Active Classes</p>
                <p className="text-2xl font-bold">{assignments.length}</p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center gap-3">
              <div className="p-3 rounded-lg bg-secondary/10">
                <Calendar className="w-6 h-6 text-secondary" />
              </div>
              <div>
                <p className="text-sm text-muted-foreground">Academic Year</p>
                <p className="text-2xl font-bold">
                  {assignments[0]?.class?.academic_year || "N/A"}
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Class Assignments Table */}
      <Card>
        <CardHeader>
          <CardTitle>Assigned Classes</CardTitle>
        </CardHeader>
        <CardContent>
          {assignments.length === 0 ? (
            <div className="text-center py-12">
              <BookOpen className="w-16 h-16 mx-auto text-muted-foreground mb-4" />
              <p className="text-muted-foreground">No class assignments found</p>
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Class Name</TableHead>
                  <TableHead>Grade</TableHead>
                  <TableHead>Section</TableHead>
                  <TableHead>Academic Year</TableHead>
                  <TableHead>Class Teacher</TableHead>
                  <TableHead>Enrolled Date</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {assignments.map((assignment) => (
                  <TableRow key={assignment.id}>
                    <TableCell className="font-medium">
                      {assignment.class.name}
                    </TableCell>
                    <TableCell>Grade {assignment.class.grade}</TableCell>
                    <TableCell>
                      {assignment.class.section || "N/A"}
                    </TableCell>
                    <TableCell>{assignment.class.academic_year}</TableCell>
                    <TableCell>
                      {assignment.class.teacher?.full_name || "Not Assigned"}
                    </TableCell>
                    <TableCell>
                      {new Date(assignment.enrolled_date).toLocaleDateString()}
                    </TableCell>
                    <TableCell>
                      <Badge className="bg-green-500/10 text-green-700">
                        Active
                      </Badge>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
};
