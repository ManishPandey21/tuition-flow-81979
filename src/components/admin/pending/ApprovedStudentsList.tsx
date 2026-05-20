import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { format, parseISO, formatDistanceToNow } from "date-fns";
import { supabase } from "@/integrations/supabase/client";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { toast } from "@/hooks/use-toast";
import { Mail, Loader2, Search, Clock } from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

interface ApprovedStudent {
  id: string;
  first_name: string;
  last_name: string;
  email: string;
  parent_email: string;
  parent_name: string;
  grade: string;
  board: string;
  approval_date: string | null;
}

interface LastResend {
  entity_id: string;
  created_at: string;
}

export const ApprovedStudentsList = ({ adminId }: { adminId?: string }) => {
  const [search, setSearch] = useState("");
  const [pendingResend, setPendingResend] = useState<ApprovedStudent | null>(null);
  const [resendingId, setResendingId] = useState<string | null>(null);

  const { data: students, isLoading, refetch } = useQuery({
    queryKey: ["approved-student-registrations"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("student_registrations")
        .select("id, first_name, last_name, email, parent_email, parent_name, grade, board, approval_date")
        .eq("approval_status", "approved")
        .order("approval_date", { ascending: false });
      if (error) throw error;
      return (data || []) as ApprovedStudent[];
    },
  });

  const { data: lastResends, refetch: refetchLogs } = useQuery({
    queryKey: ["resend-welcome-email-logs"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("audit_logs")
        .select("entity_id, created_at")
        .eq("action", "resend_welcome_email")
        .order("created_at", { ascending: false });
      if (error) throw error;
      const map = new Map<string, string>();
      for (const row of (data || []) as LastResend[]) {
        if (!map.has(row.entity_id)) map.set(row.entity_id, row.created_at);
      }
      return map;
    },
  });

  const filtered = (students || []).filter((s) => {
    if (!search) return true;
    const q = search.toLowerCase();
    return (
      s.first_name?.toLowerCase().includes(q) ||
      s.last_name?.toLowerCase().includes(q) ||
      s.email?.toLowerCase().includes(q) ||
      s.parent_email?.toLowerCase().includes(q)
    );
  });

  const doResend = async () => {
    if (!pendingResend) return;
    const student = pendingResend;
    setResendingId(student.id);
    setPendingResend(null);
    try {
      const { data, error } = await supabase.functions.invoke("resend-welcome-email", {
        body: { registrationId: student.id },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      toast({
        title: "Welcome email resent",
        description: `New credentials sent to ${student.email}${
          data?.parentReset ? ` and ${student.parent_email}` : ""
        }.`,
      });
      refetchLogs();
    } catch (err: any) {
      console.error("Resend welcome email failed:", err);
      toast({
        title: "Failed to resend welcome email",
        description: err?.message || "Unknown error",
        variant: "destructive",
      });
    } finally {
      setResendingId(null);
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Approved Students</CardTitle>
        <CardDescription>
          Resend the welcome email with new login credentials. Resending generates a fresh temporary password.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex items-center gap-2 max-w-md">
          <Search className="h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search name or email"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        {isLoading ? (
          <div className="space-y-2">
            {[...Array(4)].map((_, i) => (
              <Skeleton key={i} className="h-12 w-full" />
            ))}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Student</TableHead>
                  <TableHead>Email</TableHead>
                  <TableHead>Grade / Board</TableHead>
                  <TableHead>Parent</TableHead>
                  <TableHead>Approved</TableHead>
                  <TableHead>Last Resent</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((s) => {
                  const lastResent = lastResends?.get(s.id);
                  return (
                    <TableRow key={s.id}>
                      <TableCell className="font-medium">
                        {s.first_name} {s.last_name}
                      </TableCell>
                      <TableCell className="text-sm">{s.email}</TableCell>
                      <TableCell>
                        <Badge variant="outline">{s.grade}</Badge>{" "}
                        <span className="text-muted-foreground text-xs">{s.board}</span>
                      </TableCell>
                      <TableCell className="text-sm">
                        <div>{s.parent_name}</div>
                        <div className="text-muted-foreground text-xs">{s.parent_email}</div>
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {s.approval_date ? format(parseISO(s.approval_date), "dd MMM yyyy") : "-"}
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {lastResent ? (
                          <div className="flex items-center gap-1">
                            <Clock className="h-3 w-3" />
                            {formatDistanceToNow(parseISO(lastResent), { addSuffix: true })}
                          </div>
                        ) : (
                          "Never"
                        )}
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setPendingResend(s)}
                          disabled={resendingId === s.id}
                        >
                          {resendingId === s.id ? (
                            <Loader2 className="h-4 w-4 animate-spin mr-1" />
                          ) : (
                            <Mail className="h-4 w-4 mr-1" />
                          )}
                          Resend Welcome Email
                        </Button>
                      </TableCell>
                    </TableRow>
                  );
                })}
                {!filtered.length && (
                  <TableRow>
                    <TableCell colSpan={7} className="text-center text-muted-foreground">
                      No approved students found.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>
        )}
      </CardContent>

      <AlertDialog open={!!pendingResend} onOpenChange={(o) => !o && setPendingResend(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Resend welcome email?</AlertDialogTitle>
            <AlertDialogDescription>
              A new temporary password will be generated for{" "}
              <strong>
                {pendingResend?.first_name} {pendingResend?.last_name}
              </strong>{" "}
              and their parent. Their previous password will no longer work. This action will be recorded in the audit log.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={doResend}>Resend</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
};
