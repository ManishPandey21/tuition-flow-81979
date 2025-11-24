import { useState } from "react";
import { Button } from "@/components/ui/button";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/hooks/use-toast";
import { StudentRegistration } from "@/types/studentRegistration";

interface ApprovalActionsProps {
  student: StudentRegistration;
  onActionComplete: () => void;
  adminId?: string;
}

export const ApprovalActions = ({ student, onActionComplete, adminId }: ApprovalActionsProps) => {
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [rejectOpen, setRejectOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [isProcessing, setIsProcessing] = useState(false);

  const logAudit = async (action: string, details?: string) => {
    await supabase.from("audit_logs").insert({
      action,
      performed_by: adminId,
      details,
      entity_id: student.id,
      entity_type: "student_registration",
    });
  };


  const approve = async () => {
    setIsProcessing(true);
    try {
      // Call the edge function to create user accounts and complete approval
      const { data, error } = await supabase.functions.invoke("approve-student-registration", {
        body: { registrationId: student.id },
      });

      if (error) throw error;

      await logAudit("approve_student_registration", `Approved ${student.email} - Created accounts`);
      toast({ 
        title: "Student approved successfully",
        description: "User accounts created and credentials sent via email"
      });
      onActionComplete();
    } catch (err: any) {
      console.error("Approval error:", err);
      toast({ 
        title: "Approval failed", 
        description: err?.message || "Failed to create accounts",
        variant: "destructive" 
      });
    } finally {
      setIsProcessing(false);
      setConfirmOpen(false);
    }
  };

  const reject = async () => {
    setIsProcessing(true);
    try {
      const { error } = await supabase
        .from("student_registrations")
        .update({ approval_status: "rejected", rejection_reason: reason || null })
        .eq("id", student.id);
      if (error) throw error;
      
      await logAudit("reject_student_registration", `Rejected ${student.email}: ${reason}`);
      
      // Send rejection email
      await supabase.functions.invoke("notify-student-rejection", {
        body: {
          email: student.email,
          firstName: student.firstName,
          lastName: student.lastName,
          reason: reason || "Registration requirements not met",
        },
      });
      
      toast({ title: "Student registration rejected" });
      onActionComplete();
    } catch (err: any) {
      console.error("Rejection error:", err);
      toast({ title: "Rejection failed", description: err?.message, variant: "destructive" });
    } finally {
      setIsProcessing(false);
      setRejectOpen(false);
      setReason("");
    }
  };

  return (
    <div className="flex gap-2">
      <Button variant="outline" size="sm" onClick={() => setRejectOpen(true)} disabled={isProcessing}>Reject</Button>
      <Button size="sm" onClick={() => setConfirmOpen(true)} disabled={isProcessing}>Approve</Button>

      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Approve {student.firstName}&apos;s registration?</AlertDialogTitle>
            <AlertDialogDescription>This will allow the student to sign in.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isProcessing}>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={approve} disabled={isProcessing}>Confirm</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Dialog open={rejectOpen} onOpenChange={setRejectOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reject {student.firstName}&apos;s registration</DialogTitle>
            <DialogDescription>Optionally share a reason with the student.</DialogDescription>
          </DialogHeader>
          <Textarea value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Reason for rejection" />
          <DialogFooter>
            <Button variant="outline" onClick={() => setRejectOpen(false)} disabled={isProcessing}>Cancel</Button>
            <Button variant="destructive" onClick={reject} disabled={isProcessing}>Reject</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};
