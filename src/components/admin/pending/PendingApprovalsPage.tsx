import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { format, isWithinInterval, parseISO, formatDistanceToNow } from "date-fns";
import { supabase } from "@/integrations/supabase/client";
import { StudentRegistration } from "@/types/studentRegistration";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Checkbox } from "@/components/ui/checkbox";
import { StudentDetailModal } from "./StudentDetailModal";
import { ApprovalActions } from "./ApprovalActions";
import { VerificationStatusBadge } from "./VerificationStatusBadge";
import { toast } from "@/hooks/use-toast";
import { Skeleton } from "@/components/ui/skeleton";
import { CalendarIcon, Search, Users, Mail, Loader2 } from "lucide-react";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";

interface Filters {
  board: string;
  grade: string;
  startDate: string;
  endDate: string;
  search: string;
}

export const PendingApprovalsPage = ({ adminId }: { adminId?: string }) => {
  const cache = useQueryClient();
  const [bulkBusy, setBulkBusy] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [detailStudent, setDetailStudent] = useState<StudentRegistration | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);
  const [filters, setFilters] = useState<Filters>({ board: "all", grade: "", startDate: "", endDate: "", search: "" });
  const [sendingReminder, setSendingReminder] = useState<string | null>(null);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["pending-student-registrations"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("student_registrations")
        .select("*")
        .eq("approval_status", "pending")
        .order("registration_date", { ascending: false });
      if (error) throw error;
      return (data || []).map((record: any) => ({
        id: record.id,
        firstName: record.first_name ?? record.firstName,
        middleName: record.middle_name ?? record.middleName,
        lastName: record.last_name ?? record.lastName,
        dateOfBirth: record.date_of_birth ?? record.dateOfBirth,
        gender: record.gender,
        profilePhotoUrl: record.profile_photo_url ?? record.profilePhotoUrl,
        email: record.email,
        phoneNumber: record.phone_number ?? record.phone ?? record.phoneNumber,
        alternatePhoneNumber: record.alternate_phone_number ?? record.alternatePhoneNumber,
        addressLine1: record.address_line1 ?? record.addressLine1,
        city: record.city,
        state: record.state,
        postalCode: record.postal_code ?? record.postalCode,
        country: record.country,
        schoolName: record.school_name ?? record.schoolName,
        grade: record.grade,
        board: record.board,
        academicYear: record.academic_year ?? record.academicYear,
        rollNumber: record.roll_number ?? record.rollNumber,
        previousSchool: record.previous_school ?? record.previousSchool,
        parentName: record.parent_name ?? record.parentName,
        parentRelationship: record.parent_relationship ?? record.parentRelationship,
        parentEmail: record.parent_email ?? record.parentEmail,
        parentPhone: record.parent_phone ?? record.parentPhone,
        occupation: record.occupation,
        emergencyContactName: record.emergency_contact_name ?? record.emergencyContactName,
        emergencyContactNumber: record.emergency_contact_number ?? record.emergencyContactNumber,
        bloodGroup: record.blood_group ?? record.bloodGroup,
        medicalConditions: record.medical_conditions ?? record.medicalConditions,
        specialRequirements: record.special_requirements ?? record.specialRequirements,
        approval_status: record.approval_status,
        registration_date: record.registration_date,
        approved_by: record.approved_by,
        approval_date: record.approval_date,
        rejection_reason: record.rejection_reason,
        registration_source: record.registration_source,
        student_email_verified: record.student_email_verified ?? false,
        parent_email_verified: record.parent_email_verified ?? false,
        student_verification_token: record.student_verification_token,
        parent_verification_token: record.parent_verification_token,
        verification_sent_at: record.verification_sent_at,
      })) as StudentRegistration[];
    },
  });

  const filtered = useMemo(() => {
    if (!data) return [];
    return data.filter((student) => {
      const matchesBoard = !filters.board || filters.board === "all" || student.board === filters.board;
      const matchesGrade = !filters.grade || student.grade === filters.grade;
      const matchesSearch = !filters.search || [student.firstName, student.lastName, student.email, student.phoneNumber].join(" ").toLowerCase().includes(filters.search.toLowerCase());
      const matchesDate = (() => {
        if (!filters.startDate && !filters.endDate) return true;
        const regDate = student.registration_date ? parseISO(student.registration_date) : null;
        if (!regDate) return false;
        return isWithinInterval(regDate, {
          start: filters.startDate ? parseISO(filters.startDate) : regDate,
          end: filters.endDate ? parseISO(filters.endDate) : regDate,
        });
      })();
      return matchesBoard && matchesGrade && matchesSearch && matchesDate;
    });
  }, [data, filters]);

  const toggleSelectAll = (checked: boolean) => {
    if (checked && filtered) {
      setSelected(new Set(filtered.map((s) => s.id)));
    } else {
      setSelected(new Set());
    }
  };

  const toggleRow = (id: string, checked: boolean) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (checked) next.add(id); else next.delete(id);
      return next;
    });
  };

  const bulkUpdate = async (status: "approved" | "rejected") => {
    if (!selected.size || bulkBusy) return;
    if (!window.confirm(`${status === "approved" ? "Approve and create accounts for" : "Reject"} ${selected.size} selected registrations?`)) return;
    setBulkBusy(true);
    const failed = new Set<string>();
    for (const id of selected) {
      try {
        if (status === "approved") {
          const { data, error } = await supabase.functions.invoke("approve-student-registration", { body: { registrationId: id } });
          if (error || data?.error || !data?.success) throw new Error("Approval failed");
          await supabase.from("audit_logs").insert({ action: "approve_student_registration", performed_by: adminId, entity_id: id, entity_type: "student_registration", details: "Approved and created accounts through bulk review" });
        } else {
          const { error } = await supabase.from("student_registrations").update({ approval_status: "rejected" }).eq("id", id).eq("approval_status", "pending").select("id").single();
          if (error) throw error;
          await supabase.from("audit_logs").insert({ action: "reject_student_registration", performed_by: adminId, entity_id: id, entity_type: "student_registration", details: "Rejected through bulk review" });
        }
      } catch { failed.add(id); }
    }
    toast({ title: `${selected.size - failed.size} registrations ${status}`, description: failed.size ? `${failed.size} failed; these remain selected for review.` : undefined, variant: failed.size ? "destructive" : "default" });
    setSelected(failed);
    setBulkBusy(false);
    await cache.invalidateQueries();
  };

  const sendVerificationReminder = async (student: StudentRegistration) => {
    setSendingReminder(student.id);
    try {
      const sendToStudent = !student.student_email_verified;
      const sendToParent = !student.parent_email_verified;

      if (!sendToStudent && !sendToParent) {
        toast({ title: "Both emails already verified", description: "No reminder needed." });
        setSendingReminder(null);
        return;
      }

      const { error } = await supabase.functions.invoke("send-email-verification", {
        body: {
          registrationId: student.id,
          studentEmail: student.email,
          studentName: `${student.firstName} ${student.lastName}`,
          studentToken: student.student_verification_token,
          parentEmail: student.parentEmail,
          parentName: student.parentName,
          parentToken: student.parent_verification_token,
          sendToStudent,
          sendToParent,
          isReminder: true,
        },
      });

      if (error) {
        throw error;
      }

      // Update verification_sent_at timestamp
      await supabase
        .from("student_registrations")
        .update({ verification_sent_at: new Date().toISOString() })
        .eq("id", student.id);

      toast({ 
        title: "Reminder sent", 
        description: `Verification reminder sent to ${sendToStudent && sendToParent ? "student and parent" : sendToStudent ? "student" : "parent"}.` 
      });
      refetch();
    } catch (error: any) {
      console.error("Error sending reminder:", error);
      toast({ 
        title: "Failed to send reminder", 
        description: error.message || "An error occurred", 
        variant: "destructive" 
      });
    } finally {
      setSendingReminder(null);
    }
  };

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle>Pending Student Approvals</CardTitle>
            <CardDescription>Review registrations submitted via self-signup.</CardDescription>
          </div>
          <Badge variant="secondary" className="text-sm">
            <Users className="h-4 w-4 mr-1" /> {filtered.length} pending
          </Badge>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid md:grid-cols-5 gap-3">
            <div className="flex items-center gap-2 md:col-span-2">
              <Search className="h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search name, email or phone"
                value={filters.search}
                onChange={(e) => setFilters((prev) => ({ ...prev, search: e.target.value }))}
              />
            </div>
            <Select value={filters.board} onValueChange={(board) => setFilters((prev) => ({ ...prev, board }))}>
              <SelectTrigger>
                <SelectValue placeholder="Filter by Board" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Boards</SelectItem>
                <SelectItem value="ICSE">ICSE</SelectItem>
                <SelectItem value="CBSE">CBSE</SelectItem>
                <SelectItem value="IGCSE">IGCSE</SelectItem>
                <SelectItem value="IB">IB</SelectItem>
                <SelectItem value="State Board">State Board</SelectItem>
              </SelectContent>
            </Select>
            <Input type="text" placeholder="Grade" value={filters.grade} onChange={(e) => setFilters((prev) => ({ ...prev, grade: e.target.value }))} />
            <div className="flex gap-2">
              <Input type="date" value={filters.startDate} onChange={(e) => setFilters((prev) => ({ ...prev, startDate: e.target.value }))} />
              <Input type="date" value={filters.endDate} onChange={(e) => setFilters((prev) => ({ ...prev, endDate: e.target.value }))} />
            </div>
          </div>

          <div className="flex gap-2">
            <Button variant="outline" onClick={() => bulkUpdate("rejected")} disabled={!selected.size || bulkBusy}>Bulk Reject</Button>
            <Button onClick={() => bulkUpdate("approved")} disabled={!selected.size || bulkBusy}>{bulkBusy ? "Processing…" : "Bulk Approve"}</Button>
          </div>

          {isError ? <div role="alert" className="space-y-2 text-destructive">Unable to load pending registrations.<Button variant="outline" onClick={() => void refetch()}>Retry</Button></div> : isLoading ? (
            <div className="space-y-2">
              {[...Array(4)].map((_, idx) => <Skeleton key={idx} className="h-12 w-full" />)}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-12">
                      <Checkbox
                        checked={selected.size === filtered.length && filtered.length > 0}
                        onCheckedChange={(checked) => toggleSelectAll(Boolean(checked))}
                      />
                    </TableHead>
                    <TableHead>Student</TableHead>
                    <TableHead>Email</TableHead>
                    <TableHead>Verification</TableHead>
                    <TableHead>Grade</TableHead>
                    <TableHead>Board</TableHead>
                    <TableHead>Parent</TableHead>
                    <TableHead>Registered</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filtered.map((student) => {
                    const needsReminder = !student.student_email_verified || !student.parent_email_verified;
                    return (
                      <TableRow key={student.id}>
                        <TableCell>
                          <Checkbox
                            checked={selected.has(student.id)}
                            onCheckedChange={(checked) => toggleRow(student.id, Boolean(checked))}
                          />
                        </TableCell>
                        <TableCell className="font-medium cursor-pointer" onClick={() => { setDetailStudent(student); setDetailOpen(true); }}>
                          {student.firstName} {student.lastName}
                        </TableCell>
                        <TableCell className="text-sm">{student.email}</TableCell>
                        <TableCell>
                          <div className="flex items-center gap-2">
                            <VerificationStatusBadge 
                              studentVerified={student.student_email_verified ?? false} 
                              parentVerified={student.parent_email_verified ?? false} 
                            />
                            {needsReminder && (
                              <TooltipProvider>
                                <Tooltip>
                                  <TooltipTrigger asChild>
                                    <Button
                                      variant="ghost"
                                      size="icon"
                                      className="h-8 w-8"
                                      onClick={() => sendVerificationReminder(student)}
                                      disabled={sendingReminder === student.id}
                                    >
                                      {sendingReminder === student.id ? (
                                        <Loader2 className="h-4 w-4 animate-spin" />
                                      ) : (
                                        <Mail className="h-4 w-4" />
                                      )}
                                    </Button>
                                  </TooltipTrigger>
                                  <TooltipContent>
                                    <p>Send verification reminder</p>
                                    {student.verification_sent_at && (
                                      <p className="text-xs text-muted-foreground">
                                        Last sent: {formatDistanceToNow(parseISO(student.verification_sent_at), { addSuffix: true })}
                                      </p>
                                    )}
                                  </TooltipContent>
                                </Tooltip>
                              </TooltipProvider>
                            )}
                          </div>
                        </TableCell>
                        <TableCell>{student.grade}</TableCell>
                        <TableCell>{student.board}</TableCell>
                        <TableCell>
                          <div className="text-sm">
                            <p className="font-medium">{student.parentName}</p>
                            <p className="text-muted-foreground">{student.parentPhone}</p>
                          </div>
                        </TableCell>
                        <TableCell className="text-sm text-muted-foreground">
                          {student.registration_date ? (
                            <div className="flex items-center gap-2">
                              <CalendarIcon className="h-4 w-4" />
                              {format(parseISO(student.registration_date), "dd MMM yyyy")}
                            </div>
                          ) : "-"}
                        </TableCell>
                        <TableCell className="text-right">
                          <ApprovalActions student={student} adminId={adminId} onActionComplete={() => { setSelected(new Set()); void cache.invalidateQueries(); }} />
                        </TableCell>
                      </TableRow>
                    );
                  })}
                  {!filtered.length && (
                    <TableRow>
                      <TableCell colSpan={9} className="text-center text-muted-foreground">No pending registrations match these filters.</TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      <StudentDetailModal student={detailStudent} open={detailOpen} onOpenChange={setDetailOpen} />
    </div>
  );
};
