import type { ReactNode } from "react";
import { BookOpen, CalendarDays, Clock, GraduationCap } from "lucide-react";
import type { AgendaItem } from "@/lib/agenda";

const ICONS = { class: Clock, event: CalendarDays, test: GraduationCap, homework: BookOpen };
const NAMES = { class: "Class", event: "Event", test: "Test", homework: "Homework" };

export const AgendaList = ({ items, actions }: { items: AgendaItem[]; actions?: (item: AgendaItem) => ReactNode }) => (
  <ul className="divide-y">
    {items.map((item) => {
      const Icon = ICONS[item.kind];
      return (
        <li key={item.key} className="flex flex-wrap items-start gap-3 py-3">
          <Icon aria-hidden className={`mt-0.5 h-5 w-5 shrink-0 ${item.off ? "text-muted-foreground" : "text-primary"}`} />
          <div className="min-w-0 flex-1 basis-40">
            <p className={`text-sm font-medium ${item.off ? "text-muted-foreground line-through" : ""}`}><span className="sr-only">{NAMES[item.kind]}: </span>{item.title}</p>
            {item.detail && <p className="break-words text-sm text-muted-foreground">{item.detail}</p>}
          </div>
          {actions?.(item)}
        </li>
      );
    })}
  </ul>
);
