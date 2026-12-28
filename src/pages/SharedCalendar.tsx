import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { addDays, endOfMonth, format, parseISO, startOfMonth } from "date-fns";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import DashboardLayout from "@/components/dashboard/DashboardLayout";
import { AgendaList } from "@/components/calendar/AgendaList";
import { ClassChangeDialog } from "@/components/calendar/ClassChangeDialog";
import { EventDialog } from "@/components/calendar/EventDialog";
import { usePortalRole } from "@/components/RequireRole";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import { useToast } from "@/hooks/use-toast";
import { dayKey, loadAgenda, type AgendaItem, type SchoolEvent } from "@/lib/agenda";
import { todayInIndia } from "@/lib/feeBalance";

const DAYS_SHOWN = 7;

/** One calendar for every role: the weekly timetable with its changes, events, tests and homework. */
const SharedCalendar = () => {
  const user = useCurrentUser();
  const role = usePortalRole();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const today = todayInIndia();
  const [day, setDay] = useState(today);
  const [month, setMonth] = useState(parseISO(today));
  const [editing, setEditing] = useState<SchoolEvent | "new">();
  const [removing, setRemoving] = useState<SchoolEvent>();
  const [moving, setMoving] = useState<AgendaItem["session"]>();
  const isStaff = role === "admin" || role === "teacher";

  const monthRange = [dayKey(startOfMonth(month)), dayKey(endOfMonth(month))] as const;
  const { data: marked } = useQuery({ queryKey: ["agenda", ...monthRange], queryFn: () => loadAgenda(...monthRange) });
  const listRange = [day, dayKey(addDays(parseISO(day), DAYS_SHOWN - 1))] as const;
  const { data: agenda, isPending, isError, refetch } = useQuery({ queryKey: ["agenda", ...listRange], queryFn: () => loadAgenda(...listRange) });

  const daysWith = (kinds: AgendaItem["kind"][]) => [...(marked ?? [])].filter(([, items]) => items.some((item) => kinds.includes(item.kind) && !item.off)).map(([date]) => parseISO(date));

  const removeEvent = async (event: SchoolEvent) => {
    const { error } = await supabase.from("school_events").delete().eq("id", event.id);
    toast(error ? { title: "Could not delete the event", description: error.message, variant: "destructive" } : { title: "Event deleted" });
    await queryClient.invalidateQueries({ queryKey: ["agenda"] });
  };

  const actions = ({ event, session }: AgendaItem) => {
    if (event && isStaff && (role === "admin" || event.created_by === user?.id)) {
      return (
        <div className="flex gap-1">
          <Button size="sm" variant="ghost" aria-label={`Change ${event.title}`} onClick={() => setEditing(event)}><Pencil className="h-4 w-4" /></Button>
          <Button size="sm" variant="ghost" aria-label={`Delete ${event.title}`} onClick={() => setRemoving(event)}><Trash2 className="h-4 w-4" /></Button>
        </div>
      );
    }
    if (session && role === "admin" && (session.date >= today || (session.change?.new_date ?? "") >= today)) {
      return <Button size="sm" variant="outline" aria-label={`Move or cancel ${session.className}`} onClick={() => setMoving(session)}>Move or cancel</Button>;
    }
    return null;
  };

  return (
    <DashboardLayout role={role} user={user}>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold">Calendar</h1>
            <p className="mt-2 text-muted-foreground">Classes, tests, homework and events</p>
          </div>
          {isStaff && <Button onClick={() => setEditing("new")}><Plus className="mr-2 h-4 w-4" />Add event</Button>}
        </div>
        <div className="grid items-start gap-6 lg:grid-cols-[auto_1fr]">
          <Card>
            <CardContent className="flex flex-col items-center p-4">
              <Calendar mode="single" weekStartsOn={1} selected={parseISO(day)} month={month} onMonthChange={setMonth} onSelect={(date) => { if (date) { setDay(dayKey(date)); setMonth(date); } }}
                modifiers={{ busy: daysWith(["class", "test", "homework"]), event: daysWith(["event"]) }}
                modifiersClassNames={{ busy: "underline decoration-2 underline-offset-4", event: "font-bold ring-2 ring-inset ring-primary" }} />
              <p className="mt-2 text-xs text-muted-foreground">Underlined days have classes or work. Ringed days have an event.</p>
              <Button variant="outline" size="sm" className="mt-3" onClick={() => { setDay(today); setMonth(parseISO(today)); }}>Today</Button>
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle>{day === today ? "The next 7 days" : `7 days from ${format(parseISO(day), "d MMMM yyyy")}`}</CardTitle></CardHeader>
            <CardContent className="space-y-6">
              {isError ? (
                <div role="alert">
                  <p className="mb-3 text-sm text-destructive">The calendar could not be loaded.</p>
                  <Button variant="outline" size="sm" onClick={() => refetch()}>Try again</Button>
                </div>
              )
                : isPending ? <p className="text-sm text-muted-foreground">Loading…</p>
                : [...agenda].filter(([date, items]) => items.length > 0 || date === day).map(([date, items]) => (
                  <section key={date} aria-labelledby={`day-${date}`}>
                    <h3 id={`day-${date}`} className="border-b pb-2 text-base font-semibold">{date === today ? "Today, " : ""}{format(parseISO(date), "EEEE d MMMM")}</h3>
                    {items.length ? <AgendaList items={items} actions={actions} /> : <p className="py-3 text-sm text-muted-foreground">Nothing is planned.</p>}
                  </section>
                ))}
            </CardContent>
          </Card>
        </div>
      </div>
      {editing && <EventDialog event={editing === "new" ? undefined : editing} date={day} onClose={() => setEditing(undefined)} />}
      {moving && <ClassChangeDialog session={moving} onClose={() => setMoving(undefined)} />}
      <AlertDialog open={Boolean(removing)} onOpenChange={(open) => { if (!open) setRemoving(undefined); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this event?</AlertDialogTitle>
            <AlertDialogDescription>“{removing?.title}” will disappear from everyone's calendar.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => { if (removing) void removeEvent(removing); }}>Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </DashboardLayout>
  );
};

export default SharedCalendar;
