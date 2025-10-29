import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { Checkbox } from "@/components/ui/checkbox";
import { ScrollArea } from "@/components/ui/scroll-area";

interface NewConversationDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess: (conversationId: string) => void;
}

const NewConversationDialog = ({
  open,
  onOpenChange,
  onSuccess,
}: NewConversationDialogProps) => {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [subject, setSubject] = useState("");
  const [selectedUsers, setSelectedUsers] = useState<string[]>([]);
  const [searchTerm, setSearchTerm] = useState("");

  const { data: users } = useQuery({
    queryKey: ["users-for-messaging"],
    queryFn: async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error("Not authenticated");

      // Check user role
      const { data: roles } = await supabase
        .from("user_roles")
        .select("role")
        .eq("user_id", user.id);

      const isAdmin = roles?.some(r => r.role === "admin");
      const isTeacher = roles?.some(r => r.role === "teacher");

      if (isAdmin) {
        // Admin can message everyone
        const { data, error } = await supabase
          .from("profiles")
          .select("id, full_name")
          .neq("id", user.id);

        if (error) throw error;
        return data;
      } else if (isTeacher) {
        // Teacher can only message students and parents in their classes
        const { data: teacher } = await supabase
          .from("teachers")
          .select("id")
          .eq("user_id", user.id)
          .single();

        if (!teacher) return [];

        // First, get classes taught by this teacher
        const { data: teacherClasses } = await supabase
          .from("classes")
          .select("id")
          .eq("teacher_id", teacher.id);

        if (!teacherClasses || teacherClasses.length === 0) return [];

        const classIds = teacherClasses.map(c => c.id);

        // Get student IDs in these classes
        const { data: studentClassData } = await supabase
          .from("student_classes")
          .select("student_id")
          .in("class_id", classIds);

        if (!studentClassData || studentClassData.length === 0) return [];

        const studentIds = studentClassData.map(sc => sc.student_id);

        // Get student profiles
        const { data: students } = await supabase
          .from("students")
          .select("user_id")
          .in("id", studentIds);

        const studentUserIds = students?.map(s => s.user_id).filter(Boolean) || [];

        // Get parent profiles
        const { data: parents } = await supabase
          .from("parents")
          .select("user_id")
          .in("student_id", studentIds);

        const parentUserIds = parents?.map(p => p.user_id).filter(Boolean) || [];

        // Get all profile details
        const allUserIds = [...studentUserIds, ...parentUserIds];
        
        if (allUserIds.length === 0) return [];

        const { data: profiles, error } = await supabase
          .from("profiles")
          .select("id, full_name")
          .in("id", allUserIds);

        if (error) throw error;
        return profiles || [];
      } else {
        // Students and parents - get all profiles (existing behavior)
        const { data, error } = await supabase
          .from("profiles")
          .select("id, full_name")
          .neq("id", user.id);

        if (error) throw error;
        return data;
      }
    },
    enabled: open,
  });

  const createMutation = useMutation({
    mutationFn: async () => {
      if (!subject.trim() || selectedUsers.length === 0) {
        throw new Error("Please enter a subject and select at least one participant");
      }

      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error("Not authenticated");

      // Create conversation
      const { data: conversation, error: convError } = await supabase
        .from("conversations")
        .insert({
          subject: subject.trim(),
          is_group: selectedUsers.length > 1,
          created_by: user.id,
        })
        .select()
        .single();

      if (convError) throw convError;

      // Add participants
      const participants = [
        { conversation_id: conversation.id, user_id: user.id },
        ...selectedUsers.map(userId => ({
          conversation_id: conversation.id,
          user_id: userId,
        })),
      ];

      const { error: partError } = await supabase
        .from("conversation_participants")
        .insert(participants);

      if (partError) throw partError;

      return conversation.id;
    },
    onSuccess: (conversationId) => {
      toast({
        title: "Success",
        description: "Conversation created successfully",
      });
      queryClient.invalidateQueries({ queryKey: ["conversations"] });
      setSubject("");
      setSelectedUsers([]);
      onSuccess(conversationId);
    },
    onError: (error: any) => {
      toast({
        title: "Error",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const filteredUsers = users?.filter(u =>
    u.full_name?.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>New Conversation</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <div>
            <Label htmlFor="subject">Subject</Label>
            <Input
              id="subject"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="Enter conversation subject"
            />
          </div>

          <div>
            <Label>Participants</Label>
            <Input
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search users..."
              className="mb-2"
            />
            <ScrollArea className="h-64 border rounded-lg p-4">
              <div className="space-y-2">
                {filteredUsers?.map((user) => (
                  <div key={user.id} className="flex items-center space-x-2">
                    <Checkbox
                      id={user.id}
                      checked={selectedUsers.includes(user.id)}
                      onCheckedChange={(checked) => {
                        if (checked) {
                          setSelectedUsers([...selectedUsers, user.id]);
                        } else {
                          setSelectedUsers(selectedUsers.filter(id => id !== user.id));
                        }
                      }}
                    />
                    <label
                      htmlFor={user.id}
                      className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70 cursor-pointer"
                    >
                      {user.full_name || "Unknown User"}
                    </label>
                  </div>
                ))}
              </div>
            </ScrollArea>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            onClick={() => createMutation.mutate()}
            disabled={!subject.trim() || selectedUsers.length === 0}
          >
            Create
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default NewConversationDialog;