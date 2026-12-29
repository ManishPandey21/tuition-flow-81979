import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { useToast } from "@/hooks/use-toast";
import { invokeFunction } from "@/lib/invokeFunction";
import { STAFF_AREAS, type StaffAccount } from "@/lib/staffAccess";

const NEW = { full_name: "", email: "", phone: "", job_title: "Front desk", permissions: ["fees", "students", "registrations"] };
type Draft = typeof NEW & { id?: string };

/** Accounts for front desk and office staff, and what each may do. */
export const StaffAccounts = () => {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState<Draft>();
  const { data: staff, isPending, isError, refetch } = useQuery({
    queryKey: ["staff-accounts"],
    queryFn: async () => {
      const { data, error } = await supabase.from("staff_members").select("*").order("full_name").order("id");
      if (error) throw error;
      return data;
    },
  });
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["staff-accounts"] });

  const save = useMutation({
    mutationFn: async ({ id, email, ...details }: Draft) => {
      const phone = details.phone.trim();
      if (!id) {
        const { emailed } = await invokeFunction("register-staff", { email: email.trim(), fullName: details.full_name.trim(), phone, jobTitle: details.job_title.trim(), permissions: details.permissions });
        return emailed ? `Sign-in details were emailed to ${email}.` : `The account is ready, but the sign-in email could not be sent to ${email}. Ask them to use Forgot password on the sign-in page.`;
      }
      const { error } = await supabase.from("staff_members").update({ full_name: details.full_name.trim(), job_title: details.job_title.trim(), phone: phone || null, permissions: details.permissions }).eq("id", id).select("id").single();
      if (error) throw error;
      return "The changes apply straight away.";
    },
    onSuccess: (description) => { toast({ title: "Staff account saved", description }); setDraft(undefined); void refresh(); },
    onError: (error) => toast({ title: "Could not save the staff account", description: error.message, variant: "destructive" }),
  });
  const turn = useMutation({
    mutationFn: async ({ id, is_active }: Pick<StaffAccount, "id" | "is_active">) => {
      const { error } = await supabase.from("staff_members").update({ is_active }).eq("id", id).select("id").single();
      if (error) throw error;
    },
    onError: (error) => toast({ title: "Could not change the account", description: error.message, variant: "destructive" }),
    onSettled: refresh,
  });

  const set = (change: Partial<Draft>) => setDraft((current) => current && { ...current, ...change });
  const submit = (event: FormEvent) => { event.preventDefault(); if (draft) save.mutate(draft); };

  return (
    <Card>
      <CardHeader className="flex-row flex-wrap items-start justify-between gap-4 space-y-0">
        <div className="space-y-1.5">
          <CardTitle>Staff</CardTitle>
          <CardDescription className="max-w-prose">Front desk and office accounts. Each one opens only the areas you choose. Staff can never delete students or payments, give refunds or discounts, or open settings.</CardDescription>
        </div>
        <Button onClick={() => setDraft(NEW)}><Plus className="mr-2 h-4 w-4" />Add staff</Button>
      </CardHeader>
      <CardContent>
        {isError ? <div role="alert" className="space-y-3 text-sm"><p className="text-destructive">Staff accounts could not be loaded.</p><Button variant="outline" size="sm" onClick={() => refetch()}>Try again</Button></div>
          : isPending ? <p className="text-sm text-muted-foreground">Loading…</p>
          : staff.length === 0 ? <p className="text-sm text-muted-foreground">No staff accounts yet. Add one so someone can take fees without an administrator's sign-in.</p>
          : (
            <ul className="divide-y">
              {staff.map((person) => (
                <li key={person.id} className="flex flex-wrap items-center gap-4 py-4">
                  <div className="min-w-0 flex-1 basis-64">
                    <p className="font-medium">{person.full_name} <span className="font-normal text-muted-foreground">· {person.job_title}</span></p>
                    <p className="break-words text-sm text-muted-foreground">{person.email}</p>
                    <div className="mt-2 flex flex-wrap gap-1">{STAFF_AREAS.filter(({ area }) => person.permissions.includes(area)).map(({ area, label }) => <Badge key={area} variant="secondary">{label}</Badge>)}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Switch id={`staff-on-${person.id}`} checked={person.is_active} disabled={turn.isPending} onCheckedChange={(is_active) => turn.mutate({ id: person.id, is_active })} aria-label={`${person.full_name} can sign in and work`} />
                    <span className="w-8 text-sm" aria-hidden="true">{person.is_active ? "On" : "Off"}</span>
                  </div>
                  <Button variant="outline" size="sm" aria-label={`Change ${person.full_name}`} onClick={() => setDraft({ ...person, phone: person.phone ?? "" })}>Change</Button>
                </li>
              ))}
            </ul>
          )}
      </CardContent>
      <Dialog open={Boolean(draft)} onOpenChange={(open) => { if (!open && !save.isPending) setDraft(undefined); }}>
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          {draft && (
            <form onSubmit={submit} className="space-y-5">
              <DialogHeader>
                <DialogTitle>{draft.id ? `Change ${draft.full_name || "staff account"}` : "Add staff"}</DialogTitle>
                <DialogDescription>{draft.id ? "The sign-in email stays the same." : "They get their own password by email."}</DialogDescription>
              </DialogHeader>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2"><Label htmlFor="staff-name">Full name</Label><Input id="staff-name" required maxLength={100} value={draft.full_name} onChange={(e) => set({ full_name: e.target.value })} /></div>
                <div className="space-y-2"><Label htmlFor="staff-job">Job title</Label><Input id="staff-job" required maxLength={60} value={draft.job_title} onChange={(e) => set({ job_title: e.target.value })} /></div>
                <div className="space-y-2"><Label htmlFor="staff-email">Email</Label><Input id="staff-email" type="email" required maxLength={255} disabled={Boolean(draft.id)} value={draft.email} onChange={(e) => set({ email: e.target.value })} /></div>
                <div className="space-y-2"><Label htmlFor="staff-phone">Phone (optional)</Label><Input id="staff-phone" type="tel" maxLength={20} value={draft.phone} onChange={(e) => set({ phone: e.target.value })} /></div>
              </div>
              <fieldset className="space-y-3">
                <legend className="text-sm font-medium">What they can do</legend>
                {STAFF_AREAS.map(({ area, label, about }) => (
                  <div key={area} className="flex items-start gap-3">
                    <Checkbox id={`area-${area}`} className="mt-0.5" checked={draft.permissions.includes(area)} onCheckedChange={(on) => set({ permissions: on ? [...draft.permissions, area] : draft.permissions.filter((entry) => entry !== area) })} aria-describedby={`area-${area}-about`} />
                    <div><Label htmlFor={`area-${area}`}>{label}</Label><p id={`area-${area}-about`} className="text-sm text-muted-foreground">{about}</p></div>
                  </div>
                ))}
              </fieldset>
              <DialogFooter>
                <Button type="button" variant="outline" disabled={save.isPending} onClick={() => setDraft(undefined)}>Cancel</Button>
                <Button type="submit" disabled={save.isPending || draft.permissions.length === 0}>{save.isPending ? "Saving…" : draft.id ? "Save changes" : "Add staff"}</Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </Card>
  );
};
