import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { loadAgenda } from "@/lib/agenda";
import { todayInIndia } from "@/lib/feeBalance";
import { AgendaList } from "./AgendaList";

/** Today's classes, tests, homework and events, on the dashboards. */
export const TodayCard = () => {
  const today = todayInIndia();
  const { data, isPending, isError } = useQuery({ queryKey: ["agenda", today, today], queryFn: () => loadAgenda(today, today) });
  const items = data?.get(today) ?? [];
  return (
    <Card className="shadow-soft">
      <CardHeader className="flex-row items-center justify-between space-y-0">
        <CardTitle>Today</CardTitle>
        <Button asChild variant="outline" size="sm"><Link to="/calendar">Open calendar</Link></Button>
      </CardHeader>
      <CardContent>
        {isError ? <p role="alert" className="text-sm text-destructive">Today's plan could not be loaded. Reload the page to try again.</p>
          : isPending ? <p className="text-sm text-muted-foreground">Loading…</p>
          : items.length === 0 ? <p className="text-sm text-muted-foreground">Nothing is planned for today.</p>
          : <AgendaList items={items} />}
      </CardContent>
    </Card>
  );
};
