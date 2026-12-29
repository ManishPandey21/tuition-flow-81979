import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { PERIODS, reportNamed, type ReportFilters } from "@/lib/reports";

export const FREQUENCIES: Record<string, string> = { daily: "Every day at 7 am", weekly: "Every Monday at 7 am", monthly: "On the 1st of each month at 7 am" };
const EMAIL = /^[^@\s,;<>]+@[^@\s,;<>]+\.[^@\s,;<>]+$/;

interface ScheduleReportDialogProps {
  reportId: string;
  filters: ReportFilters;
  /** The class, grade and subject in words. */
  details: [string, string][];
  /** The first address filled in. */
  sender: string;
  onClose: () => void;
}

export const ScheduleReportDialog = ({ reportId, filters, details, sender, onClose }: ScheduleReportDialogProps) => {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const definition = reportNamed(reportId)!;
  const [name, setName] = useState([definition.name, ...details.map(([, value]) => value)].join(", "));
  const [frequency, setFrequency] = useState("weekly");
  const [recipients, setRecipients] = useState(sender);
  const [saving, setSaving] = useState(false);
  const addresses = [...new Set(recipients.split(/[\s,;]+/).filter(Boolean).map((address) => address.toLowerCase()))];
  const wrong = addresses.filter((address) => !EMAIL.test(address));
  const ready = name.trim() && addresses.length > 0 && addresses.length <= 10 && wrong.length === 0;

  const save = async () => {
    setSaving(true);
    try {
      const { data: { user: account } } = await supabase.auth.getUser();
      const { data: config, error } = await supabase.from("report_configurations")
        .insert({ name: name.trim(), category: reportId, report_type: "custom", filters: { ...filters }, created_by: account?.id }).select("id").single();
      if (error) throw error;
      const { error: scheduleError } = await supabase.from("scheduled_reports")
        .insert({ name: name.trim(), report_config_id: config.id, schedule_type: frequency, recipients: addresses, format: "excel", created_by: account?.id });
      if (scheduleError) {
        await supabase.from("report_configurations").delete().eq("id", config.id);
        throw scheduleError;
      }
      await queryClient.invalidateQueries({ queryKey: ["scheduled-reports"] });
      toast({ title: "Schedule saved", description: `${FREQUENCIES[frequency]}. You can change or stop it under Scheduled Emails.` });
      onClose();
    } catch (error) {
      toast({ title: "Could not save the schedule", description: (error as { message?: string }).message, variant: "destructive" });
      setSaving(false);
    }
  };

  return (
    <Dialog open onOpenChange={(open) => { if (!open && !saving) onClose(); }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Email this report regularly</DialogTitle>
          <DialogDescription>
            Each email has fresh figures for the period “{PERIODS[filters.period]}” and an Excel file. Reports hold family details, so send them to staff only.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="schedule-name">Name</Label>
            <Input id="schedule-name" maxLength={120} value={name} onChange={(event) => setName(event.target.value)} />
          </div>
          <div className="space-y-2">
            <Label>How often</Label>
            <Select value={frequency} onValueChange={setFrequency}>
              <SelectTrigger aria-label="How often"><SelectValue /></SelectTrigger>
              <SelectContent>{Object.entries(FREQUENCIES).map(([value, label]) => <SelectItem key={value} value={value}>{label}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="schedule-to">Send to</Label>
            <Textarea id="schedule-to" rows={3} value={recipients} aria-invalid={wrong.length > 0} aria-describedby="schedule-help" onChange={(event) => setRecipients(event.target.value)} />
            <p id="schedule-help" className={`text-sm ${wrong.length || addresses.length > 10 ? "text-destructive" : "text-muted-foreground"}`}>
              {wrong.length ? `Check ${wrong.join(", ")}` : addresses.length > 10 ? "Use at most 10 addresses" : "Up to 10 email addresses, with a comma or a new line between them"}
            </p>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" disabled={saving} onClick={onClose}>Cancel</Button>
          <Button disabled={!ready || saving} onClick={save}>{saving ? "Saving…" : "Save schedule"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
