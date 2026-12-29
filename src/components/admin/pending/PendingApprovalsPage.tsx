import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { format, parseISO, formatDistanceToNow } from "date-fns";
import { supabase } from "@/integrations/supabase/client";
import { StudentRegistration } from "@/types/studentRegistration";
import { BOARDS, GRADES } from "@/lib/curriculum";
import { dayInIndia } from "@/lib/feeBalance";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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

export const PendingApprovalsPage = () => {
  const cache = useQueryClient();
  const [bulkBusy, setBulkBusy] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [detailStudent, setDetailStudent] = useState<StudentRegistration | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);
  const [filters, setFilters] = useState<Filters>({ board: "all", grade: "all", startDate: "", endDate: "", search: "" });
  const [sendingReminder, setSendingReminder] = useState<string | null>(null);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["pending-student-registrations"],
    queryFn: async () => {
      const { data, error } = await supabase
        .rpc("registrations_for_review")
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
        verification_sent_at: record.verification_sent_at,
      })) as StudentRegistration[];
    },
  });

  // Selected rows that a filter would hide must not be approved or rejected unseen.
  const change = (next: Partial<Filters>) => {
    setFilters((current) => ({ ...current, ...next }));
    setSelected(new Set());
  };

  // Families type their grade when they register, so also offer any that isn't a plain number.
  const grades = useMemo(() => [...new Set([...GRADES, ...(data ?? []).map((student) => student.grade?.trim()).filter(Boolean)])], [data]);

  const filtered = useMemo(() => {
    if (!data) return [];
    return data.filter((student) => {
      const matchesBoard = filters.board === "all" || student.board === filters.board;
      const matchesGrade = filters.grade === "all" || student.grade?.trim() === filters.grade;
      const matchesSearch = !filters.search || [student.firstName, student.lastName, student.email, student.phoneNumber].join(" ").toLowerCase().includes(filters.search.toLowerCase());
      const day = student.registration_date ? dayInIndia(student.registration_date) : "";
      const matchesDate = (!filters.startDate || day >= filters.startDate) && (!filters.endDate || (day !== "" && day <= filters.endDate));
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
        } else {
          const { error } = await supabase.rpc("review_registration", { p_id: id, p_changes: { approval_status: "rejected" } });
          if (error) throw error;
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
          sendToStudent,
          sendToParent,
          isReminder: true,
        },
      });

      if (error) {
        throw error;
      }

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
          <div className="grid items-end gap-4 sm:grid-cols-2 xl:grid-cols-[minmax(0,2fr)_repeat(4,minmax(0,1fr))]">
            <div className="space-y-2 sm:col-span-2 xl:col-span-1">
              <Label htmlFor="pending-search">Search</Label>
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input id="pending-search" className="pl-9" placeholder="Name, email or phone" value={filters.search} onChange={(e) => change({ search: e.target.value })} />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="pending-board">Board</Label>
              <Select value={filters.board} onValueChange={(board) => change({ board })}>
                <SelectTrigger id="pending-board"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All boards</SelectItem>
                  {[...BOARDS, "State Board"].map((board) => <SelectItem key={board} value={board}>{board}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="pending-grade">Grade</Label>
              <Select value={filters.grade} onValueChange={(grade) => change({ grade })}>
                <SelectTrigger id="pending-grade"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All grades</SelectItem>
                  {grades.map((grade) => <SelectItem key={grade} value={grade}>{/^\d+$/.test(grade) ? `Grade ${grade}` : grade}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="pending-from">Registered from</Label>
              <Input id="pending-from" type="date" max={filters.endDate || undefined} value={filters.startDate} onChange={(e) => change({ startDate: e.target.value })} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="pending-to">Registered to</Label>
              <Input id="pending-to" type="date" min={filters.startDate || undefined} value={filters.endDate} onChange={(e) => change({ endDate: e.target.value })} />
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
                        aria-label="Select all registrations"
                        onCheckedChange={(checked) => toggleSelectAll(Boolean(checked))}
                      />
                    </TableHead>
                    <TableHead>Student</TableHead>
                    <TableHead>Verification</TableHead>
                    <TableHead>Grade</TableHead>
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
                            aria-label={`Select ${student.firstName} ${student.lastName}`}
                            onCheckedChange={(checked) => toggleRow(student.id, Boolean(checked))}
                          />
                        </TableCell>
                        <TableCell className="font-medium">
                          <button type="button" className="text-left rounded-sm hover:underline underline-offset-4" onClick={() => { setDetailStudent(student); setDetailOpen(true); }}>{student.firstName} {student.lastName}</button>
                          <p className="text-sm font-normal text-muted-foreground">{student.email}</p>
                        </TableCell>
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
                                    <Button aria-label={`Send verification reminder to ${student.firstName} ${student.lastName}`}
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
                        <TableCell className="whitespace-nowrap">{student.grade}, {student.board}</TableCell>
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
                          <ApprovalActions student={student} onActionComplete={() => { setSelected(new Set()); void cache.invalidateQueries(); }} />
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
