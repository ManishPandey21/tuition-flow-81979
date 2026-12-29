import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Trash2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useToast } from "@/hooks/use-toast";
import { dateText } from "@/lib/feeDocuments";
import { PERIODS, reportNamed, type ReportFilters } from "@/lib/reports";
import { FREQUENCIES } from "./ScheduleReportDialog";

const loadSchedules = async () => {
  const { data, error } = await supabase.from("scheduled_reports")
    .select("id, name, schedule_type, recipients, is_active, next_run_at, report_config_id, report_configurations(category, filters), report_runs(status, error_message, started_at)")
    .order("created_at", { ascending: false })
    .order("started_at", { referencedTable: "report_runs", ascending: false }).limit(1, { referencedTable: "report_runs" });
  if (error) throw error;
  // Schedules from the old page name reports that no longer exist.
  return data.filter((schedule) => reportNamed(schedule.report_configurations?.category ?? ""));
};
type Schedule = Awaited<ReturnType<typeof loadSchedules>>[number];

const ScheduledReports = () => {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState<string>();
  const [removing, setRemoving] = useState<Schedule>();
  const [sending, setSending] = useState<Schedule>();
  const { data: schedules = [], isPending, isError } = useQuery({ queryKey: ["scheduled-reports"], queryFn: loadSchedules });

  const run = async (schedule: Schedule, action: () => Promise<string>) => {
    setBusy(schedule.id);
    try {
      toast({ title: await action() });
    } catch (error) {
      toast({ title: "That did not work", description: (error as { message?: string }).message, variant: "destructive" });
    } finally {
      await queryClient.invalidateQueries({ queryKey: ["scheduled-reports"] });
      setBusy(undefined);
    }
  };

  const toggle = (schedule: Schedule) => run(schedule, async () => {
    const { error } = await supabase.from("scheduled_reports").update({ is_active: !schedule.is_active }).eq("id", schedule.id);
    if (error) throw error;
    return schedule.is_active ? "Schedule paused" : "Schedule switched on";
  });

  const sendNow = (schedule: Schedule) => run(schedule, async () => {
    const { data, error } = await supabase.functions.invoke("send-scheduled-reports", { body: { scheduleId: schedule.id } });
    if (error) throw new Error("The report could not be sent. Try again in a few minutes.");
    if (data.problems.length) throw new Error(data.problems.join(". "));
    return `Sent to ${data.sent} ${data.sent === 1 ? "address" : "addresses"}`;
  });

  const remove = (schedule: Schedule) => run(schedule, async () => {
    // The schedule goes with its saved report.
    const { error } = await supabase.from("report_configurations").delete().eq("id", schedule.report_config_id!);
    if (error) throw error;
    return "Schedule deleted";
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle>Scheduled emails</CardTitle>
        <CardDescription>To add one, open All Reports, choose the report and its filters, then press “Email regularly”.</CardDescription>
      </CardHeader>
      <CardContent>
        {isError ? <p role="alert" className="py-8 text-center text-destructive">The schedules could not be loaded. Reload the page to try again.</p>
          : isPending ? <p className="py-8 text-center text-muted-foreground">Loading…</p>
          : schedules.length === 0 ? <p className="py-8 text-center text-muted-foreground">No reports are emailed yet.</p>
          : (
            <Table>
              <TableHeader>
                <TableRow><TableHead>Report</TableHead><TableHead>Sent</TableHead><TableHead>To</TableHead><TableHead>Next</TableHead><TableHead>Last time</TableHead><TableHead className="text-right">Actions</TableHead></TableRow>
              </TableHeader>
              <TableBody>
                {schedules.map((schedule) => {
                  const last = schedule.report_runs[0];
                  const filters = schedule.report_configurations!.filters as unknown as ReportFilters;
                  return (
                    <TableRow key={schedule.id}>
                      <TableCell>
                        <p className="font-medium">{schedule.name}</p>
                        <p className="text-sm text-muted-foreground">{reportNamed(schedule.report_configurations!.category)!.name}, {PERIODS[filters.period].toLowerCase()}</p>
                      </TableCell>
                      <TableCell>{FREQUENCIES[schedule.schedule_type]}</TableCell>
                      <TableCell className="break-all">{(schedule.recipients as string[]).join(", ")}</TableCell>
                      <TableCell className="whitespace-nowrap">{schedule.is_active && schedule.next_run_at ? dateText(schedule.next_run_at) : <Badge variant="secondary">Paused</Badge>}</TableCell>
                      <TableCell>
                        {!last ? "Not sent yet" : (
                          <>
                            <span className="whitespace-nowrap">{dateText(last.started_at!)}</span>
                            {last.status === "failed" && <p className="text-sm text-destructive">{last.error_message}</p>}
                            {last.status === "running" && <p className="text-sm text-muted-foreground">Not finished</p>}
                          </>
                        )}
                      </TableCell>
                      <TableCell>
                        <div className="flex justify-end gap-2">
                          <Button size="sm" variant="outline" disabled={busy === schedule.id} onClick={() => setSending(schedule)}>Send now</Button>
                          <Button size="sm" variant="outline" disabled={busy === schedule.id} onClick={() => toggle(schedule)}>{schedule.is_active ? "Pause" : "Switch on"}</Button>
                          <Button size="sm" variant="ghost" disabled={busy === schedule.id} aria-label={`Delete ${schedule.name}`} onClick={() => setRemoving(schedule)}><Trash2 className="h-4 w-4" /></Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
      </CardContent>
      <AlertDialog open={Boolean(removing ?? sending)} onOpenChange={(open) => { if (!open) { setRemoving(undefined); setSending(undefined); } }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{removing ? "Delete this schedule?" : "Send this report now?"}</AlertDialogTitle>
            <AlertDialogDescription>
              {removing ? `“${removing.name}” will no longer be emailed.` : `“${sending?.name}” goes to ${(sending?.recipients as string[] | undefined)?.join(", ")}.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => { if (removing) void remove(removing); else if (sending) void sendNow(sending); }}>{removing ? "Delete" : "Send"}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
};

export default ScheduledReports;
