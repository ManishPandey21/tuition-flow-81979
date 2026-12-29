import { BookOpen, CalendarDays, Clock, CalendarX, GraduationCap, IndianRupee, Library, Megaphone, MessageCircleQuestion, MessageSquare, type LucideIcon, Bell } from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import { Link } from "react-router-dom";
import type { Alert } from "@/hooks/useAlerts";

const ICONS: Record<string, LucideIcon> = { absence: CalendarX, fee: IndianRupee, result: GraduationCap, homework: BookOpen, timetable: Clock, event: CalendarDays, announcement: Megaphone, message: MessageSquare, library: Library, doubt: MessageCircleQuestion };

export const AlertList = ({ alerts, onOpen }: { alerts: Alert[]; onOpen: (alert: Alert) => void }) => (
  <ul className="divide-y">
    {alerts.map((alert) => {
      const Icon = ICONS[alert.type] ?? Bell;
      const body = (
        <>
          <Icon aria-hidden className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
          <span className="min-w-0 flex-1">
            <span className={`block text-sm ${alert.is_read ? "" : "font-semibold"}`}>{!alert.is_read && <span className="sr-only">Unread: </span>}{alert.title}</span>
            <span className="block break-words text-sm text-muted-foreground">{alert.message}</span>
            <span className="block text-xs text-muted-foreground">{formatDistanceToNow(new Date(alert.created_at), { addSuffix: true })}</span>
          </span>
          {!alert.is_read && <span aria-hidden className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full bg-primary" />}
        </>
      );
      const style = "flex w-full items-start gap-3 px-4 py-3 text-left hover:bg-muted focus-visible:bg-muted";
      return (
        <li key={alert.id}>
          {alert.link ? <Link to={alert.link} className={style} onClick={() => onOpen(alert)}>{body}</Link>
            : <button type="button" className={style} onClick={() => onOpen(alert)}>{body}</button>}
        </li>
      );
    })}
  </ul>
);
