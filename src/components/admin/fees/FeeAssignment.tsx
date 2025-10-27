import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { UserPlus, Users } from "lucide-react";
import { toast } from "@/hooks/use-toast";

type FeeStructure = {
  id: string;
  name: string;
  academic_year: string;
};

type Student = {
  id: string;
  student_id: string;
  full_name: string;
  grade: string;
};

type Class = {
  id: string;
  name: string;
  grade: string;
};

export const FeeAssignment = () => {
  const [structures, setStructures] = useState<FeeStructure[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [classes, setClasses] = useState<Class[]>([]);
  const [isSingleOpen, setIsSingleOpen] = useState(false);
  const [isBulkOpen, setIsBulkOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  const [selectedStructure, setSelectedStructure] = useState("");
  const [selectedStudent, setSelectedStudent] = useState("");
  const [selectedClass, setSelectedClass] = useState("");

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    try {
      const [structuresRes, studentsRes, classesRes] = await Promise.all([
        supabase.from("fee_structures").select("id, name, academic_year").eq("is_active", true),
        supabase.from("students").select("id, student_id, full_name, grade").eq("enrollment_status", "active"),
        supabase.from("classes").select("id, name, grade"),
      ]);

      if (structuresRes.error) throw structuresRes.error;
      if (studentsRes.error) throw studentsRes.error;
      if (classesRes.error) throw classesRes.error;

      setStructures(structuresRes.data || []);
      setStudents(studentsRes.data || []);
      setClasses(classesRes.data || []);
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to load data",
        variant: "destructive",
      });
    } finally {
      setIsLoading(false);
    }
  };

  const calculateFeeAmount = async (structureId: string) => {
    const { data, error } = await supabase
      .from("fee_structure_items")
      .select("amount")
      .eq("fee_structure_id", structureId);

    if (error || !data) return 0;
    return data.reduce((sum, item) => sum + parseFloat(item.amount.toString()), 0);
  };

  const assignToStudent = async () => {
    if (!selectedStructure || !selectedStudent) {
      toast({
        title: "Validation Error",
        description: "Please select both fee structure and student",
        variant: "destructive",
      });
      return;
    }

    try {
      const totalAmount = await calculateFeeAmount(selectedStructure);
      const structure = structures.find(s => s.id === selectedStructure);

      const { error } = await supabase.from("student_fees").insert([
        {
          student_id: selectedStudent,
          fee_structure_id: selectedStructure,
          total_amount: totalAmount,
          discount_amount: 0,
          final_amount: totalAmount,
          academic_year: structure?.academic_year || new Date().getFullYear().toString(),
        },
      ]);

      if (error) throw error;

      toast({
        title: "Success",
        description: "Fee assigned to student",
      });

      setIsSingleOpen(false);
      setSelectedStructure("");
      setSelectedStudent("");
    } catch (error: any) {
      toast({
        title: "Error",
        description: error.message || "Failed to assign fee",
        variant: "destructive",
      });
    }
  };

  const bulkAssignToClass = async () => {
    if (!selectedStructure || !selectedClass) {
      toast({
        title: "Validation Error",
        description: "Please select both fee structure and class",
        variant: "destructive",
      });
      return;
    }

    try {
      const { data: classStudents, error: fetchError } = await supabase
        .from("student_classes")
        .select("student_id")
        .eq("class_id", selectedClass);

      if (fetchError) throw fetchError;

      const totalAmount = await calculateFeeAmount(selectedStructure);
      const structure = structures.find(s => s.id === selectedStructure);

      const assignments = (classStudents || []).map(cs => ({
        student_id: cs.student_id,
        fee_structure_id: selectedStructure,
        total_amount: totalAmount,
        discount_amount: 0,
        final_amount: totalAmount,
        academic_year: structure?.academic_year || new Date().getFullYear().toString(),
      }));

      const { error } = await supabase.from("student_fees").insert(assignments);

      if (error) throw error;

      toast({
        title: "Success",
        description: `Fee assigned to ${assignments.length} students`,
      });

      setIsBulkOpen(false);
      setSelectedStructure("");
      setSelectedClass("");
    } catch (error: any) {
      toast({
        title: "Error",
        description: error.message || "Failed to bulk assign fees",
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
    <div className="grid md:grid-cols-2 gap-6">
      <Card>
        <CardHeader>
          <CardTitle>Assign to Individual Student</CardTitle>
        </CardHeader>
        <CardContent>
          <Dialog open={isSingleOpen} onOpenChange={setIsSingleOpen}>
            <DialogTrigger asChild>
              <Button className="w-full">
                <UserPlus className="w-4 h-4 mr-2" />
                Assign Fee to Student
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Assign Fee Structure</DialogTitle>
              </DialogHeader>
              <div className="space-y-4">
                <div>
                  <Label>Fee Structure</Label>
                  <Select value={selectedStructure} onValueChange={setSelectedStructure}>
                    <SelectTrigger>
                      <SelectValue placeholder="Select fee structure" />
                    </SelectTrigger>
                    <SelectContent>
                      {structures.map((structure) => (
                        <SelectItem key={structure.id} value={structure.id}>
                          {structure.name} ({structure.academic_year})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div>
                  <Label>Student</Label>
                  <Select value={selectedStudent} onValueChange={setSelectedStudent}>
                    <SelectTrigger>
                      <SelectValue placeholder="Select student" />
                    </SelectTrigger>
                    <SelectContent>
                      {students.map((student) => (
                        <SelectItem key={student.id} value={student.id}>
                          {student.student_id} - {student.full_name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <Button onClick={assignToStudent} className="w-full">
                  Assign Fee
                </Button>
              </div>
            </DialogContent>
          </Dialog>

          <p className="text-sm text-muted-foreground mt-4">
            Assign fee structures to individual students one at a time.
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Bulk Assign to Class</CardTitle>
        </CardHeader>
        <CardContent>
          <Dialog open={isBulkOpen} onOpenChange={setIsBulkOpen}>
            <DialogTrigger asChild>
              <Button className="w-full">
                <Users className="w-4 h-4 mr-2" />
                Bulk Assign to Class
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Bulk Fee Assignment</DialogTitle>
              </DialogHeader>
              <div className="space-y-4">
                <div>
                  <Label>Fee Structure</Label>
                  <Select value={selectedStructure} onValueChange={setSelectedStructure}>
                    <SelectTrigger>
                      <SelectValue placeholder="Select fee structure" />
                    </SelectTrigger>
                    <SelectContent>
                      {structures.map((structure) => (
                        <SelectItem key={structure.id} value={structure.id}>
                          {structure.name} ({structure.academic_year})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div>
                  <Label>Class</Label>
                  <Select value={selectedClass} onValueChange={setSelectedClass}>
                    <SelectTrigger>
                      <SelectValue placeholder="Select class" />
                    </SelectTrigger>
                    <SelectContent>
                      {classes.map((cls) => (
                        <SelectItem key={cls.id} value={cls.id}>
                          {cls.name} - Grade {cls.grade}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <Button onClick={bulkAssignToClass} className="w-full">
                  Bulk Assign Fee
                </Button>
              </div>
            </DialogContent>
          </Dialog>

          <p className="text-sm text-muted-foreground mt-4">
            Assign fee structures to all students in a class at once.
          </p>
        </CardContent>
      </Card>
    </div>
  );
};
