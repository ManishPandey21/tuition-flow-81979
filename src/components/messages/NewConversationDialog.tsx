import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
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
import { ParticipantSelector } from "./ParticipantSelector";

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
  const [selectedUserIds, setSelectedUserIds] = useState<string[]>([]);
  const [selectedClassIds, setSelectedClassIds] = useState<string[]>([]);

  const handleUserToggle = (userId: string) => {
    setSelectedUserIds(prev =>
      prev.includes(userId)
        ? prev.filter(id => id !== userId)
        : [...prev, userId]
    );
  };

  const handleClassToggle = (classId: string) => {
    setSelectedClassIds(prev =>
      prev.includes(classId)
        ? prev.filter(id => id !== classId)
        : [...prev, classId]
    );
  };

  const createMutation = useMutation({
    mutationFn: async () => {
      if (!subject.trim() || (selectedUserIds.length === 0 && selectedClassIds.length === 0)) {
        throw new Error("Please enter a subject and select at least one participant");
      }

      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error("Not authenticated");

      // Expand class selections to individual student user_ids
      let allParticipantIds = [...selectedUserIds];

      if (selectedClassIds.length > 0) {
        // Get all students in selected classes
        const { data: studentClasses, error: classError } = await supabase
          .from("student_classes")
          .select("student_id")
          .in("class_id", selectedClassIds);

        if (classError) throw classError;

        if (studentClasses && studentClasses.length > 0) {
          const studentIds = studentClasses.map(sc => sc.student_id);

          // Get user_ids for these students
          const { data: students } = await supabase
            .from("students")
            .select("user_id")
            .in("id", studentIds);

          const studentUserIds = students?.map(s => s.user_id).filter(Boolean) || [];
          allParticipantIds = [...allParticipantIds, ...studentUserIds];
        }
      }

      // Remove duplicates
      allParticipantIds = [...new Set(allParticipantIds)].filter(id => id !== user.id);
      if (allParticipantIds.length === 0) throw new Error("Nobody in that class can receive messages yet");

      // Create conversation
      const { data: conversation, error: convError } = await supabase
        .from("conversations")
        .insert({
          subject: subject.trim(),
          is_group: allParticipantIds.length > 1,
          created_by: user.id,
        })
        .select()
        .single();

      if (convError) throw convError;

      // Add participants
      const participants = [
        { conversation_id: conversation.id, user_id: user.id },
        ...allParticipantIds.map(userId => ({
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
      setSelectedUserIds([]);
      setSelectedClassIds([]);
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

  const totalSelected = selectedUserIds.length + selectedClassIds.length;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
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
            <ParticipantSelector
              selectedUserIds={selectedUserIds}
              selectedClassIds={selectedClassIds}
              onUserToggle={handleUserToggle}
              onClassToggle={handleClassToggle}
            />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            onClick={() => createMutation.mutate()}
            disabled={!subject.trim() || totalSelected === 0}
          >
            Create ({totalSelected} selected)
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default NewConversationDialog;