import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Loader2, Mail, Save, Send } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { z } from "zod";

const schema = z.object({ senderEmail: z.string().trim().email("Enter a valid sender email"), senderName: z.string().trim().min(1, "Enter a sender name").max(100).regex(/^[^<>\r\n]+$/, "Enter a valid sender name"), apiKey: z.string().trim().max(4096) });

export default function EmailDeliverySettings() {
  const { toast } = useToast();
  const [loading, setLoading] = useState(true);
  const [available, setAvailable] = useState(false);
  const [busy, setBusy] = useState<"save" | "test" | null>(null);
  const [configured, setConfigured] = useState(false);
  const [source, setSource] = useState("");
  const [error, setError] = useState("");
  const [recipient, setRecipient] = useState("");
  const [dirty, setDirty] = useState(false);
  const [values, setValues] = useState({ senderEmail: "", senderName: "", apiKey: "" });

  const load = async () => {
    setLoading(true);
    setError("");
    try {
      const { data, error } = await supabase.functions.invoke("email-delivery-settings", { body: { action: "read" } });
      if (error || data?.error) throw new Error("Unable to load email settings. Please retry.");
      setValues({ senderEmail: data.senderEmail, senderName: data.senderName, apiKey: "" });
      setRecipient(data.accountEmail || "");
      setConfigured(Boolean(data.keyConfigured));
      setSource(data.source);
      setAvailable(true);
      setDirty(false);
    } catch (error) { setError(error instanceof Error ? error.message : "Unable to load email settings"); }
    finally { setLoading(false); }
  };
  useEffect(() => { void load(); }, []);

  const request = async (body: Record<string, string>) => {
    const { data, error } = await supabase.functions.invoke("email-delivery-settings", { body });
    if (error) {
      const response = "context" in error ? error.context : undefined;
      if (response instanceof Response) {
        const result = await response.json().catch(() => null);
        throw new Error(result?.error || "Unable to complete the request");
      }
      throw new Error("Unable to complete the request");
    }
    if (data?.error) throw new Error(data.error);
  };
  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    const parsed = schema.safeParse(values);
    if (!parsed.success) { setError(parsed.error.issues[0]?.message || "Check your email settings"); return; }
    if (!configured && !parsed.data.apiKey) { setError("Enter your Maileroo API key"); return; }
    setBusy("save"); setError("");
    try {
      await request({ action: "save", senderEmail: parsed.data.senderEmail, senderName: parsed.data.senderName, ...(parsed.data.apiKey ? { apiKey: parsed.data.apiKey } : {}) });
      setConfigured(true);
      if (parsed.data.apiKey) setSource("admin");
      setValues({ senderEmail: parsed.data.senderEmail || "", senderName: parsed.data.senderName || "", apiKey: "" });
      setDirty(false);
      toast({ title: "Email settings saved" });
    } catch (error) { setError(error instanceof Error ? error.message : "Unable to save email settings"); }
    finally { setBusy(null); }
  };
  const test = async (event: React.FormEvent) => {
    event.preventDefault();
    const parsed = z.string().trim().email().safeParse(recipient);
    if (!parsed.success) { setError("Enter a valid test recipient email"); return; }
    setBusy("test"); setError("");
    try {
      await request({ action: "test", recipient: parsed.data });
      toast({ title: "Test email accepted", description: "Check the recipient inbox and spam folder." });
    } catch (error) { setError(error instanceof Error ? error.message : "Unable to send test email"); }
    finally { setBusy(null); }
  };
  const update = (key: keyof typeof values, value: string) => { setValues(current => ({ ...current, [key]: value })); setDirty(true); };

  return <Card>
    <CardHeader><div className="flex flex-wrap items-center justify-between gap-3"><CardTitle className="flex items-center gap-2"><Mail className="h-5 w-5" />Email Settings</CardTitle><Badge variant="secondary">Maileroo · {configured ? "Configured" : "Not configured"}</Badge></div></CardHeader>
    <CardContent className="space-y-5">
      {error && <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>}
      {loading ? <Loader2 className="h-5 w-5 animate-spin" aria-label="Loading email settings" /> : !available ? <Button variant="outline" onClick={() => void load()}>Retry</Button> : <>
        <form onSubmit={save} className="space-y-4" autoComplete="off">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2"><Label htmlFor="email-sender-name">Sender name</Label><Input id="email-sender-name" maxLength={100} value={values.senderName} onChange={e => update("senderName", e.target.value)} required /></div>
            <div className="space-y-2"><Label htmlFor="email-sender-address">Verified sender email</Label><Input id="email-sender-address" type="email" maxLength={254} value={values.senderEmail} onChange={e => update("senderEmail", e.target.value)} required /></div>
          </div>
          <div className="space-y-2"><Label htmlFor="email-api-key">Maileroo API key</Label><Input id="email-api-key" type="password" autoComplete="new-password" maxLength={4096} value={values.apiKey} onChange={e => update("apiKey", e.target.value)} placeholder={configured ? "Configured — leave blank to keep" : "Enter your Maileroo API key"} required={!configured} /><p className="text-xs text-muted-foreground">{source === "existing" ? "Existing email credentials remain in use until you replace them." : "Saved API keys are encrypted and never displayed."}</p></div>
          <a className="inline-block text-sm text-primary underline underline-offset-4" href="https://app.maileroo.com" target="_blank" rel="noopener noreferrer">Open Maileroo</a>
          <div><Button type="submit" disabled={busy !== null}>{busy === "save" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}Save Email Settings</Button></div>
        </form>
        <form onSubmit={test} className="space-y-3 border-t pt-5">
          <div className="space-y-2"><Label htmlFor="email-test-recipient">Test recipient email</Label><p className="text-xs text-muted-foreground">Test emails go to your signed-in account email.</p><Input id="email-test-recipient" type="email" maxLength={254} value={recipient} readOnly required /></div>
          <Button type="submit" variant="outline" disabled={busy !== null || !configured || dirty}>{busy === "test" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}Send Test Email</Button>
          {dirty && <p className="text-xs text-muted-foreground">Save changes before sending a test.</p>}
          <p className="text-xs text-muted-foreground">Applies to portal emails, not account sign-in or password-reset email settings.</p>
        </form>
      </>}
    </CardContent>
  </Card>;
}