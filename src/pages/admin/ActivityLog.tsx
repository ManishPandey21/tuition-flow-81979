import { useDeferredValue, useState } from "react";
import { keepPreviousData, useInfiniteQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import DashboardLayout from "@/components/dashboard/DashboardLayout";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import { ACTIVITY_GROUPS, activityDetails, activitySubject, activityTitle, recordsInGroup, type Activity } from "@/lib/activityLog";

const PAGE = 50;
const time = new Intl.DateTimeFormat("en-IN", { timeStyle: "short", timeZone: "Asia/Kolkata" });
const day = new Intl.DateTimeFormat("en-IN", { dateStyle: "full", timeZone: "Asia/Kolkata" });
const NO_FILTERS = { group: "all", action: "all", person: "", subject: "", from: "", to: "" };

const byDay = (entries: Activity[]) => {
  const days = new Map<string, Activity[]>();
  for (const entry of entries) {
    const key = day.format(new Date(entry.created_at!));
    days.set(key, [...(days.get(key) ?? []), entry]);
  }
  return [...days];
};

// Commas, brackets and wildcards have a meaning in the search syntax.
const contains = (text: string) => `%${text.trim().replace(/[%_\\]/g, "\\$&")}%`;

/** Who changed what, newest first. The database writes every entry and nobody can edit one. */
const ActivityLog = () => {
  const user = useCurrentUser();
  const [filters, setFilters] = useState(NO_FILTERS);
  const applied = useDeferredValue(filters);
  const set = (change: Partial<typeof NO_FILTERS>) => setFilters((current) => ({ ...current, ...change }));

  const { data, isPending, isError, refetch, fetchNextPage, hasNextPage, isFetchingNextPage } = useInfiniteQuery({
    queryKey: ["activity-log", applied],
    initialPageParam: 0,
    queryFn: async ({ pageParam }) => {
      let query = supabase.from("audit_logs").select("*").order("created_at", { ascending: false }).order("id").range(pageParam, pageParam + PAGE - 1);
      if (applied.group !== "all") query = query.in("entity_type", recordsInGroup(applied.group));
      if (applied.action !== "all") query = query.eq("action", applied.action);
      if (applied.person.trim()) query = query.ilike("actor_name", contains(applied.person));
      if (applied.subject.trim()) query = query.ilike("subject", contains(applied.subject));
      if (applied.from) query = query.gte("created_at", `${applied.from}T00:00:00+05:30`);
      if (applied.to) query = query.lte("created_at", `${applied.to}T23:59:59.999+05:30`);
      const { data, error } = await query;
      if (error) throw error;
      return data;
    },
    getNextPageParam: (last, pages) => (last.length < PAGE ? undefined : pages.length * PAGE),
    placeholderData: keepPreviousData,
  });
  const entries = data?.pages.flat() ?? [];
  const filtered = JSON.stringify(filters) !== JSON.stringify(NO_FILTERS);

  return (
    <DashboardLayout role="admin" user={user}>
      <div className="space-y-6">
        <div>
          <h1 className="text-3xl font-bold text-foreground">Activity Log</h1>
          <p className="mt-1 text-muted-foreground">Who changed what, and when. Entries cannot be edited or deleted.</p>
        </div>
        <Card>
          <CardContent className="grid gap-4 pt-6 sm:grid-cols-2 lg:grid-cols-3">
            <div className="space-y-2"><Label htmlFor="log-person">Done by</Label><Input id="log-person" placeholder="Any person" value={filters.person} onChange={(e) => set({ person: e.target.value })} /></div>
            <div className="space-y-2"><Label htmlFor="log-subject">About</Label><Input id="log-subject" placeholder="Student, class or plan name" value={filters.subject} onChange={(e) => set({ subject: e.target.value })} /></div>
            <div className="space-y-2">
              <Label htmlFor="log-group">Area</Label>
              <Select value={filters.group} onValueChange={(group) => set({ group })}>
                <SelectTrigger id="log-group"><SelectValue /></SelectTrigger>
                <SelectContent><SelectItem value="all">All areas</SelectItem>{ACTIVITY_GROUPS.map((group) => <SelectItem key={group} value={group}>{group}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="log-action">Action</Label>
              <Select value={filters.action} onValueChange={(action) => set({ action })}>
                <SelectTrigger id="log-action"><SelectValue /></SelectTrigger>
                <SelectContent><SelectItem value="all">Everything</SelectItem><SelectItem value="added">Added</SelectItem><SelectItem value="changed">Changed</SelectItem><SelectItem value="removed">Deleted</SelectItem></SelectContent>
              </Select>
            </div>
            <div className="space-y-2"><Label htmlFor="log-from">From</Label><Input id="log-from" type="date" value={filters.from} onChange={(e) => set({ from: e.target.value })} /></div>
            <div className="space-y-2"><Label htmlFor="log-to">To</Label><Input id="log-to" type="date" value={filters.to} onChange={(e) => set({ to: e.target.value })} /></div>
            {filtered && <div><Button variant="outline" size="sm" onClick={() => setFilters(NO_FILTERS)}>Clear filters</Button></div>}
          </CardContent>
        </Card>
        <Card>
          <CardContent className="space-y-8 pt-6">
            {isError ? <div role="alert" className="space-y-3 text-sm"><p className="text-destructive">The log could not be loaded.</p><Button variant="outline" size="sm" onClick={() => refetch()}>Try again</Button></div>
              : isPending ? <p className="text-sm text-muted-foreground">Loading…</p>
              : entries.length === 0 ? <p className="text-sm text-muted-foreground">{filtered ? "Nothing matches these filters." : "Nothing has been logged yet. New changes will show here."}</p>
              : byDay(entries).map(([date, items]) => (
                <section key={date}>
                  <h2 className="border-b pb-2 text-base font-semibold">{date}</h2>
                  <ul className="divide-y">{items.map((entry) => <Entry key={entry.id} entry={entry} />)}</ul>
                </section>
              ))}
            {hasNextPage && <Button variant="outline" disabled={isFetchingNextPage} onClick={() => fetchNextPage()}>{isFetchingNextPage ? "Loading…" : "Show older entries"}</Button>}
          </CardContent>
        </Card>
      </div>
    </DashboardLayout>
  );
};

const Entry = ({ entry }: { entry: Activity }) => {
  const details = activityDetails(entry);
  const about = activitySubject(entry);
  return (
    <li className="grid gap-x-6 gap-y-1 py-4 sm:grid-cols-[5.5rem_1fr]">
      <time dateTime={entry.created_at ?? undefined} className="text-sm tabular-nums text-muted-foreground">{time.format(new Date(entry.created_at!))}</time>
      <div className="min-w-0 space-y-1">
        <p className="font-medium">{activityTitle(entry)}{about && <span className="font-normal">: {about}</span>}</p>
        <p className="text-sm text-muted-foreground">{entry.actor_name ? `${entry.actor_name}${entry.actor_role ? `, ${entry.actor_role}` : ""}` : "Automatic"}</p>
        {entry.details && <p className="break-words text-sm">{entry.details}</p>}
        {details.length > 0 && (
          <details className="text-sm" open={entry.action === "changed" && details.length <= 3}>
            <summary className="cursor-pointer text-primary underline-offset-4 hover:underline">Details</summary>
            <dl className="mt-2 grid gap-x-4 gap-y-1 sm:grid-cols-[max-content_1fr]">
              {details.map(({ label, text }) => <div key={label} className="contents"><dt className="text-muted-foreground">{label}</dt><dd className="min-w-0 break-words">{text}</dd></div>)}
            </dl>
          </details>
        )}
      </div>
    </li>
  );
};

export default ActivityLog;
