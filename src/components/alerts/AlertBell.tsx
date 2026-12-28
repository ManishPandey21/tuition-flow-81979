import { useEffect, useState } from "react";
import { Bell } from "lucide-react";
import { Link, useLocation } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useAlerts } from "@/hooks/useAlerts";
import { AlertList } from "./AlertList";

/** The bell in the portal menu: unread alerts at a glance. Opening the page an alert leads to also marks it as read. */
export const AlertBell = () => {
  const { alerts, unread, isPending, isError, markRead } = useAlerts();
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const seenHere = alerts.some((alert) => !alert.is_read && alert.link === pathname);

  useEffect(() => {
    if (seenHere) markRead({ link: pathname });
  }, [seenHere, pathname, markRead]);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" aria-label={unread ? `Alerts, ${unread} unread` : "Alerts"}
          className="relative shrink-0 text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground">
          <Bell className="h-5 w-5" />
          {unread > 0 && (
            <span aria-hidden className="absolute right-0 top-0 flex h-5 min-w-5 items-center justify-center rounded-full bg-destructive px-1 text-xs font-semibold text-destructive-foreground">
              {unread > 99 ? "99+" : unread}
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" collisionPadding={8} className="w-[min(24rem,calc(100vw-2rem))] p-0">
        <div className="flex items-center justify-between border-b px-4 py-2">
          <h2 className="text-base font-semibold">Alerts</h2>
          <Button variant="ghost" size="sm" disabled={!unread} onClick={() => markRead({})}>Mark all as read</Button>
        </div>
        <div className="max-h-96 overflow-y-auto">
          {isError ? <p role="alert" className="p-4 text-sm text-destructive">Your alerts could not be loaded.</p>
            : isPending ? <p className="p-4 text-sm text-muted-foreground">Loading…</p>
            : alerts.length === 0 ? <p className="p-4 text-sm text-muted-foreground">Nothing yet. New alerts will show here.</p>
            : <AlertList alerts={alerts.slice(0, 8)} onOpen={(alert) => { setOpen(false); if (!alert.is_read) markRead({ ids: [alert.id] }); }} />}
        </div>
        <div className="border-t p-2">
          <Button asChild variant="ghost" size="sm" className="w-full"><Link to="/notifications" onClick={() => setOpen(false)}>See all alerts and email choices</Link></Button>
        </div>
      </PopoverContent>
    </Popover>
  );
};
