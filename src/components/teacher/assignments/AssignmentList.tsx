import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ClipboardCheck, FileText, Calendar, Clock, Edit, Send, Trash2, Search } from "lucide-react";
import { formatAssignmentTime } from "@/lib/assignmentTime";
import { publishAssignment } from "@/lib/assignments";
import { useToast } from "@/hooks/use-toast";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { useNavigate } from "react-router-dom";

interface AssignmentListProps {
  onEdit?: (assignment: any) => void;
}

const AssignmentList = ({ onEdit }: AssignmentListProps) => {
  const { toast } = useToast();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [publishing, setPublishing] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [subjectFilter, setSubjectFilter] = useState<string>("all");

  const { data: assignments, isLoading, refetch } = useQuery({
    queryKey: ["assignments"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("assignments")
        .select(`
          *,
          classes(name),
          assignment_attachments(count)
        `)
        .order("created_at", { ascending: false });
      
      if (error) throw error;
      return data;
    },
  });

  const filteredAssignments = assignments?.filter((assignment) => {
    const matchesSearch = assignment.title.toLowerCase().includes(search.toLowerCase()) ||
      assignment.subject.toLowerCase().includes(search.toLowerCase());
    const matchesStatus = statusFilter === "all" || assignment.status === statusFilter;
    const matchesSubject = subjectFilter === "all" || assignment.subject === subjectFilter;
    return matchesSearch && matchesStatus && matchesSubject;
  });

  const subjects = [...new Set(assignments?.map(a => a.subject))];

  const handleDelete = async (id: string) => {
    try {
      const { error } = await supabase
        .from("assignments")
        .delete()
        .eq("id", id);

      if (error) throw error;

      toast({
        title: "Success",
        description: "Assignment deleted successfully",
      });
      refetch();
    } catch (error: any) {
      toast({
        title: "Error",
        description: error.message,
        variant: "destructive",
      });
    }
  };

  const handlePublish = async (assignment: { id: string; due_date: string; publish_at: string | null }) => {
    setPublishing(assignment.id);
    try {
      await publishAssignment(assignment);
      const later = assignment.publish_at && new Date(assignment.publish_at) > new Date();
      toast({
        title: "Assignment published",
        description: later ? `Students and parents will see it from ${formatAssignmentTime(assignment.publish_at!)}.` : "Students and parents can see it now.",
      });
      await queryClient.invalidateQueries({ queryKey: ["assignments"] });
    } catch (error) {
      toast({ title: "Not published", description: (error as { message?: string }).message || "Please try again.", variant: "destructive" });
    } finally {
      setPublishing("");
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case "published": return "bg-green-700";
      case "draft": return "bg-yellow-700";
      case "archived": return "bg-gray-500";
      default: return "bg-gray-500";
    }
  };

  const getDifficultyColor = (level: string) => {
    switch (level) {
      case "easy": return "bg-blue-700";
      case "medium": return "bg-orange-700";
      case "hard": return "bg-red-700";
      default: return "bg-gray-500";
    }
  };

  if (isLoading) {
    return <div>Loading assignments...</div>;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row gap-4">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search assignments..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-10"
          />
        </div>
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="w-full md:w-[180px]" aria-label="Filter by status">
            <SelectValue placeholder="Filter by status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Status</SelectItem>
            <SelectItem value="published">Published</SelectItem>
            <SelectItem value="draft">Draft</SelectItem>
            <SelectItem value="archived">Archived</SelectItem>
          </SelectContent>
        </Select>
        <Select value={subjectFilter} onValueChange={setSubjectFilter}>
          <SelectTrigger className="w-full md:w-[180px]" aria-label="Filter by subject">
            <SelectValue placeholder="Filter by subject" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Subjects</SelectItem>
            {subjects.map((subject) => (
              <SelectItem key={subject} value={subject}>
                {subject}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {filteredAssignments?.length === 0 ? (
        <Card>
          <CardContent className="py-8 text-center">
            <p className="text-muted-foreground">No assignments found</p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4">
          {filteredAssignments?.map((assignment) => (
            <Card key={assignment.id} className="hover:shadow-lg transition-shadow">
              <CardHeader className="pb-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1 basis-52 space-y-1">
                    <CardTitle className="break-words text-xl">{assignment.title}</CardTitle>
                    <div className="flex flex-wrap gap-2 mt-2">
                      <Badge className={getStatusColor(assignment.status)}>
                        {assignment.status === "published" && assignment.publish_at && new Date(assignment.publish_at) > new Date() ? "scheduled" : assignment.status}
                      </Badge>
                      {assignment.difficulty_level && (
                        <Badge className={getDifficultyColor(assignment.difficulty_level)}>
                          {assignment.difficulty_level}
                        </Badge>
                      )}
                      <Badge variant="outline">{assignment.subject}</Badge>
                      {assignment.topic && (
                        <Badge variant="secondary">{assignment.topic}</Badge>
                      )}
                    </div>
                  </div>
                  <div className="flex gap-2">
                    {assignment.status === "draft" ? (
                      <Button size="sm" aria-label={`Publish ${assignment.title}`} disabled={publishing === assignment.id} onClick={() => handlePublish(assignment)}>
                        <Send aria-hidden />{publishing === assignment.id ? "Publishing…" : "Publish"}
                      </Button>
                    ) : (
                      <Button size="sm" variant="outline" aria-label={`Mark work for ${assignment.title}`} onClick={() => navigate(`/teacher/assignment/${assignment.id}/grade`)}>
                        <ClipboardCheck aria-hidden />Mark work
                      </Button>
                    )}
                    <Button aria-label={`Edit ${assignment.title}`} variant="ghost" size="sm" onClick={() => onEdit?.(assignment)}>
                      <Edit className="h-4 w-4" />
                    </Button>
                    <AlertDialog>
                      <AlertDialogTrigger asChild>
                        <Button aria-label={`Delete ${assignment.title}`} variant="ghost" size="sm">
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </AlertDialogTrigger>
                      <AlertDialogContent>
                        <AlertDialogHeader>
                          <AlertDialogTitle>Delete Assignment</AlertDialogTitle>
                          <AlertDialogDescription>
                            Are you sure you want to delete this assignment? This action cannot be undone.
                          </AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                          <AlertDialogCancel>Cancel</AlertDialogCancel>
                          <AlertDialogAction onClick={() => handleDelete(assignment.id)}>
                            Delete
                          </AlertDialogAction>
                        </AlertDialogFooter>
                      </AlertDialogContent>
                    </AlertDialog>
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                {assignment.description && (
                  <p className="text-sm text-muted-foreground mb-4">
                    {assignment.description}
                  </p>
                )}
                <div className="flex flex-wrap gap-4 text-sm text-muted-foreground">
                  <div className="flex items-center gap-1">
                    <FileText className="h-4 w-4" />
                    Class: {assignment.classes?.name || "N/A"}
                  </div>
                  <div className="flex items-center gap-1">
                    <Calendar className="h-4 w-4" />
                     Due: {formatAssignmentTime(assignment.due_date)}
                  </div>
                   {assignment.publish_at && (
                     <div className="flex items-center gap-1">
                       <Clock className="h-4 w-4" />
                       Student release: {formatAssignmentTime(assignment.publish_at)}
                     </div>
                   )}
                  {assignment.total_marks && (
                    <div className="flex items-center gap-1">
                      <Clock className="h-4 w-4" />
                      Marks: {assignment.total_marks}
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
};

export default AssignmentList;