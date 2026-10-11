import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/hooks/use-toast";
import { StudentRegistration } from "@/types/studentRegistration";
import { EditableApprovalDialog } from "./EditableApprovalDialog";

interface ApprovalActionsProps {
  student: StudentRegistration;
  onActionComplete: () => void;
  adminId?: string;
}

export const ApprovalActions = ({ student, onActionComplete, adminId }: ApprovalActionsProps) => {
  const [editApproveOpen, setEditApproveOpen] = useState(false);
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


  const approve = async (updatedData: any) => {
    setIsProcessing(true);
    try {
      // Update registration with edited data
      const { error: updateError } = await supabase
        .from("student_registrations")
        .update({
          first_name: updatedData.firstName,
          middle_name: updatedData.middleName || null,
          last_name: updatedData.lastName,
          date_of_birth: updatedData.dateOfBirth,
          gender: updatedData.gender || null,
          email: updatedData.email,
          phone_number: updatedData.phoneNumber,
          address_line1: updatedData.addressLine1,
          city: updatedData.city,
          state: updatedData.state,
          postal_code: updatedData.postalCode,
          grade: updatedData.grade,
          board: updatedData.board,
          academic_year: updatedData.academicYear,
          parent_name: updatedData.parentName,
          parent_email: updatedData.parentEmail,
          parent_phone: updatedData.parentPhone,
          emergency_contact_name: updatedData.emergencyContactName,
          emergency_contact_number: updatedData.emergencyContactNumber,
        })
        .eq("id", student.id);

      if (updateError) throw updateError;

      // Call the edge function to create user accounts and complete approval
      const { data, error } = await supabase.functions.invoke("approve-student-registration", {
        body: { registrationId: student.id },
      });

      if (error) {
        const response = "context" in error ? error.context : undefined;
        const result = response instanceof Response ? await response.json().catch(() => null) : null;
        const backendMsg = result?.error || (data as any)?.error;
        throw new Error(backendMsg || error.message || "Approval failed");
      }
      if ((data as any)?.error) throw new Error((data as any).error);

      await logAudit("approve_student_registration", `Approved ${updatedData.email} - Created accounts`);
      toast({ 
        title: "Student approved successfully",
        description: "User accounts created. Welcome email delivery has been requested."
      });
      setEditApproveOpen(false);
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
      <Button size="sm" onClick={() => setEditApproveOpen(true)} disabled={isProcessing}>Review & Approve</Button>

      <EditableApprovalDialog
        student={student}
        open={editApproveOpen}
        onOpenChange={setEditApproveOpen}
        onApprove={approve}
        isProcessing={isProcessing}
      />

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
