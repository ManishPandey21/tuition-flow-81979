import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Plus, Pencil, Trash2, Download, Upload, Search } from "lucide-react";
import { toast } from "sonner";
import SubjectForm from "./SubjectForm";

interface Subject {
  id: string;
  board: string;
  grade: string;
  subject_name: string;
  subject_code: string | null;
  description: string | null;
  is_active: boolean;
  display_order: number;
  created_at: string;
}

const SubjectManager = () => {
  const queryClient = useQueryClient();
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingSubject, setEditingSubject] = useState<Subject | null>(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [filterBoard, setFilterBoard] = useState<string>("all");
  const [filterGrade, setFilterGrade] = useState<string>("all");
  const [showInactive, setShowInactive] = useState(false);

  // Fetch subjects
  const { data: subjects, isLoading } = useQuery({
    queryKey: ["curriculum-subjects", filterBoard, filterGrade, showInactive, searchTerm],
    queryFn: async () => {
      let query = supabase
        .from("curriculum_subjects")
        .select("*")
        .order("display_order", { ascending: true });

      if (filterBoard !== "all") {
        query = query.eq("board", filterBoard);
      }

      if (filterGrade !== "all") {
        query = query.eq("grade", filterGrade);
      }

      if (!showInactive) {
        query = query.eq("is_active", true);
      }

      if (searchTerm) {
        query = query.ilike("subject_name", `%${searchTerm}%`);
      }

      const { data, error } = await query;
      if (error) throw error;
      return data as Subject[];
    },
  });

  // Delete mutation
  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from("curriculum_subjects")
        .delete()
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["curriculum-subjects"] });
      toast.success("Subject deleted successfully");
    },
    onError: (error: any) => {
      toast.error(error.message || "Failed to delete subject");
    },
  });

  // Toggle active status
  const toggleActiveMutation = useMutation({
    mutationFn: async ({ id, is_active }: { id: string; is_active: boolean }) => {
      const { error } = await supabase
        .from("curriculum_subjects")
        .update({ is_active })
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["curriculum-subjects"] });
      toast.success("Subject status updated");
    },
    onError: (error: any) => {
      toast.error(error.message || "Failed to update subject");
    },
  });

  const handleEdit = (subject: Subject) => {
    setEditingSubject(subject);
    setIsFormOpen(true);
  };

  const handleDelete = (id: string) => {
    if (confirm("Are you sure you want to delete this subject? This will also delete all associated topics.")) {
      deleteMutation.mutate(id);
    }
  };

  const handleExport = () => {
    if (!subjects || subjects.length === 0) {
      toast.error("No subjects to export");
      return;
    }

    const csv = [
      ["Board", "Grade", "Subject Name", "Subject Code", "Description", "Display Order", "Active"],
      ...subjects.map((s) => [
        s.board,
        s.grade,
        s.subject_name,
        s.subject_code || "",
        s.description || "",
        s.display_order.toString(),
        s.is_active ? "Yes" : "No",
      ]),
    ]
      .map((row) => row.map((cell) => `"${cell}"`).join(","))
      .join("\n");

    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `curriculum-subjects-${new Date().toISOString().split("T")[0]}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success("Subjects exported successfully");
  };

  const boards = ["CBSE", "ICSE", "IGCSE", "IB", "State Board"];
  const grades = Array.from({ length: 12 }, (_, i) => (i + 1).toString());

  return (
    <div className="space-y-6">
      {/* Filters */}
      <Card className="p-6">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-4">
          <div className="space-y-2">
            <Label>Search</Label>
            <div className="relative">
              <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search subjects..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-9"
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label>Board</Label>
            <Select value={filterBoard} onValueChange={setFilterBoard}>
              <SelectTrigger aria-label="Board">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Boards</SelectItem>
                {boards.map((board) => (
                  <SelectItem key={board} value={board}>
                    {board}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label>Grade</Label>
            <Select value={filterGrade} onValueChange={setFilterGrade}>
              <SelectTrigger aria-label="Grade">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Grades</SelectItem>
                {grades.map((grade) => (
                  <SelectItem key={grade} value={grade}>
                    Grade {grade}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label>Show Inactive</Label>
            <div className="flex items-center space-x-2 pt-2">
              <Switch
                checked={showInactive}
                aria-label="Show inactive subjects"
                onCheckedChange={setShowInactive}
              />
            </div>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button onClick={() => setIsFormOpen(true)}>
            <Plus className="h-4 w-4 mr-2" />
            Add Subject
          </Button>
          <Button variant="outline" onClick={handleExport}>
            <Download className="h-4 w-4 mr-2" />
            Export
          </Button>
          <Button variant="outline">
            <Upload className="h-4 w-4 mr-2" />
            Import
          </Button>
        </div>
      </Card>

      {/* Subjects List */}
      {isLoading ? (
        <div className="text-center py-12">
          <p className="text-muted-foreground">Loading subjects...</p>
        </div>
      ) : subjects && subjects.length > 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {subjects.map((subject) => (
            <Card key={subject.id} className="p-4 space-y-3">
              <div className="flex items-start justify-between">
                <div className="space-y-1 flex-1">
                  <h3 className="font-semibold text-lg">{subject.subject_name}</h3>
                  {subject.subject_code && (
                    <p className="text-sm text-muted-foreground">{subject.subject_code}</p>
                  )}
                </div>
                <Switch
                  checked={subject.is_active}
                  aria-label={`${subject.subject_name} is active`}
                  onCheckedChange={(checked) =>
                    toggleActiveMutation.mutate({ id: subject.id, is_active: checked })
                  }
                />
              </div>

              <div className="flex gap-2">
                <Badge variant="secondary">{subject.board}</Badge>
                <Badge variant="outline">Grade {subject.grade}</Badge>
              </div>

              {subject.description && (
                <p className="text-sm text-muted-foreground line-clamp-2">
                  {subject.description}
                </p>
              )}

              <div className="flex gap-2 pt-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => handleEdit(subject)}
                >
                  <Pencil className="h-3 w-3 mr-1" />
                  Edit
                </Button>
                <Button
                  variant="destructive"
                  size="sm"
                  onClick={() => handleDelete(subject.id)}
                >
                  <Trash2 className="h-3 w-3 mr-1" />
                  Delete
                </Button>
              </div>
            </Card>
          ))}
        </div>
      ) : (
        <Card className="p-12">
          <div className="text-center space-y-2">
            <p className="text-muted-foreground">No subjects found</p>
            <Button onClick={() => setIsFormOpen(true)}>
              <Plus className="h-4 w-4 mr-2" />
              Add Your First Subject
            </Button>
          </div>
        </Card>
      )}

      {/* Subject Form Dialog */}
      <SubjectForm
        open={isFormOpen}
        onOpenChange={(open) => {
          setIsFormOpen(open);
          if (!open) setEditingSubject(null);
        }}
        subject={editingSubject}
      />
    </div>
  );
};

export default SubjectManager;
