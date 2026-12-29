import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { useToast } from "@/hooks/use-toast";

interface Saved {
  on: boolean; saved: boolean; phoneNumberId: string; businessAccountId: string; webhookUrl: string; verifyToken: string; webhookConfirmed: boolean;
  lastError: string | null; lastErrorAt: string | null; counts: { agreed: number; sent: number; delivered: number; failed: number } | null;
}
interface Checked { number: string; name: string; wordings: { type: string; status: string; category: string }[] }

const WORDINGS: Record<string, string> = { absence: "Absence", fee: "Fees", timetable: "Class changes", result: "Results" };
const STATUS: Record<string, string> = { APPROVED: "Approved", PENDING: "Waiting for Meta", REJECTED: "Rejected by Meta", MISSING: "Not sent to Meta yet", PAUSED: "Paused by Meta", DISABLED: "Switched off by Meta" };

const ask = async <T,>(body: Record<string, unknown>): Promise<T> => {
  const { data, error } = await supabase.functions.invoke("whatsapp-settings", { body });
  if (error) {
    const response = "context" in error ? error.context : undefined;
    const result = response instanceof Response ? await response.json().catch(() => null) : null;
    throw new Error(result?.error || "The WhatsApp settings could not be reached. Please try again.");
  }
  if (data?.error) throw new Error(data.error);
  return data as T;
};

const Fixed = ({ id, label, value }: { id: string; label: string; value: string }) => (
  <div className="space-y-2"><Label htmlFor={id}>{label}</Label><Input id={id} readOnly value={value} onFocus={(event) => event.target.select()} /></div>
);

/** Connects the centre's own WhatsApp Business account, and holds the switch for WhatsApp alerts. */
const WhatsAppSettings = () => {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [typed, setTyped] = useState<{ phoneNumberId?: string; businessAccountId?: string; accessToken?: string; appSecret?: string }>({});
  const [testNumber, setTestNumber] = useState("+91");
  const [pin, setPin] = useState("");
  const [checked, setChecked] = useState<Checked | null>(null);
  const { data, isPending, isError, refetch } = useQuery({ queryKey: ["whatsapp-settings"], queryFn: () => ask<Saved>({ action: "read" }) });

  const run = useMutation({
    mutationFn: async ({ body }: { body: Record<string, unknown>; done: string }) => ask<Checked | { success: true }>(body),
    onSuccess: (result, { body, done }) => {
      if ("wordings" in result) setChecked(result);
      if (body.action === "save") { setTyped({}); setChecked(null); }
      toast({ title: done });
    },
    onError: (error) => toast({ title: "That did not work", description: error.message, variant: "destructive" }),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["whatsapp-settings"] }),
  });
  const act = (body: Record<string, unknown>, done: string) => run.mutate({ body, done });

  if (isPending) return <p className="text-sm text-muted-foreground">Loading…</p>;
  if (isError) return <div role="alert" className="text-sm"><p className="mb-3 text-destructive">The WhatsApp settings could not be loaded.</p><Button variant="outline" size="sm" onClick={() => refetch()}>Try again</Button></div>;

  const value = (key: "phoneNumberId" | "businessAccountId") => typed[key] ?? data[key];
  const set = (key: keyof typeof typed) => (event: React.ChangeEvent<HTMLInputElement>) => setTyped((now) => ({ ...now, [key]: event.target.value }));
  const dirty = Object.values(typed).some(Boolean);
  const ready = data.saved && !dirty && !run.isPending;

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-3"><CardTitle>WhatsApp alerts</CardTitle><Badge variant="secondary">{data.on ? "On" : "Off"}</Badge></div>
          <CardDescription>
            Parents can get WhatsApp messages about absences, fees, class changes and results, between 7 am and 9 pm. A message goes only to a parent who has agreed on their Alerts page. Meta charges the centre for each delivered message.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center gap-3">
            <Switch id="whatsapp-on" checked={data.on} disabled={run.isPending || (!data.on && !ready)} onCheckedChange={(on) => act({ action: "activate", on }, on ? "WhatsApp alerts are on" : "WhatsApp alerts are off")} />
            <Label htmlFor="whatsapp-on">Send WhatsApp alerts</Label>
          </div>
          {!data.on && <p className="text-sm text-muted-foreground">This can be switched on once the three steps below are done.</p>}
          {data.counts && <p className="text-sm">{data.counts.agreed} {data.counts.agreed === 1 ? "parent has" : "parents have"} agreed. In the last 30 days: {data.counts.sent} sent, {data.counts.delivered} of them delivered, {data.counts.failed} failed.</p>}
          {data.lastError && <p className="rounded-md bg-muted p-3 text-sm">Last problem{data.lastErrorAt && `, ${new Date(data.lastErrorAt).toLocaleString("en-IN")}`}: {data.lastError}</p>}
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>1. Connect your account</CardTitle><CardDescription>Copy these from your app in Meta for Developers. Use a permanent access token from a system user, because the one on the setup page stops working after a day.</CardDescription></CardHeader>
        <CardContent>
          <form className="space-y-4" autoComplete="off" onSubmit={(event) => {
            event.preventDefault();
            act({ action: "save", phoneNumberId: value("phoneNumberId"), businessAccountId: value("businessAccountId"), ...(typed.accessToken ? { accessToken: typed.accessToken } : {}), ...(typed.appSecret ? { appSecret: typed.appSecret } : {}) }, "WhatsApp details saved");
          }}>
            <div className="space-y-2"><Label htmlFor="wa-number">Phone number ID</Label><Input id="wa-number" inputMode="numeric" required pattern="\s*\d{5,25}\s*" title="Digits only" value={value("phoneNumberId")} onChange={set("phoneNumberId")} /></div>
            <div className="space-y-2"><Label htmlFor="wa-account">WhatsApp Business account ID</Label><Input id="wa-account" inputMode="numeric" required pattern="\s*\d{5,25}\s*" title="Digits only" value={value("businessAccountId")} onChange={set("businessAccountId")} /></div>
            <div className="space-y-2"><Label htmlFor="wa-token">Access token</Label><Input id="wa-token" type="password" autoComplete="new-password" required={!data.saved} placeholder={data.saved ? "Saved securely. Leave blank to keep it." : ""} value={typed.accessToken ?? ""} onChange={set("accessToken")} /></div>
            <div className="space-y-2"><Label htmlFor="wa-secret">App secret</Label><Input id="wa-secret" type="password" autoComplete="new-password" required={!data.saved} placeholder={data.saved ? "Saved securely. Leave blank to keep it." : ""} value={typed.appSecret ?? ""} onChange={set("appSecret")} /></div>
            {data.on && dirty && <p className="text-sm text-muted-foreground">Saving switches WhatsApp alerts off until you switch them on again.</p>}
            <Button type="submit" disabled={run.isPending || !dirty}>Save</Button>
          </form>
          {data.saved && (
            <form className="mt-6 space-y-2 border-t pt-4" autoComplete="off" onSubmit={(event) => { event.preventDefault(); act({ action: "register", pin }, "Number registered"); setPin(""); }}>
              <Label htmlFor="wa-pin">Register the number with a 6-digit PIN</Label>
              <div className="flex flex-wrap gap-3">
                <Input id="wa-pin" type="password" inputMode="numeric" autoComplete="new-password" className="min-w-0 flex-1" required pattern="\d{6}" maxLength={6} title="Six digits" aria-describedby="wa-pin-about" value={pin} onChange={(event) => setPin(event.target.value)} />
                <Button type="submit" variant="outline" disabled={!ready}>Register number</Button>
              </div>
              <p id="wa-pin-about" className="text-sm text-muted-foreground">Needed once for a new number. Choose the PIN yourself and keep it, because Meta may ask for it again. The site does not save it.</p>
            </form>
          )}
        </CardContent>
      </Card>

      {data.saved && (
        <>
          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-3"><CardTitle>2. Connect delivery news</CardTitle><Badge variant="secondary">{data.webhookConfirmed ? "Connected" : "Not connected"}</Badge></div>
              <CardDescription>In your Meta app, open the WhatsApp use case, then Configuration, and paste these two under Webhook. Then subscribe to “messages”. This is how a parent's STOP reaches the site.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <Fixed id="wa-callback" label="Callback URL" value={data.webhookUrl} />
              <Fixed id="wa-verify" label="Verify token" value={data.verifyToken} />
              {!data.webhookConfirmed && <Button variant="outline" onClick={() => refetch()}>Check again</Button>}
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>3. Get the message wordings approved</CardTitle><CardDescription>Meta reads each wording before it can be used, usually within a day.</CardDescription></CardHeader>
            <CardContent className="space-y-4">
              {checked && (
                <>
                  <p className="text-sm">Connected to {checked.number}{checked.name && ` (${checked.name})`}.</p>
                  <ul className="divide-y border-y text-sm">
                    {checked.wordings.map(({ type, status, category }) => (
                      <li key={type} className="flex flex-wrap items-center justify-between gap-2 py-2">
                        <span>{WORDINGS[type] ?? type}</span>
                        <span className="text-muted-foreground">{STATUS[status] ?? status}{category === "MARKETING" && ", charged at the higher marketing price"}</span>
                      </li>
                    ))}
                  </ul>
                </>
              )}
              <div className="flex flex-wrap gap-3">
                <Button disabled={!ready} onClick={() => act({ action: "request-approval" }, "Wordings sent to Meta")}>Send wordings to Meta</Button>
                <Button variant="outline" disabled={!ready} onClick={() => act({ action: "check" }, "Connection works")}>Check connection</Button>
              </div>
              <form className="flex flex-wrap items-end gap-3 border-t pt-4" onSubmit={(event) => { event.preventDefault(); act({ action: "send-test", number: testNumber.replace(/[\s-]/g, "") }, "Test message sent"); }}>
                <div className="min-w-0 flex-1 space-y-2"><Label htmlFor="wa-test">Send a test to your own number</Label><Input id="wa-test" type="tel" required pattern="\+[\d\s\-]{10,20}" title="Start with + and the country code" value={testNumber} onChange={(event) => setTestNumber(event.target.value)} /></div>
                <Button type="submit" variant="outline" disabled={!ready}>Send test</Button>
              </form>
              <p className="text-sm text-muted-foreground">The test uses the absence wording, so it works once that one is approved.</p>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
};

export default WhatsAppSettings;
