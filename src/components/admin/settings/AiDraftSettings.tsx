import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { useToast } from "@/hooks/use-toast";

/** The centre-wide switch for AI drafts, with what is sent and how much is used. */
const AiDraftSettings = () => {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { data: on, isError } = useQuery({
    queryKey: ["ai-settings"],
    queryFn: async () => {
      const { data, error } = await supabase.from("ai_settings").select("drafts_on").single();
      if (error) throw error;
      return data.drafts_on;
    },
  });
  const { data: used } = useQuery({
    queryKey: ["ai-draft-uses"],
    queryFn: async () => {
      const { count, error } = await supabase.from("ai_draft_uses").select("id", { count: "exact", head: true }).gte("created_at", new Date(Date.now() - 30 * 86_400_000).toISOString());
      if (error) throw error;
      return count ?? 0;
    },
  });
  const save = useMutation({
    mutationFn: async (drafts_on: boolean) => {
      const { error } = await supabase.from("ai_settings").update({ drafts_on }).not("id", "is", null).select().single();
      if (error) throw error;
    },
    onSuccess: (_, value) => toast({ title: value ? "AI drafts are on" : "AI drafts are off" }),
    onError: () => toast({ title: "Could not change AI drafts", variant: "destructive" }),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["ai-settings"] }),
  });

  return (
    <Card className="mb-6">
      <CardHeader>
        <CardTitle>AI drafts for staff</CardTitle>
        <CardDescription>Suggested marks, report card remarks and parent summaries. A teacher or administrator checks every draft before it is saved or sent.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        {isError ? <p role="alert" className="text-sm text-destructive">This setting could not be loaded. Reload the page to try again.</p> : (
          <div className="flex items-center gap-3">
            <Switch id="ai-drafts" checked={save.isPending ? save.variables : on ?? false} disabled={on === undefined || save.isPending} onCheckedChange={(value) => save.mutate(value)} />
            <Label htmlFor="ai-drafts">Allow AI drafts</Label>
          </div>
        )}
        <div className="max-w-prose space-y-2 text-sm">
          <h3 className="font-semibold">What is sent to the AI service</h3>
          <ul className="list-disc space-y-1 pl-5">
            <li>Typed test answers and typed homework, with the question and the grade.</li>
            <li>Average marks, attendance and homework counts, and any points the teacher types.</li>
          </ul>
          <p>Before sending, the site takes out the student's own name, email addresses and mobile numbers. Photos, attached files, medical notes and fees are never sent. Other personal details that a student types into an answer are sent with it.</p>
          <p>Drafts use Google's Gemini through Lovable and your Lovable AI credits. Depending on your Lovable plan and settings, Lovable may keep each request for up to 90 days. Each person can ask for 100 drafts a day, and the whole centre for 500.</p>
        </div>
        {used !== undefined && <p className="text-sm text-muted-foreground">Drafts in the last 30 days: {used}</p>}
      </CardContent>
    </Card>
  );
};

export default AiDraftSettings;
