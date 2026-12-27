import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Plus, Trash2 } from "lucide-react";
import { toast } from "@/hooks/use-toast";

type AcademicRecord = {
  id: string;
  academic_year: string;
  grade: string;
  gpa: number;
  remarks: string;
};

export const AcademicHistory = ({ studentId }: { studentId: string }) => {
  const [records, setRecords] = useState<AcademicRecord[]>([]);
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  const [newRecord, setNewRecord] = useState({
    academic_year: new Date().getFullYear().toString(),
    grade: "",
    gpa: "",
    remarks: "",
  });

  useEffect(() => {
    fetchRecords();
  }, [studentId]);

  const fetchRecords = async () => {
    try {
      const { data, error } = await supabase
        .from("academic_history")
        .select("*")
        .eq("student_id", studentId)
        .order("academic_year", { ascending: false });

      if (error) throw error;
      setRecords(data || []);
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to load academic history",
        variant: "destructive",
      });
    } finally {
      setIsLoading(false);
    }
  };

  const addRecord = async () => {
    try {
      const { error } = await supabase.from("academic_history").insert([
        {
          student_id: studentId,
          academic_year: newRecord.academic_year,
          grade: newRecord.grade,
          gpa: parseFloat(newRecord.gpa),
          remarks: newRecord.remarks,
        },
      ]);

      if (error) throw error;

      toast({
        title: "Success",
        description: "Academic record added",
      });

      setIsAddOpen(false);
      setNewRecord({ academic_year: new Date().getFullYear().toString(), grade: "", gpa: "", remarks: "" });
      fetchRecords();
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to add record",
        variant: "destructive",
      });
    }
  };

  const deleteRecord = async (id: string) => {
    if (!confirm("Are you sure you want to delete this record?")) return;

    try {
      const { error } = await supabase.from("academic_history").delete().eq("id", id);

      if (error) throw error;

      toast({
        title: "Success",
        description: "Record deleted",
      });

      fetchRecords();
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to delete record",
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
        <CardTitle>Academic History</CardTitle>
        <Dialog open={isAddOpen} onOpenChange={setIsAddOpen}>
          <DialogTrigger asChild>
            <Button>
              <Plus className="w-4 h-4 mr-2" />
              Add Record
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Add Academic Record</DialogTitle>
            </DialogHeader>
            <div className="space-y-4">
              <div>
                <Label>Academic Year</Label>
                <Input
                  value={newRecord.academic_year}
                  onChange={(e) => setNewRecord({ ...newRecord, academic_year: e.target.value })}
                  placeholder="e.g., 2023-2024"
                />
              </div>
              <div>
                <Label>Grade</Label>
                <Input
                  value={newRecord.grade}
                  onChange={(e) => setNewRecord({ ...newRecord, grade: e.target.value })}
                  placeholder="e.g., 10"
                />
              </div>
              <div>
                <Label>GPA</Label>
                <Input
                  type="number"
                  step="0.01"
                  value={newRecord.gpa}
                  onChange={(e) => setNewRecord({ ...newRecord, gpa: e.target.value })}
                  placeholder="e.g., 3.85"
                />
              </div>
              <div>
                <Label>Remarks</Label>
                <Textarea
                  value={newRecord.remarks}
                  onChange={(e) => setNewRecord({ ...newRecord, remarks: e.target.value })}
                  placeholder="Additional notes..."
                />
              </div>
              <Button onClick={addRecord} className="w-full">
                Add Record
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      </CardHeader>
      <CardContent>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Academic Year</TableHead>
              <TableHead>Grade</TableHead>
              <TableHead>GPA</TableHead>
              <TableHead>Remarks</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {records.length === 0 ? (
              <TableRow>
                <TableCell colSpan={5} className="text-center py-8 text-muted-foreground">
                  No academic history records found
                </TableCell>
              </TableRow>
            ) : (
              records.map((record) => (
                <TableRow key={record.id}>
                  <TableCell className="font-medium">{record.academic_year}</TableCell>
                  <TableCell>Grade {record.grade}</TableCell>
                  <TableCell>{record.gpa?.toFixed(2) || "-"}</TableCell>
                  <TableCell>{record.remarks || "-"}</TableCell>
                  <TableCell className="text-right">
                    <Button aria-label="Delete academic record" variant="ghost" size="sm" onClick={() => deleteRecord(record.id)}>
                      <Trash2 className="w-4 h-4" />
                    </Button>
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
