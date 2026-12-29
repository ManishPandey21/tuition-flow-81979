import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { usePortalRole } from "@/components/RequireRole";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { useToast } from "@/hooks/use-toast";

const FAMILY = ["parent", "student"];
export const CHOICES: { type: string; label: string; about: string; roles: string[] }[] = [
  { type: "absence", label: "Absence", about: "When your child is marked absent, about half an hour later", roles: ["parent"] },
  { type: "fee", label: "Fees", about: "Once before a fee is due, and once if it is late", roles: ["parent"] },
  { type: "result", label: "Results", about: "When a test has been marked or a report card is ready", roles: FAMILY },
  { type: "timetable", label: "Class changes", about: "When a class is moved, cancelled or gets new times", roles: [...FAMILY, "teacher"] },
  { type: "homework", label: "Homework", about: "New homework, and homework that has been marked", roles: FAMILY },
  { type: "library", label: "Study library", about: "New notes, files and links for you", roles: ["student"] },
  { type: "doubt", label: "Doubts", about: "A question in a class you teach, or a reply to one you asked", roles: ["student", "teacher"] },
  { type: "event", label: "Events", about: "The day before something on the calendar", roles: [...FAMILY, "teacher"] },
  { type: "announcement", label: "Announcements", about: "New notices from the centre", roles: [...FAMILY, "teacher", "admin"] },
  { type: "message", label: "Messages", about: "When someone writes to you and you have not read it", roles: [...FAMILY, "teacher", "admin"] },
];

/** Which alerts also come by email. The bell always shows every alert. */
export const AlertChoices = () => {
  const role = usePortalRole();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { data, isPending, isError } = useQuery({
    queryKey: ["alert-choices"],
    queryFn: async () => {
      const [choices, settings] = await Promise.all([supabase.rpc("my_alert_choices"), supabase.from("alert_settings").select("emails_on").single()]);
      if (choices.error) throw choices.error;
      if (settings.error) throw settings.error;
      return { emailsOn: settings.data.emails_on, chosen: new Map(choices.data.map(({ type, email }) => [type, email])) };
    },
  });
  const save = useMutation({
    mutationFn: async (choice: { type: string; email: boolean }) => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error("Sign in again to change this.");
      const { error } = await supabase.from("alert_choices").upsert({ ...choice, user_id: user.id });
      if (error) throw error;
    },
    onError: (error) => toast({ title: "Could not save your choice", description: error.message, variant: "destructive" }),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["alert-choices"] }),
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle>Email choices</CardTitle>
        <CardDescription>Every alert shows here. Choose which ones should also come by email.</CardDescription>
      </CardHeader>
      <CardContent>
        {isError ? <p role="alert" className="text-sm text-destructive">Your choices could not be loaded. Reload the page to try again.</p>
          : isPending ? <p className="text-sm text-muted-foreground">Loading…</p>
          : (
            <>
              {!data.emailsOn && <p className="mb-4 rounded-md bg-muted p-3 text-sm">The centre has not switched on alert emails yet. Your choices are saved for when it does.</p>}
              <ul className="divide-y">
                {CHOICES.filter(({ roles }) => roles.includes(role)).map(({ type, label, about }) => {
                  const checked = save.isPending && save.variables.type === type ? save.variables.email : data.chosen.get(type) ?? false;
                  return (
                    <li key={type} className="flex items-center justify-between gap-4 py-3">
                      <div>
                        <label htmlFor={`alert-${type}`} className="text-sm font-medium">{label}</label>
                        <p id={`alert-${type}-about`} className="text-sm text-muted-foreground">{about}</p>
                      </div>
                      <Switch id={`alert-${type}`} aria-describedby={`alert-${type}-about`} checked={checked} disabled={save.isPending} onCheckedChange={(email) => save.mutate({ type, email })} />
                    </li>
                  );
                })}
              </ul>
            </>
          )}
      </CardContent>
    </Card>
  );
};
