import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { UserCog, Plus, X } from "lucide-react";
import { toast } from "@/hooks/use-toast";

type Teacher = {
  id: string;
  full_name: string;
  email: string;
  assigned_classes?: Class[];
};

type Class = {
  id: string;
  name: string;
  grade: string;
  section: string;
  academic_year: string;
  teacher_id?: string | null;
};

export const TeacherManagement = () => {
  const [teachers, setTeachers] = useState<Teacher[]>([]);
  const [classes, setClasses] = useState<Class[]>([]);
  const [selectedTeacher, setSelectedTeacher] = useState<Teacher | null>(null);
  const [selectedClassId, setSelectedClassId] = useState("");
  const [isAssignOpen, setIsAssignOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    fetchTeachersAndClasses();
  }, []);

  const fetchTeachersAndClasses = async () => {
    try {
      // Fetch all teachers
      const { data: teachersData, error: teachersError } = await supabase
        .from("teachers")
        .select("id, full_name, email")
        .order("full_name");

      if (teachersError) throw teachersError;

      // Fetch all classes
      const { data: classesData, error: classesError } = await supabase
        .from("classes")
        .select("id, name, grade, section, academic_year, teacher_id")
        .order("grade", { ascending: true });

      if (classesError) throw classesError;

      // Map classes to teachers
      const teachersWithClasses = (teachersData || []).map((teacher) => ({
        ...teacher,
        assigned_classes: (classesData || []).filter((cls) => cls.teacher_id === teacher.id),
      }));

      setTeachers(teachersWithClasses);
      setClasses(classesData || []);
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to load teachers and classes",
        variant: "destructive",
      });
    } finally {
      setIsLoading(false);
    }
  };

  const assignClassToTeacher = async () => {
    if (!selectedTeacher || !selectedClassId) return;

    try {
      const { error } = await supabase
        .from("classes")
        .update({ teacher_id: selectedTeacher.id })
        .eq("id", selectedClassId);

      if (error) throw error;

      toast({
        title: "Success",
        description: "Class assigned to teacher successfully",
      });

      setIsAssignOpen(false);
      setSelectedClassId("");
      fetchTeachersAndClasses();
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to assign class",
        variant: "destructive",
      });
    }
  };

  const unassignClassFromTeacher = async (classId: string) => {
    if (!confirm("Are you sure you want to unassign this class from the teacher?")) return;

    try {
      const { error } = await supabase
        .from("classes")
        .update({ teacher_id: null })
        .eq("id", classId);

      if (error) throw error;

      toast({
        title: "Success",
        description: "Class unassigned from teacher",
      });

      fetchTeachersAndClasses();
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to unassign class",
        variant: "destructive",
      });
    }
  };

  const getAvailableClassesForTeacher = (teacherId: string) => {
    return classes.filter((cls) => !cls.teacher_id || cls.teacher_id === teacherId);
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="animate-spin w-8 h-8 border-4 border-primary border-t-transparent rounded-full"></div>
      </div>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <UserCog className="w-5 h-5" />
          Teacher Management
        </CardTitle>
      </CardHeader>
      <CardContent>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Teacher Name</TableHead>
              <TableHead>Email</TableHead>
              <TableHead>Assigned Classes</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {teachers.length === 0 ? (
              <TableRow>
                <TableCell colSpan={4} className="text-center py-8 text-muted-foreground">
                  No teachers found
                </TableCell>
              </TableRow>
            ) : (
              teachers.map((teacher) => (
                <TableRow key={teacher.id}>
                  <TableCell className="font-medium">{teacher.full_name}</TableCell>
                  <TableCell>{teacher.email}</TableCell>
                  <TableCell>
                    <div className="flex flex-wrap gap-2">
                      {teacher.assigned_classes && teacher.assigned_classes.length > 0 ? (
                        teacher.assigned_classes.map((cls) => (
                          <Badge key={cls.id} variant="secondary" className="gap-2">
                            {cls.name} (Grade {cls.grade}-{cls.section})
                            <button
                              type="button"
                              className="rounded-sm p-1.5 -m-1 hover:text-destructive"
                              aria-label={`Unassign ${cls.name} from ${teacher.full_name}`}
                              onClick={() => unassignClassFromTeacher(cls.id)}
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </Badge>
                        ))
                      ) : (
                        <span className="text-muted-foreground text-sm">No classes assigned</span>
                      )}
                    </div>
                  </TableCell>
                  <TableCell className="text-right">
                    <Dialog
                      open={isAssignOpen && selectedTeacher?.id === teacher.id}
                      onOpenChange={(open) => {
                        setIsAssignOpen(open);
                        if (open) {
                          setSelectedTeacher(teacher);
                          setSelectedClassId("");
                        }
                      }}
                    >
                      <DialogTrigger asChild>
                        <Button variant="outline" size="sm">
                          <Plus className="w-4 h-4 mr-1" />
                          Assign Class
                        </Button>
                      </DialogTrigger>
                      <DialogContent>
                        <DialogHeader>
                          <DialogTitle>Assign Class to {teacher.full_name}</DialogTitle>
                        </DialogHeader>
                        <div className="space-y-4">
                          <div>
                            <Select value={selectedClassId} onValueChange={setSelectedClassId}>
                              <SelectTrigger aria-label="Select a class">
                                <SelectValue placeholder="Select a class..." />
                              </SelectTrigger>
                              <SelectContent>
                                {getAvailableClassesForTeacher(teacher.id).map((cls) => (
                                  <SelectItem key={cls.id} value={cls.id}>
                                    {cls.name} - Grade {cls.grade} {cls.section} ({cls.academic_year})
                                  </SelectItem>
                                ))}
                                {getAvailableClassesForTeacher(teacher.id).length === 0 && (
                                  <div className="px-2 py-6 text-center text-sm text-muted-foreground">
                                    No available classes
                                  </div>
                                )}
                              </SelectContent>
                            </Select>
                          </div>
                          <Button
                            onClick={assignClassToTeacher}
                            className="w-full"
                            disabled={!selectedClassId}
                          >
                            Assign Class
                          </Button>
                        </div>
                      </DialogContent>
                    </Dialog>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
};
