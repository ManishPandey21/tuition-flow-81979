import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Eye } from "lucide-react";

export function ClassStudentsDialog({ schoolClass, onClose }: {
  schoolClass: { id: string; name: string };
  onClose: () => void;
}) {
  const [search, setSearch] = useState("");
  const navigate = useNavigate();
  const roster = useQuery({
    queryKey: ["class-students", schoolClass.id],
    queryFn: async () => {
      const students = [];
      for (let offset = 0; ; offset += 500) {
        const { data, error } = await supabase.from("student_classes")
          .select("id, students(id, student_id, full_name, email, grade, enrollment_status)")
          .eq("class_id", schoolClass.id).order("id").range(offset, offset + 499);
        if (error) throw error;
        students.push(...(data ?? []).flatMap(row => row.students ? [row.students] : []));
        if (!data || data.length < 500) break;
      }
      return [...new Map(students.map(student => [student.id, student])).values()]
        .sort((a, b) => a.full_name.localeCompare(b.full_name));
    },
  });
  const term = search.trim().toLowerCase();
  const filtered = (roster.data ?? []).filter(student =>
    [student.full_name, student.student_id, student.email].some(value => value?.toLowerCase().includes(term)));

  return <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
    <DialogContent className="max-w-4xl max-h-[85vh] overflow-y-auto">
      <DialogHeader>
        <DialogTitle>{schoolClass.name} — Students</DialogTitle>
        <DialogDescription>{roster.data ? `${roster.data.length} enrolled students · ${roster.data.filter(s => s.enrollment_status === "active").length} active` : "Class enrollment"}</DialogDescription>
      </DialogHeader>
      <Input aria-label="Search class students" placeholder="Search by name, email, or ID…" value={search} onChange={event => setSearch(event.target.value)} />
      {roster.isPending ? <p role="status" className="py-8 text-center text-muted-foreground">Loading students…</p> : roster.isError ?
        <div role="alert" className="space-y-3 text-destructive"><p>Unable to load class students.</p><Button variant="outline" onClick={() => void roster.refetch()}>Retry</Button></div> :
        <Table>
          <TableHeader><TableRow><TableHead>Student ID</TableHead><TableHead>Name</TableHead><TableHead>Email</TableHead><TableHead>Grade</TableHead><TableHead>Status</TableHead><TableHead>Actions</TableHead></TableRow></TableHeader>
          <TableBody>
            {filtered.length === 0 ? <TableRow><TableCell colSpan={6} className="py-8 text-center text-muted-foreground">{roster.data?.length ? "No matching students" : "No students enrolled in this class"}</TableCell></TableRow> : filtered.map(student =>
              <TableRow key={student.id}>
                <TableCell>{student.student_id || "—"}</TableCell><TableCell className="font-medium">{student.full_name}</TableCell>
                <TableCell className="break-all">{student.email}</TableCell><TableCell>{student.grade || "—"}</TableCell>
                <TableCell><Badge variant={student.enrollment_status === "active" ? "default" : "secondary"}>{student.enrollment_status || "Not set"}</Badge></TableCell>
                <TableCell><Button variant="ghost" size="sm" aria-label={`View ${student.full_name}`} onClick={() => { onClose(); navigate(`/admin/students/${student.id}`); }}><Eye className="mr-1 h-4 w-4" />View</Button></TableCell>
              </TableRow>)}
          </TableBody>
        </Table>}
    </DialogContent>
  </Dialog>;
}