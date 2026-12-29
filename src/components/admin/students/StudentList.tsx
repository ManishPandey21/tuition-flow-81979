import { csvRow, downloadExcel } from "@/lib/safeSpreadsheet";
import { StudentFamilyEditor } from "./StudentFamilyEditor";
import { StudentStatusControl } from "./StudentStatusControl";
import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Search, Download, Eye } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { toast } from "@/hooks/use-toast";
import { ChangeStudentClass } from "./ChangeStudentClass";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { EmergencyContacts } from "./EmergencyContacts";
import { allRows } from "@/lib/allRows";

type Student = {
  id: string;
  student_id: string;
  full_name: string;
  email: string;
  phone: string;
  grade: string;
  enrollment_status: string;
  created_at: string;
};

/** With contactsOnly, staff see the list and correct contact details; enrolment stays with administrators. */
export const StudentList = ({ contactsOnly = false }: { contactsOnly?: boolean }) => {
  const navigate = useNavigate();
  const [contactsFor, setContactsFor] = useState<Student | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [students, setStudents] = useState<Student[]>([]);
  const [filteredStudents, setFilteredStudents] = useState<Student[]>([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [gradeFilter, setGradeFilter] = useState("all");
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    fetchStudents();
  }, []);

  useEffect(() => {
    filterStudents();
  }, [searchTerm, statusFilter, gradeFilter, students]);

  const fetchStudents = async () => {
    try {
      setStudents(await allRows((from, to) =>
        supabase.from("students").select("*").order("created_at", { ascending: false }).order("id").range(from, to)));
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to load students",
        variant: "destructive",
      });
    } finally {
      setIsLoading(false);
    }
  };

  const filterStudents = () => {
    let filtered = [...students];

    if (searchTerm) {
      filtered = filtered.filter(
        (s) =>
          s.full_name.toLowerCase().includes(searchTerm.toLowerCase()) ||
          (s.email ?? "").toLowerCase().includes(searchTerm.toLowerCase()) ||
          (s.student_id ?? "").toLowerCase().includes(searchTerm.toLowerCase())
      );
    }

    if (statusFilter !== "all") {
      filtered = filtered.filter((s) => s.enrollment_status === statusFilter);
    }

    if (gradeFilter !== "all") {
      filtered = filtered.filter((s) => s.grade === gradeFilter);
    }

    setFilteredStudents(filtered);
  };

  const exportToCSV = async () => {
    const headers = ["Student ID", "Name", "Email", "Phone", "Grade", "Status"];
    const csvData = filteredStudents.map((s) => [
      s.student_id,
      s.full_name,
      s.email,
      s.phone || "",
      s.grade || "",
      s.enrollment_status,
    ]);

    await downloadExcel([headers, ...csvData], `students_${new Date().toISOString().split("T")[0]}.xlsx`);

    toast({
      title: "Success",
      description: `Exported ${filteredStudents.length} students to Excel`,
    });
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case "active":
        return "bg-green-500/10 text-green-700";
      case "inactive":
        return "bg-yellow-500/10 text-yellow-800";
      case "graduated":
        return "bg-blue-500/10 text-blue-700";
      default:
        return "bg-muted text-muted-foreground";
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
      {editingId && <StudentFamilyEditor studentId={editingId} contactsOnly={contactsOnly} onClose={() => setEditingId(null)} onSaved={() => void fetchStudents()} />}
      <Dialog open={Boolean(contactsFor)} onOpenChange={(open) => { if (!open) setContactsFor(null); }}>
        <DialogContent className="max-h-[85vh] max-w-3xl overflow-y-auto">
          <DialogHeader><DialogTitle>Emergency contacts for {contactsFor?.full_name}</DialogTitle></DialogHeader>
          {contactsFor && <EmergencyContacts studentId={contactsFor.id} />}
        </DialogContent>
      </Dialog>
      <CardHeader>
        <CardTitle>Student Directory</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex flex-wrap gap-4">
          <div className="relative w-full sm:w-auto sm:grow sm:basis-64">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <Input
              placeholder="Search by name, email, or ID..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-10"
            />
          </div>
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="w-full sm:w-48" aria-label="Filter by status">
              <SelectValue placeholder="Filter by status" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All statuses</SelectItem>
              <SelectItem value="active">Active</SelectItem>
              <SelectItem value="inactive">Inactive</SelectItem>
              <SelectItem value="graduated">Graduated</SelectItem>
            </SelectContent>
          </Select>
          <Select value={gradeFilter} onValueChange={setGradeFilter}>
            <SelectTrigger className="w-full sm:w-48" aria-label="Filter by grade">
              <SelectValue placeholder="Filter by grade" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All grades</SelectItem>
              {["1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12"].map((g) => (
                <SelectItem key={g} value={g}>
                  Grade {g}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {!contactsOnly && <Button onClick={exportToCSV} variant="outline">
            <Download className="w-4 h-4 mr-2" />
            Export Excel
          </Button>}
        </div>

        <div className="rounded-md border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Student ID</TableHead>
                <TableHead>Name</TableHead>
                <TableHead>Email</TableHead>
                <TableHead>Grade</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredStudents.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="text-center py-8 text-muted-foreground">
                    No students found
                  </TableCell>
                </TableRow>
              ) : (
                filteredStudents.map((student) => (
                  <TableRow key={student.id}>
                    <TableCell className="font-medium">{student.student_id}</TableCell>
                    <TableCell>{student.full_name}</TableCell>
                    <TableCell>{student.email}</TableCell>
                    <TableCell>{student.grade ? `Grade ${student.grade}` : "-"}</TableCell>
                    <TableCell>
                      <Badge className={getStatusColor(student.enrollment_status)}>
                        {student.enrollment_status}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex flex-wrap justify-end gap-1">
                        {contactsOnly ? (
                          <Button variant="ghost" size="sm" onClick={() => setContactsFor(student)}>Emergency contacts</Button>
                        ) : (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => navigate(`/admin/students/${student.id}`)}
                        >
                          <Eye className="w-4 h-4 mr-1" />
                          View
                        </Button>
                        )}
                        <Button variant="outline" size="sm" onClick={() => setEditingId(student.id)}>Edit family</Button>
                        {!contactsOnly && <StudentStatusControl student={student} onSaved={() => void fetchStudents()} />}
                        {!contactsOnly && student.grade && (
                          <ChangeStudentClass
                            studentId={student.id}
                            studentName={student.full_name}
                            currentGrade={student.grade}
                            onClassChanged={fetchStudents}
                          />
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>

        <div className="text-sm text-muted-foreground">
          Showing {filteredStudents.length} of {students.length} students
        </div>
      </CardContent>
    </Card>
  );
};
