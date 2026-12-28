import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { PublicHeader } from "@/components/PublicHeader";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { MIN_PASSWORD_LENGTH, PASSWORD_LENGTH_MESSAGE } from "@/lib/auth/passwordRules";
import { isRecoveryVisit } from "@/lib/auth/passwordRecovery";

const ResetPassword = () => {
  const navigate = useNavigate();
  const { toast } = useToast();
  // Without a recovery link this page only offers to send one, so an unattended
  // signed-in device can't be used here to change someone's password.
  const [canSetPassword, setCanSetPassword] = useState<boolean | null>(isRecoveryVisit() ? null : false);
  const [email, setEmail] = useState("");
  const [sentTo, setSentTo] = useState("");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!isRecoveryVisit()) return;
    // getSession waits for the client to finish reading the link in the address bar.
    supabase.auth.getSession().then(({ data: { session } }) => {
      setCanSetPassword(Boolean(session));
      if (!session) setError("This reset link has expired or was already used. Enter your email to get a new one.");
    });
  }, []);

  const sendLink = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    const address = email.trim();
    const { error: sendError } = await supabase.auth.resetPasswordForEmail(address, {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    setBusy(false);
    if (sendError) {
      setError(sendError.status === 429
        ? "Too many requests. Wait a few minutes, then try again."
        : "We couldn't send the link. Check your connection and try again.");
      return;
    }
    setSentTo(address);
  };

  const savePassword = async (event: React.FormEvent) => {
    event.preventDefault();
    if (password.length < MIN_PASSWORD_LENGTH) {
      setError(PASSWORD_LENGTH_MESSAGE);
      return;
    }
    if (password !== confirmation) {
      setError("The two passwords don't match.");
      return;
    }
    setBusy(true);
    setError("");
    const { error: updateError } = await supabase.auth.updateUser({ password });
    if (updateError) {
      setBusy(false);
      setError(updateError.message);
      return;
    }
    // Sign out so the next visit goes through the normal sign-in checks, such as approval.
    await supabase.auth.signOut();
    toast({ title: "Password changed", description: "Sign in with your new password." });
    navigate("/auth", { replace: true });
  };

  return (
    <div className="locus-brand brand-page">
      <PublicHeader />
    <main className="flex flex-1 items-center justify-center px-4 py-10">
      <Card className="w-full max-w-md rounded-2xl shadow-large">
        <CardHeader>
          <h1 className="text-2xl font-semibold tracking-tight">
            {canSetPassword ? "Choose a new password" : "Reset your password"}
          </h1>
          <CardDescription>
            {canSetPassword
              ? PASSWORD_LENGTH_MESSAGE
              : "Enter the email you sign in with and we'll send you a link."}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {error && <Alert variant="destructive" id="reset-error"><AlertDescription>{error}</AlertDescription></Alert>}

          {canSetPassword === null && <p role="status" className="text-sm text-muted-foreground">Checking your link…</p>}

          {canSetPassword === false && (sentTo ? (
            <div role="status" className="space-y-2 text-sm">
              <p>If an account uses <strong>{sentTo}</strong>, a reset link is on its way. Check your spam folder too.</p>
              <p className="text-muted-foreground">
                If the centre gave you a login ID ending in @locuslearningcentre.com, it can't receive email. Contact the centre to reset your password.
              </p>
            </div>
          ) : (
            <form onSubmit={sendLink} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="reset-email">Email</Label>
                <Input id="reset-email" type="email" autoComplete="username" value={email}
                  onChange={(e) => setEmail(e.target.value)} required />
              </div>
              <Button type="submit" className="w-full" disabled={busy}>{busy ? "Sending…" : "Send reset link"}</Button>
            </form>
          ))}

          {canSetPassword && (
            <form onSubmit={savePassword} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="new-password">New password</Label>
                <Input id="new-password" type="password" autoComplete="new-password" value={password}
                  aria-invalid={Boolean(error)} aria-describedby={error ? "reset-error" : undefined}
                  onChange={(e) => setPassword(e.target.value)} required />
              </div>
              <div className="space-y-2">
                <Label htmlFor="confirm-password">Repeat new password</Label>
                <Input id="confirm-password" type="password" autoComplete="new-password" value={confirmation}
                  aria-invalid={Boolean(error)} aria-describedby={error ? "reset-error" : undefined}
                  onChange={(e) => setConfirmation(e.target.value)} required />
              </div>
              <Button type="submit" className="w-full" disabled={busy}>{busy ? "Saving…" : "Save new password"}</Button>
            </form>
          )}

          <Button asChild variant="link" className="px-0"><Link to="/auth">Back to sign in</Link></Button>
        </CardContent>
      </Card>
    </main>
    </div>
  );
};

export default ResetPassword;
