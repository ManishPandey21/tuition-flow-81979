import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Plus, Users, Trash2, Clock, Calendar, UserCog } from "lucide-react";
import { toast } from "@/hooks/use-toast";
import { Checkbox } from "@/components/ui/checkbox";

type Class = {
  id: string;
  name: string;
  grade: string;
  section: string;
  academic_year: string;
  teacher_id?: string;
  class_timings?: string;
  weekdays?: string[];
  student_count?: number;
  teacher_name?: string;
};

type Teacher = {
  id: string;
  full_name: string;
  email: string;
};

type Student = {
  id: string;
  student_id: string;
  full_name: string;
  grade: string;
};

export const ClassManagement = () => {
  const [classes, setClasses] = useState<Class[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [teachers, setTeachers] = useState<Teacher[]>([]);
  const [selectedClass, setSelectedClass] = useState<Class | null>(null);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [isAssignOpen, setIsAssignOpen] = useState(false);
  const [isAssignTeacherOpen, setIsAssignTeacherOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  const [newClass, setNewClass] = useState({
    name: "",
    grade: "",
    section: "",
    academic_year: new Date().getFullYear().toString(),
    class_timings: "",
    weekdays: [] as string[],
    teacher_id: "none",
  });

  const weekdayOptions = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

  const [selectedStudentId, setSelectedStudentId] = useState("");

  useEffect(() => {
    fetchClasses();
    fetchStudents();
    fetchTeachers();
  }, []);

  const fetchClasses = async () => {
    try {
      const { data: classData, error } = await supabase
        .from("classes")
        .select(`
          *,
          teachers (
            id,
            full_name
          )
        `)
        .order("grade", { ascending: true });

      if (error) throw error;

      const classesWithCount = await Promise.all(
        (classData || []).map(async (cls: any) => {
          const { count } = await supabase
            .from("student_classes")
            .select("*", { count: "exact", head: true })
            .eq("class_id", cls.id);

          return { 
            ...cls, 
            student_count: count || 0,
            teacher_name: cls.teachers?.full_name
          };
        })
      );

      setClasses(classesWithCount);
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to load classes",
        variant: "destructive",
      });
    } finally {
      setIsLoading(false);
    }
  };

  const fetchStudents = async () => {
    try {
      const { data, error } = await supabase
        .from("students")
        .select("id, student_id, full_name, grade")
        .eq("enrollment_status", "active")
        .order("full_name");

      if (error) throw error;
      setStudents(data || []);
    } catch (error) {
      console.error("Failed to load students:", error);
    }
  };

  const fetchTeachers = async () => {
    try {
      const { data, error } = await supabase
        .from("teachers")
        .select("id, full_name, email")
        .order("full_name");

      if (error) throw error;
      setTeachers(data || []);
    } catch (error) {
      console.error("Failed to load teachers:", error);
    }
  };

  const createClass = async () => {
    try {
      const classData = {
        ...newClass,
        teacher_id: newClass.teacher_id === "none" ? null : (newClass.teacher_id || null), // Allow null if no teacher selected
      };
      
      const { error } = await supabase.from("classes").insert([classData]);

      if (error) throw error;

      toast({
        title: "Success",
        description: "Class created successfully",
      });

      setIsCreateOpen(false);
      setNewClass({ 
        name: "", 
        grade: "", 
        section: "", 
        academic_year: new Date().getFullYear().toString(),
        class_timings: "",
        weekdays: [],
        teacher_id: "none",
      });
      fetchClasses();
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to create class",
        variant: "destructive",
      });
    }
  };

  const assignStudent = async () => {
    if (!selectedClass || !selectedStudentId) return;

    try {
      const { error } = await supabase.from("student_classes").insert([
        {
          student_id: selectedStudentId,
          class_id: selectedClass.id,
        },
      ]);

      if (error) throw error;

      toast({
        title: "Success",
        description: "Student assigned to class",
      });

      setIsAssignOpen(false);
      setSelectedStudentId("");
      fetchClasses();
    } catch (error: any) {
      toast({
        title: "Error",
        description: error.message || "Failed to assign student",
        variant: "destructive",
      });
    }
  };

  const assignTeacher = async (teacherId: string) => {
    if (!selectedClass) return;

    try {
      const { error } = await supabase
        .from("classes")
        .update({ teacher_id: teacherId })
        .eq("id", selectedClass.id);

      if (error) throw error;

      toast({
        title: "Success",
        description: "Teacher assigned to class successfully",
      });

      setIsAssignTeacherOpen(false);
      fetchClasses();
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to assign teacher",
        variant: "destructive",
      });
    }
  };

  const removeClass = async (classId: string) => {
    if (!confirm("Are you sure? This will remove all student assignments.")) return;

    try {
      await supabase.from("student_classes").delete().eq("class_id", classId);
      const { error } = await supabase.from("classes").delete().eq("id", classId);

      if (error) throw error;

      toast({
        title: "Success",
        description: "Class removed successfully",
      });

      fetchClasses();
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to remove class",
        variant: "destructive",
      });
    }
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
      <CardHeader className="flex flex-row items-center justify-between">
        <CardTitle>Class Management</CardTitle>
        <Dialog open={isCreateOpen} onOpenChange={setIsCreateOpen}>
          <DialogTrigger asChild>
            <Button>
              <Plus className="w-4 h-4 mr-2" />
              Create Class
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Create New Class</DialogTitle>
            </DialogHeader>
            <div className="space-y-4">
              <div>
                <Label>Class Name</Label>
                <Input
                  value={newClass.name}
                  onChange={(e) => setNewClass({ ...newClass, name: e.target.value })}
                  placeholder="e.g., Mathematics A"
                />
              </div>
              <div>
                <Label>Grade</Label>
                <Select value={newClass.grade} onValueChange={(v) => setNewClass({ ...newClass, grade: v })}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {["1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12"].map((g) => (
                      <SelectItem key={g} value={g}>
                        Grade {g}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>Section</Label>
                <Input
                  value={newClass.section}
                  onChange={(e) => setNewClass({ ...newClass, section: e.target.value })}
                  placeholder="e.g., A, B, C"
                />
              </div>
              <div>
                <Label>Academic Year</Label>
                <Input
                  value={newClass.academic_year}
                  onChange={(e) => setNewClass({ ...newClass, academic_year: e.target.value })}
                  placeholder="e.g., 2024"
                />
              </div>
              <div>
                <Label>Class Timings</Label>
                <Input
                  value={newClass.class_timings}
                  onChange={(e) => setNewClass({ ...newClass, class_timings: e.target.value })}
                  placeholder="e.g., 09:00 AM - 10:00 AM"
                />
              </div>
              <div>
                <Label>Weekdays</Label>
                <div className="grid grid-cols-2 gap-3 mt-2">
                  {weekdayOptions.map((day) => (
                    <div key={day} className="flex items-center space-x-2">
                      <Checkbox
                        id={day}
                        checked={newClass.weekdays.includes(day)}
                        onCheckedChange={(checked) => {
                          if (checked) {
                            setNewClass({ ...newClass, weekdays: [...newClass.weekdays, day] });
                          } else {
                            setNewClass({ 
                              ...newClass, 
                              weekdays: newClass.weekdays.filter(d => d !== day) 
                            });
                          }
                        }}
                      />
                      <Label htmlFor={day} className="cursor-pointer font-normal">
                        {day}
                      </Label>
                    </div>
                  ))}
                </div>
              </div>
              <div>
                <Label>Assign Teacher (Optional)</Label>
                <Select value={newClass.teacher_id} onValueChange={(v) => setNewClass({ ...newClass, teacher_id: v })}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select a teacher..." />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">No teacher assigned</SelectItem>
                    {teachers.map((teacher) => (
                      <SelectItem key={teacher.id} value={teacher.id}>
                        {teacher.full_name} ({teacher.email})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <Button onClick={createClass} className="w-full">
                Create Class
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      </CardHeader>
      <CardContent>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Class Name</TableHead>
              <TableHead>Grade</TableHead>
              <TableHead>Section</TableHead>
              <TableHead>Academic Year</TableHead>
              <TableHead>Teacher</TableHead>
              <TableHead>Class Timings</TableHead>
              <TableHead>Weekdays</TableHead>
              <TableHead>Students</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {classes.length === 0 ? (
              <TableRow>
                <TableCell colSpan={9} className="text-center py-8 text-muted-foreground">
                  No classes found. Create your first class to get started.
                </TableCell>
              </TableRow>
            ) : (
              classes.map((cls) => (
                <TableRow key={cls.id}>
                  <TableCell className="font-medium">{cls.name}</TableCell>
                  <TableCell>Grade {cls.grade}</TableCell>
                  <TableCell>{cls.section}</TableCell>
                  <TableCell>{cls.academic_year}</TableCell>
                  <TableCell>
                    <div className="flex flex-col gap-1">
                      <span className="text-sm">{cls.teacher_name || "Not assigned"}</span>
                      <Button
                        variant="link"
                        size="sm"
                        className="h-auto p-0 text-xs"
                        onClick={() => {
                          setSelectedClass(cls);
                          setIsAssignTeacherOpen(true);
                        }}
                      >
                        {cls.teacher_name ? "Change" : "Assign Teacher"}
                      </Button>
                    </div>
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center gap-1 text-sm">
                      <Clock className="w-3 h-3" />
                      {cls.class_timings || "Not set"}
                    </div>
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center gap-1 text-sm">
                      <Calendar className="w-3 h-3" />
                      {cls.weekdays && cls.weekdays.length > 0 
                        ? cls.weekdays.map(d => d.slice(0, 3)).join(", ")
                        : "Not set"}
                    </div>
                  </TableCell>
                  <TableCell>{cls.student_count || 0}</TableCell>
                  <TableCell className="text-right space-x-2">
                    <Dialog open={isAssignOpen && selectedClass?.id === cls.id} onOpenChange={(open) => {
                      setIsAssignOpen(open);
                      if (open) setSelectedClass(cls);
                    }}>
                      <DialogTrigger asChild>
                        <Button variant="outline" size="sm">
                          <Users className="w-4 h-4 mr-1" />
                          Assign
                        </Button>
                      </DialogTrigger>
                      <DialogContent>
                        <DialogHeader>
                          <DialogTitle>Assign Student to {cls.name}</DialogTitle>
                        </DialogHeader>
                        <div className="space-y-4">
                          <div>
                            <Label>Select Student</Label>
                            <Select value={selectedStudentId} onValueChange={setSelectedStudentId}>
                              <SelectTrigger>
                                <SelectValue placeholder="Choose a student..." />
                              </SelectTrigger>
                              <SelectContent>
                                {students
                                  .filter((s) => s.grade === cls.grade)
                                  .map((student) => (
                                    <SelectItem key={student.id} value={student.id}>
                                      {student.student_id} - {student.full_name}
                                    </SelectItem>
                                  ))}
                              </SelectContent>
                            </Select>
                          </div>
                          <Button onClick={assignStudent} className="w-full" disabled={!selectedStudentId}>
                            Assign to Class
                          </Button>
                        </div>
                      </DialogContent>
                    </Dialog>
                    <Button variant="ghost" size="sm" onClick={() => removeClass(cls.id)}>
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>

        {/* Assign Teacher Dialog */}
        <Dialog open={isAssignTeacherOpen} onOpenChange={setIsAssignTeacherOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Assign Teacher to {selectedClass?.name}</DialogTitle>
            </DialogHeader>
            <div className="space-y-4">
              <div>
                <Label>Select Teacher</Label>
                <Select onValueChange={assignTeacher}>
                  <SelectTrigger>
                    <SelectValue placeholder="Choose a teacher..." />
                  </SelectTrigger>
                  <SelectContent>
                    {teachers.map((teacher) => (
                      <SelectItem key={teacher.id} value={teacher.id}>
                        {teacher.full_name} ({teacher.email})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      </CardContent>
    </Card>
  );
};
