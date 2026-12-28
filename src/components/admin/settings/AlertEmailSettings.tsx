import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { useToast } from "@/hooks/use-toast";

/** The centre-wide switch for automatic alert emails. The bell works either way. */
const AlertEmailSettings = () => {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { data: emailsOn, isError } = useQuery({
    queryKey: ["alert-settings"],
    queryFn: async () => {
      const { data, error } = await supabase.from("alert_settings").select("emails_on").single();
      if (error) throw error;
      return data.emails_on;
    },
  });
  const save = useMutation({
    mutationFn: async (emails_on: boolean) => {
      const { error } = await supabase.from("alert_settings").update({ emails_on }).eq("id", true).select().single();
      if (error) throw error;
    },
    onSuccess: (_, on) => toast({ title: on ? "Alert emails are on" : "Alert emails are off" }),
    onError: () => toast({ title: "Could not change alert emails", variant: "destructive" }),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["alert-settings"] }),
  });

  return (
    <Card className="mb-6">
      <CardHeader>
        <CardTitle>Automatic alert emails</CardTitle>
        <CardDescription>
          Parents are emailed about absences, results and fees that are due soon or late, between 7 am and 9 pm. Each person can choose their own emails
          under Alerts. Only things that happen after you switch this on are emailed.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {isError ? <p role="alert" className="text-sm text-destructive">This setting could not be loaded. Reload the page to try again.</p> : (
          <div className="flex items-center gap-3">
            <Switch id="alert-emails" checked={save.isPending ? save.variables : emailsOn ?? false} disabled={emailsOn === undefined || save.isPending} onCheckedChange={(on) => save.mutate(on)} />
            <Label htmlFor="alert-emails">Send alert emails</Label>
          </div>
        )}
      </CardContent>
    </Card>
  );
};

export default AlertEmailSettings;
