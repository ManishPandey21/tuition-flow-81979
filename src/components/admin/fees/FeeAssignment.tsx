import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Input } from "@/components/ui/input";
import { UserPlus, Users, Edit, Trash2, Search } from "lucide-react";
import { toast } from "@/hooks/use-toast";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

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

type StudentFee = {
  id: string;
  student_id: string;
  fee_structure_id: string;
  total_amount: number;
  discount_amount: number;
  final_amount: number;
  academic_year: string;
  student: {
    student_id: string;
    full_name: string;
    grade: string;
  };
  fee_structure: {
    name: string;
    academic_year: string;
  };
};

export const FeeAssignment = () => {
  const [structures, setStructures] = useState<FeeStructure[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [classes, setClasses] = useState<Class[]>([]);
  const [studentFees, setStudentFees] = useState<StudentFee[]>([]);
  const [isSingleOpen, setIsSingleOpen] = useState(false);
  const [isBulkOpen, setIsBulkOpen] = useState(false);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");

  const [selectedStructure, setSelectedStructure] = useState("");
  const [selectedStudent, setSelectedStudent] = useState("");
  const [selectedClass, setSelectedClass] = useState("");
  const [editingFee, setEditingFee] = useState<StudentFee | null>(null);
  const [deletingFeeId, setDeletingFeeId] = useState<string>("");

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    try {
      const [structuresRes, studentsRes, classesRes, feesRes] = await Promise.all([
        supabase.from("fee_structures").select("id, name, academic_year").eq("is_active", true),
        supabase.from("students").select("id, student_id, full_name, grade").eq("enrollment_status", "active"),
        supabase.from("classes").select("id, name, grade"),
        supabase.from("student_fees").select(`
          id,
          student_id,
          fee_structure_id,
          total_amount,
          discount_amount,
          final_amount,
          academic_year,
          student:students(student_id, full_name, grade),
          fee_structure:fee_structures(name, academic_year)
        `).order("created_at", { ascending: false }),
      ]);

      if (structuresRes.error) throw structuresRes.error;
      if (studentsRes.error) throw studentsRes.error;
      if (classesRes.error) throw classesRes.error;
      if (feesRes.error) throw feesRes.error;

      setStructures(structuresRes.data || []);
      setStudents(studentsRes.data || []);
      setClasses(classesRes.data || []);
      setStudentFees(feesRes.data as any || []);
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
      fetchData(); // Refresh the list
    } catch (error: any) {
      toast({
        title: "Error",
        description: error.message || "Failed to assign fee",
        variant: "destructive",
      });
    }
  };

  const updateFeeAssignment = async () => {
    if (!selectedStructure || !editingFee) {
      toast({
        title: "Validation Error",
        description: "Please select a fee structure",
        variant: "destructive",
      });
      return;
    }

    try {
      const totalAmount = await calculateFeeAmount(selectedStructure);
      const structure = structures.find(s => s.id === selectedStructure);

      const { error } = await supabase
        .from("student_fees")
        .update({
          fee_structure_id: selectedStructure,
          total_amount: totalAmount,
          final_amount: totalAmount - editingFee.discount_amount,
          academic_year: structure?.academic_year || new Date().getFullYear().toString(),
        })
        .eq("id", editingFee.id);

      if (error) throw error;

      toast({
        title: "Success",
        description: "Fee structure updated successfully",
      });

      setIsEditOpen(false);
      setEditingFee(null);
      setSelectedStructure("");
      fetchData(); // Refresh the list
    } catch (error: any) {
      toast({
        title: "Error",
        description: error.message || "Failed to update fee structure",
        variant: "destructive",
      });
    }
  };

  const deleteFeeAssignment = async () => {
    if (!deletingFeeId) return;

    try {
      const { error } = await supabase
        .from("student_fees")
        .delete()
        .eq("id", deletingFeeId);

      if (error) throw error;

      toast({
        title: "Success",
        description: "Fee assignment deleted successfully",
      });

      setIsDeleteOpen(false);
      setDeletingFeeId("");
      fetchData(); // Refresh the list
    } catch (error: any) {
      toast({
        title: "Error",
        description: error.message || "Failed to delete fee assignment",
        variant: "destructive",
      });
    }
  };

  const openEditDialog = (fee: StudentFee) => {
    setEditingFee(fee);
    setSelectedStructure(fee.fee_structure_id);
    setIsEditOpen(true);
  };

  const openDeleteDialog = (feeId: string) => {
    setDeletingFeeId(feeId);
    setIsDeleteOpen(true);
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
      fetchData(); // Refresh the list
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

  // Filter student fees based on search query
  const filteredStudentFees = studentFees.filter((fee) => {
    if (!searchQuery) return true;
    
    const query = searchQuery.toLowerCase();
    return (
      fee.student.student_id.toLowerCase().includes(query) ||
      fee.student.full_name.toLowerCase().includes(query) ||
      fee.student.grade.toLowerCase().includes(query) ||
      fee.fee_structure.name.toLowerCase().includes(query) ||
      fee.academic_year.includes(query)
    );
  });

  return (
    <div className="space-y-6">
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

      {/* Current Assignments Table */}
      <Card>
        <CardHeader>
          <CardTitle>Current Fee Assignments</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="mb-4">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <Input
                type="text"
                placeholder="Search by student ID, name, grade, fee structure, or year..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-10"
              />
            </div>
          </div>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Student ID</TableHead>
                <TableHead>Student Name</TableHead>
                <TableHead>Grade</TableHead>
                <TableHead>Fee Structure</TableHead>
                <TableHead>Academic Year</TableHead>
                <TableHead>Total Amount</TableHead>
                <TableHead>Discount</TableHead>
                <TableHead>Final Amount</TableHead>
                <TableHead>Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredStudentFees.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={9} className="text-center text-muted-foreground">
                    {searchQuery ? "No fee assignments match your search" : "No fee assignments found"}
                  </TableCell>
                </TableRow>
              ) : (
                filteredStudentFees.map((fee) => (
                  <TableRow key={fee.id}>
                    <TableCell>{fee.student.student_id}</TableCell>
                    <TableCell>{fee.student.full_name}</TableCell>
                    <TableCell>{fee.student.grade}</TableCell>
                    <TableCell>{fee.fee_structure.name}</TableCell>
                    <TableCell>{fee.academic_year}</TableCell>
                    <TableCell>₹{fee.total_amount.toFixed(2)}</TableCell>
                    <TableCell>₹{fee.discount_amount.toFixed(2)}</TableCell>
                    <TableCell className="font-semibold">₹{fee.final_amount.toFixed(2)}</TableCell>
                    <TableCell>
                      <div className="flex gap-2">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => openEditDialog(fee)}
                        >
                          <Edit className="w-4 h-4" />
                        </Button>
                        <Button
                          size="sm"
                          variant="destructive"
                          onClick={() => openDeleteDialog(fee.id)}
                        >
                          <Trash2 className="w-4 h-4" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* Edit Dialog */}
      <Dialog open={isEditOpen} onOpenChange={setIsEditOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Modify Fee Structure Assignment</DialogTitle>
          </DialogHeader>
          {editingFee && (
            <div className="space-y-4">
              <div className="bg-muted p-4 rounded-lg space-y-2">
                <p className="text-sm">
                  <strong>Student:</strong> {editingFee.student.student_id} - {editingFee.student.full_name}
                </p>
                <p className="text-sm">
                  <strong>Current Structure:</strong> {editingFee.fee_structure.name}
                </p>
              </div>

              <div>
                <Label>New Fee Structure</Label>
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

              <Button onClick={updateFeeAssignment} className="w-full">
                Update Fee Structure
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <AlertDialog open={isDeleteOpen} onOpenChange={setIsDeleteOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Are you sure?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete this fee assignment. This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={deleteFeeAssignment} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};
