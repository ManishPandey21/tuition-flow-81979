import { useEffect, useState } from "react";
import { z } from "zod";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Loader2, Phone, Save, ShieldCheck } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { Switch } from "@/components/ui/switch";

const settingsSchema = z.object({
  accountSid: z.string().trim().regex(/^AC[0-9a-fA-F]{32}$/, "Enter a valid Twilio Account SID"),
  serviceSid: z.string().trim().regex(/^VA[0-9a-fA-F]{32}$/, "Enter a valid Twilio Verify Service SID"),
  authToken: z.string().trim().min(20, "Enter a valid authentication token").max(200).or(z.literal("")),
});

export default function PhoneLoginSettings() {
  const { toast } = useToast();
  const [loading, setLoading] = useState(true);
  const [enabled, setEnabled] = useState(false);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [available, setAvailable] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [tokenConfigured, setTokenConfigured] = useState(false);
  const [error, setError] = useState("");
  const [values, setValues] = useState({ accountSid: "", serviceSid: "", authToken: "" });

  useEffect(() => {
    let active = true;
    supabase.functions.invoke("phone-login-settings", { body: { action: "read" } }).then(({ data, error }) => {
      if (!active) return;
      if (error || data?.error) setError("Unable to load SMS settings. Please try again later.");
      else {
        setValues({ accountSid: data?.accountSid || "", serviceSid: data?.serviceSid || "", authToken: "" });
        setTokenConfigured(Boolean(data?.tokenConfigured));
        setEnabled(Boolean(data?.enabled));
        setAvailable(true);
      }
      setLoading(false);
    });
    return () => { active = false; };
  }, []);

  const invoke = async (body: Record<string, unknown>) => {
    const { data, error } = await supabase.functions.invoke("phone-login-settings", { body });
    if (error) {
      const response = "context" in error ? error.context : undefined;
      const result = response instanceof Response ? await response.json().catch(() => null) : null;
      throw new Error(result?.error || "Unable to complete the SMS settings request");
    }
    if (data?.error) throw new Error(data.error);
  };
  const test = async () => {
    setTesting(true); setError("");
    try {
      await invoke({ action: "test" });
      toast({ title: "Twilio connection verified", description: "No SMS was sent." });
    } catch (error) { setError(error instanceof Error ? error.message : "Unable to check Twilio"); }
    finally { setTesting(false); }
  };
  const update = (key: keyof typeof values, value: string) => { setValues(current => ({ ...current, [key]: value })); setDirty(true); };

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    const parsed = settingsSchema.safeParse(values);
    if (!parsed.success) { setError(parsed.error.issues[0]?.message || "Check your SMS settings"); return; }
    if (!parsed.data.authToken && !tokenConfigured) { setError("Add the authentication token before saving"); return; }
    setSaving(true);
    setError("");
    try {
      await invoke({ action: "save", enabled: false, accountSid: parsed.data.accountSid, serviceSid: parsed.data.serviceSid, ...(parsed.data.authToken ? { authToken: parsed.data.authToken } : {}) });
      setTokenConfigured(true);
      setEnabled(false);
      setValues(current => ({ ...current, authToken: "" }));
      setDirty(false);
      toast({ title: "SMS settings saved", description: "Credentials saved securely. Phone sign-in remains inactive." });
    } catch (error) { setError(error instanceof Error ? error.message : "Unable to save SMS settings"); }
    finally { setSaving(false); }
  };

  return <Card>
    <CardHeader>
      <div className="flex flex-wrap items-center justify-between gap-3"><CardTitle className="flex items-center gap-2"><Phone className="h-5 w-5" />SMS Settings</CardTitle><Badge variant="secondary">Twilio · {tokenConfigured ? "Configured" : "Not configured"}</Badge></div>
      <CardDescription>Twilio Verify SMS settings for student and parent phone verification.</CardDescription>
    </CardHeader>
    <CardContent>
      <Alert className="mb-5"><AlertDescription>Twilio charges apply for SMS verification. Enable SMS Pumping Protection and restrict SMS Geo Permissions to India in Twilio before activation.</AlertDescription></Alert>
      <div className="flex items-center justify-between gap-4 mb-5"><Label htmlFor="sms-enabled">Phone OTP sign-in</Label><Switch id="sms-enabled" checked={enabled} disabled={!tokenConfigured || dirty || saving || testing} onCheckedChange={async value => {setSaving(true);setError('');try {await invoke({action:'activate',enabled:value});setEnabled(value);}catch(e){setError(e instanceof Error?e.message:'Unable to change activation');}finally{setSaving(false);}}} /></div>
      {error && <Alert variant="destructive" className="mb-4"><AlertDescription>{error}</AlertDescription></Alert>}
      {loading ? <Loader2 className="h-5 w-5 animate-spin" aria-label="Loading SMS settings" /> : !available ? <Button variant="outline" onClick={() => window.location.reload()}>Retry</Button> : <form onSubmit={save} className="space-y-4" autoComplete="off">
        <div className="space-y-2"><Label htmlFor="sms-account">Twilio Account SID</Label><Input id="sms-account" maxLength={34} value={values.accountSid} onChange={event => update("accountSid", event.target.value)} placeholder="AC…" required /></div>
        <div className="space-y-2"><Label htmlFor="sms-service">Verify Service SID</Label><Input id="sms-service" maxLength={34} value={values.serviceSid} onChange={event => update("serviceSid", event.target.value)} placeholder="VA…" required /></div>
        <div className="space-y-2"><Label htmlFor="sms-token">Authentication token</Label><Input id="sms-token" type="password" autoComplete="new-password" maxLength={200} value={values.authToken} onChange={event => update("authToken", event.target.value)} placeholder={tokenConfigured ? "Saved securely — leave blank to keep" : "Enter authentication token"} required={!tokenConfigured} /></div>
        <a className="inline-block text-sm text-primary underline underline-offset-4" href="https://console.twilio.com" target="_blank" rel="noopener noreferrer">Open Twilio</a>
        <div className="flex flex-wrap gap-3"><Button type="submit" disabled={saving || testing}>{saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}Save SMS Settings</Button><Button type="button" variant="outline" onClick={test} disabled={saving || testing || !tokenConfigured || dirty}>{testing ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />}Check Connection</Button></div>
        {dirty && <p className="text-xs text-muted-foreground">Save changes before checking the connection.</p>}
      </form>}
    </CardContent>
  </Card>;
}