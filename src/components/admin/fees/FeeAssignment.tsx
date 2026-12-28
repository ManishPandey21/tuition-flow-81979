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
import { Checkbox } from "@/components/ui/checkbox";
import { format } from "date-fns";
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
import { allRows } from "@/lib/allRows";
import { frequencyName } from "@/lib/feeBalance";
import { dateText } from "@/lib/feeDocuments";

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
  monthly_fee: number | null;
};

type Class = {
  id: string;
  name: string;
  grade: string;
};

type StudentFee = {
  id: string;
  billing_month: string | null;
  student_id: string;
  fee_structure_id: string;
  total_amount: number;
  discount_amount: number;
  final_amount: number;
  academic_year: string;
  due_date: string;
  billing_frequency: string | null;
  late_fee_amount: number;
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
  const [assignedAmount, setAssignedAmount] = useState("");
  const [editedDiscount, setEditedDiscount] = useState("0");
  const [editedLateFee, setEditedLateFee] = useState("0");
  const [editedDueDate, setEditedDueDate] = useState("");
  const [planAmounts, setPlanAmounts] = useState<Record<string, string>>({});
  const [isSaving, setIsSaving] = useState(false);
  const [isAmountLoading, setIsAmountLoading] = useState(false);
  const [useMonthlyFees, setUseMonthlyFees] = useState(true);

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
      const [structuresRes, studentRows, classesRes, feeRows] = await Promise.all([
        supabase.from("fee_structures").select("id, name, academic_year").eq("is_active", true),
        allRows((from, to) =>
          supabase.from("students").select("id, student_id, full_name, grade, monthly_fee").eq("enrollment_status", "active").order("full_name").order("id").range(from, to)),
        supabase.from("classes").select("id, name, grade"),
        allRows((from, to) => supabase.from("student_fees").select(`
          id,
          student_id,
          fee_structure_id,
          total_amount,
          discount_amount,
          final_amount,
          billing_month,
          academic_year,
          due_date,
          billing_frequency,
          late_fee_amount,
          student:students(student_id, full_name, grade),
          fee_structure:fee_structures(name, academic_year)
        `).order("created_at", { ascending: false }).order("id").range(from, to)),
      ]);

      if (structuresRes.error) throw structuresRes.error;
      if (classesRes.error) throw classesRes.error;

      setStructures(structuresRes.data || []);
      setStudents(studentRows);
      setClasses(classesRes.data || []);
      setStudentFees(feeRows as any);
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

  /** What the plan would charge, one amount for each frequency in it. */
  const getPlanAmounts = async (structureId: string, student?: Student) => {
    const { data, error } = await supabase
      .from("fee_structure_items").select("amount, frequency, fee_type").eq("fee_structure_id", structureId);
    if (error) throw error;
    const amounts: Record<string, string> = {};
    for (const frequency of ["monthly", "quarterly", "annual", "one_time"]) {
      const items = data.filter((item) => item.frequency === frequency);
      if (!items.length) continue;
      const saved = frequency === "monthly" && items.every((item) => item.fee_type === "tuition") ? student?.monthly_fee : null;
      amounts[frequency] = String(saved ?? items.reduce((sum, item) => sum + Number(item.amount), 0));
    }
    return amounts;
  };

  useEffect(() => {
    if (!isSingleOpen || !selectedStructure) return;
    let cancelled = false;
    setIsAmountLoading(true);
    setPlanAmounts({});
    void getPlanAmounts(selectedStructure, students.find((entry) => entry.id === selectedStudent)).then((amounts) => {
      if (!cancelled) setPlanAmounts(amounts);
    }).catch(() => {
      if (!cancelled) toast({ title: "Error", description: "Could not load the fee amount", variant: "destructive" });
    }).finally(() => { if (!cancelled) setIsAmountLoading(false); });
    return () => { cancelled = true; };
  }, [isSingleOpen, selectedStructure, selectedStudent, students]);

  /** A money field as a number, or null after telling the user what is wrong. */
  const readAmount = (text: string, label: string) => {
    const amount = Number(text);
    if (text.trim() && Number.isFinite(amount) && amount >= 0 && Math.abs(amount * 100 - Math.round(amount * 100)) < 0.00001) return amount;
    toast({ title: "Check the amount", description: `${label} must be 0 or more, with at most two decimal places`, variant: "destructive" });
    return null;
  };

  const assignToStudent = async () => {
    if (isSaving || isAmountLoading) return;
    if (!selectedStructure || !selectedStudent) {
      toast({
        title: "Validation Error",
        description: "Please select both fee structure and student",
        variant: "destructive",
      });
      return;
    }

    const amounts: Record<string, number> = {};
    for (const [frequency, text] of Object.entries(planAmounts)) {
      const amount = readAmount(text, `${frequencyName(frequency)} amount`);
      if (amount === null) return;
      amounts[frequency] = amount;
    }
    setIsSaving(true);
    try {
      const { data: added, error } = await supabase.rpc("assign_fee_plan", { p_structure: selectedStructure, p_students: [selectedStudent], p_amounts: amounts });

      if (error) throw error;
      if (!added) {
        toast({ title: "Nothing new to charge", description: "This student already has these charges, or every amount is 0. Edit the charge in the list below instead.", variant: "destructive" });
        return;
      }

      toast({
        title: "Success",
        description: added === 1 ? "1 charge added" : `${added} charges added`,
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
    } finally { setIsSaving(false); }
  };

  const updateFeeAssignment = async () => {
    if (isSaving) return;
    if (!selectedStructure || !editingFee) {
      toast({
        title: "Validation Error",
        description: "Please select a fee structure",
        variant: "destructive",
      });
      return;
    }

    const totalAmount = readAmount(assignedAmount, "The fee");
    if (totalAmount === null) return;
    const discount = readAmount(editedDiscount, "The discount");
    if (discount === null) return;
    const lateFee = readAmount(editedLateFee, "The late fee");
    if (lateFee === null) return;
    if (discount > totalAmount || !editedDueDate) {
      toast({ title: "Check the fee", description: editedDueDate ? "The discount cannot be more than the fee" : "Choose a due date", variant: "destructive" });
      return;
    }
    setIsSaving(true);
    try {
      const structure = structures.find(s => s.id === selectedStructure);

      const { error } = await supabase
        .from("student_fees")
        .update({
          fee_structure_id: selectedStructure,
          total_amount: totalAmount,
          discount_amount: discount,
          late_fee_amount: lateFee,
          final_amount: Math.round((totalAmount - discount + lateFee) * 100) / 100,
          due_date: editedDueDate,
           academic_year: structure?.academic_year || editingFee.academic_year,
        })
        .eq("id", editingFee.id).select("id").single();

      if (error) throw error;

      toast({
        title: "Success",
        description: "Student fee updated successfully",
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
    } finally { setIsSaving(false); }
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
    setAssignedAmount(String(fee.total_amount));
    setEditedDiscount(String(fee.discount_amount ?? 0));
    setEditedLateFee(String(fee.late_fee_amount));
    setEditedDueDate(fee.due_date);
    setIsEditOpen(true);
  };

  const openDeleteDialog = (feeId: string) => {
    setDeletingFeeId(feeId);
    setIsDeleteOpen(true);
  };

  const bulkAssignToClass = async () => {
    if (isSaving) return;
    if (!selectedStructure || !selectedClass) {
      toast({
        title: "Validation Error",
        description: "Please select both fee structure and class",
        variant: "destructive",
      });
      return;
    }

    setIsSaving(true);
    try {
      const { data: classStudents, error: fetchError } = await supabase
        .from("student_classes")
        .select("student_id")
        .eq("class_id", selectedClass);

      if (fetchError) throw fetchError;

      const { data: added, error } = await supabase.rpc("assign_fee_plan", {
        p_structure: selectedStructure,
        p_students: classStudents.map((entry) => entry.student_id),
        p_use_saved_monthly: useMonthlyFees,
      });

      if (error) throw error;
      if (!added) {
        toast({ title: "Nothing new to charge", description: "Every active student in this class already has these charges" });
        return;
      }

      toast({
        title: "Success",
        description: `${added} ${added === 1 ? "charge" : "charges"} added`,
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
    } finally { setIsSaving(false); }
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
    
    const query = searchQuery.trim().toLowerCase();
    // A student without a grade, or a fee whose template was removed, leaves gaps here.
    return [fee.student?.student_id, fee.student?.full_name, fee.student?.grade, fee.fee_structure?.name, fee.academic_year]
      .some((value) => value?.toLowerCase().includes(query));
  });

  return (
    <div className="space-y-6">
      <div className="grid md:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle>Assign to Individual Student</CardTitle>
          </CardHeader>
          <CardContent>
            <Dialog open={isSingleOpen} onOpenChange={(open) => { if (!isSaving) { setIsSingleOpen(open); if (open) { setSelectedStructure(""); setSelectedStudent(""); setPlanAmounts({}); } } }}>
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
                      <SelectTrigger aria-label="Fee Structure">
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
                      <SelectTrigger aria-label="Student">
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

                  {Object.entries(planAmounts).map(([frequency, amount]) => (
                    <div key={frequency}>
                      <Label htmlFor={`fee-amount-${frequency}`}>{frequencyName(frequency)} charge (₹)</Label>
                      <Input id={`fee-amount-${frequency}`} type="number" min="0" step="0.01" value={amount} onChange={e => setPlanAmounts({ ...planAmounts, [frequency]: e.target.value })} disabled={isAmountLoading || isSaving} />
                    </div>
                  ))}
                  <p className="text-sm text-muted-foreground">Each amount becomes its own charge. The student's discounts are taken off by themselves.</p>
                  <Button onClick={assignToStudent} disabled={isSaving || isAmountLoading} className="w-full">
                    {isSaving ? "Saving…" : "Assign Fee"}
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
            <Dialog open={isBulkOpen} onOpenChange={(open) => { if (!isSaving) { setIsBulkOpen(open); if (open) { setSelectedStructure(""); setSelectedClass(""); } } }}>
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
                      <SelectTrigger aria-label="Fee Structure">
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
                      <SelectTrigger aria-label="Class">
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

                  <div className="flex items-start gap-2">
                    <Checkbox id="use-monthly-fees" checked={useMonthlyFees} onCheckedChange={checked => setUseMonthlyFees(checked === true)} />
                    <Label htmlFor="use-monthly-fees">Use saved student monthly fees for monthly tuition</Label>
                  </div>
                  <Button onClick={bulkAssignToClass} disabled={isSaving} className="w-full">
                    {isSaving ? "Saving…" : "Bulk Assign Fee"}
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
                <TableHead>Student</TableHead>
                <TableHead>Grade</TableHead>
                <TableHead>Fee Structure</TableHead>
                <TableHead>Charge</TableHead>
                <TableHead>Due</TableHead>
                <TableHead>Total Amount</TableHead>
                <TableHead>Discount</TableHead>
                <TableHead>Late Fee</TableHead>
                <TableHead>Final Amount</TableHead>
                <TableHead>Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredStudentFees.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={10} className="text-center text-muted-foreground">
                    {searchQuery ? "No fee assignments match your search" : "No fee assignments found"}
                  </TableCell>
                </TableRow>
              ) : (
                filteredStudentFees.map((fee) => (
                  <TableRow key={fee.id}>
                    <TableCell>
                      {fee.student?.full_name}
                      <p className="text-sm text-muted-foreground">{fee.student?.student_id}</p>
                    </TableCell>
                    <TableCell>{fee.student?.grade ?? "-"}</TableCell>
                    <TableCell>
                      {fee.fee_structure?.name ?? "-"}
                      <p className="text-sm text-muted-foreground">{fee.academic_year}</p>
                    </TableCell>
                    <TableCell>{fee.billing_month ? format(new Date(`${fee.billing_month}T12:00:00`), "MMMM yyyy") : frequencyName(fee.billing_frequency)}</TableCell>
                    <TableCell className="whitespace-nowrap">{dateText(fee.due_date)}</TableCell>
                    <TableCell>₹{fee.total_amount.toFixed(2)}</TableCell>
                    <TableCell>₹{(fee.discount_amount ?? 0).toFixed(2)}</TableCell>
                    <TableCell>₹{fee.late_fee_amount.toFixed(2)}</TableCell>
                    <TableCell className="font-semibold">₹{fee.final_amount.toFixed(2)}</TableCell>
                    <TableCell>
                      <div className="flex gap-2">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => openEditDialog(fee)}
                          aria-label={`Edit fee for ${fee.student?.full_name}`}
                        >
                          <Edit className="w-4 h-4" />
                        </Button>
                        <Button aria-label="Delete fee assignment"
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
      <Dialog open={isEditOpen} onOpenChange={(open) => { if (!isSaving) setIsEditOpen(open); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit Student Fee</DialogTitle>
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
                  <SelectTrigger aria-label="New Fee Structure">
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
                <Label htmlFor="edit-student-fee-amount">Student fee amount (₹)</Label>
                <Input id="edit-student-fee-amount" type="number" min={0} step="0.01" value={assignedAmount} onChange={e => setAssignedAmount(e.target.value)} disabled={isSaving} />
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <Label htmlFor="edit-student-fee-discount">Discount (₹)</Label>
                  <Input id="edit-student-fee-discount" type="number" min={0} step="0.01" value={editedDiscount} onChange={e => setEditedDiscount(e.target.value)} disabled={isSaving} />
                </div>
                <div>
                  <Label htmlFor="edit-student-fee-late">Late fee (₹)</Label>
                  <Input id="edit-student-fee-late" type="number" min={0} step="0.01" value={editedLateFee} onChange={e => setEditedLateFee(e.target.value)} disabled={isSaving} />
                </div>
              </div>
              <div>
                <Label htmlFor="edit-student-fee-due">Due date</Label>
                <Input id="edit-student-fee-due" type="date" value={editedDueDate} onChange={e => setEditedDueDate(e.target.value)} disabled={isSaving} />
              </div>
              <div className="flex justify-between font-semibold"><span>Final amount</span><span>₹{Math.max(0, (Number(assignedAmount) || 0) - (Number(editedDiscount) || 0) + (Number(editedLateFee) || 0)).toFixed(2)}</span></div>
              <Button onClick={updateFeeAssignment} disabled={isSaving} className="w-full">
                {isSaving ? "Saving…" : "Save Student Fee"}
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
