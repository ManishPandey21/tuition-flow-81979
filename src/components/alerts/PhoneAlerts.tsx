import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { CHOICES } from "@/components/alerts/AlertChoices";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { useToast } from "@/hooks/use-toast";

/** A parent agrees to WhatsApp alerts here. Shown only once the centre has switched them on. */
export const PhoneAlerts = () => {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { data, isError } = useQuery({
    queryKey: ["phone-alerts"],
    queryFn: async () => {
      const [mine, choices] = await Promise.all([supabase.rpc("my_phone_alerts").single(), supabase.rpc("my_alert_choices")]);
      if (mine.error) throw mine.error;
      if (choices.error) throw choices.error;
      return { ...mine.data, chosen: new Map(choices.data.filter(({ phone }) => phone !== null).map(({ type, phone }) => [type, phone === true])) };
    },
  });
  const onError = (error: Error) => toast({ title: "Could not save your choice", description: error.message, variant: "destructive" });
  const onSettled = () => queryClient.invalidateQueries({ queryKey: ["phone-alerts"] });
  const agree = useMutation({
    mutationFn: async (on: boolean) => {
      const { error } = await supabase.rpc("set_phone_alerts", { p_on: on, p_number: data?.number ?? undefined });
      if (error) throw error;
    },
    onSuccess: (_, on) => toast({ title: on ? "WhatsApp alerts are on" : "WhatsApp alerts are off" }),
    onError, onSettled,
  });
  const choose = useMutation({
    mutationFn: async (choice: { type: string; phone: boolean }) => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error("Sign in again to change this.");
      const { error } = await supabase.from("alert_choices").upsert({ ...choice, user_id: user.id });
      if (error) throw error;
    },
    onError, onSettled,
  });

  if (isError) return <Card><CardContent className="pt-6"><p role="alert" className="text-sm text-destructive">WhatsApp alerts could not be loaded. Reload the page to try again.</p></CardContent></Card>;
  if (!data?.available) return null;
  const on = agree.isPending ? agree.variables : data.agreed;

  return (
    <Card>
      <CardHeader>
        <CardTitle>WhatsApp alerts</CardTitle>
        <CardDescription>
          {data.number ? <>Sent to {data.number}, the number on <Link to="/profile/parent" className="underline underline-offset-4">your profile</Link>. If you change it, switch this on again.</>
            : <>Add your WhatsApp number to <Link to="/profile/parent" className="underline underline-offset-4">your profile</Link> first.</>}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className="flex items-center justify-between gap-4">
          <label htmlFor="phone-alerts" className="text-sm font-medium">Send me WhatsApp alerts</label>
          <Switch id="phone-alerts" aria-describedby="phone-alerts-about" checked={on} disabled={!data.number || agree.isPending} onCheckedChange={(value) => agree.mutate(value)} />
        </div>
        <p id="phone-alerts-about" className="mt-2 text-sm text-muted-foreground">
          By switching this on you agree that Locus Learning Centre may send messages about your child to this number through WhatsApp, which belongs to Meta. They can include your child's name, attendance, fees, class times and marks. Switch it off here or reply STOP at any time.
        </p>
        {on && (
          <ul className="mt-4 divide-y border-t">
            {CHOICES.filter(({ type }) => data.chosen.has(type)).map(({ type, label, about }) => (
              <li key={type} className="flex items-center justify-between gap-4 py-3">
                <div>
                  <label htmlFor={`phone-${type}`} className="text-sm font-medium">{label}</label>
                  <p id={`phone-${type}-about`} className="text-sm text-muted-foreground">{about}</p>
                </div>
                <Switch id={`phone-${type}`} aria-describedby={`phone-${type}-about`} disabled={choose.isPending} onCheckedChange={(phone) => choose.mutate({ type, phone })}
                  checked={choose.isPending && choose.variables.type === type ? choose.variables.phone : data.chosen.get(type) ?? false} />
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
};
