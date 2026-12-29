import { addDays, format, isBefore, parseISO } from "date-fns";
import { supabase } from "@/integrations/supabase/client";
import { allRows } from "@/lib/allRows";

export const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
export const EVENT_TYPES: Record<string, string> = { holiday: "Holiday", exam: "Exam", ptm: "Parent meeting", meeting: "Meeting", sports: "Sports", cultural: "Cultural", other: "Other" };
export const eventTypeName = (type: string) => EVENT_TYPES[type.toLowerCase()] ?? type;

interface ClassTimes { id: string; name: string; weekdays: string[] | null; start_time: string | null; end_time: string | null }
export interface ClassChange { id: string; class_id: string; class_date: string; cancelled: boolean; new_date: string | null; new_start: string | null; new_end: string | null; note: string | null }
export interface SchoolEvent {
  id: string; title: string; description: string | null; event_date: string; event_type: string; audience: string | null; class_id: string | null; grade: string | null; created_by: string | null;
}

export interface AgendaItem {
  key: string;
  kind: "class" | "event" | "test" | "homework";
  /** Empty for something that lasts all day. */
  time: string;
  title: string;
  detail?: string;
  /** The class does not take place then. */
  off?: boolean;
  /** For a class: the day it belongs to in the weekly timetable, and its change if it has one. */
  session?: { classId: string; className: string; date: string; start: string; end: string; change?: ClassChange };
  event?: SchoolEvent;
}

/** "16:30:00" as "4:30 pm". */
export const clockText = (time: string) => {
  const [hours, minutes] = time.split(":");
  return `${Number(hours) % 12 || 12}:${minutes} ${Number(hours) >= 12 ? "pm" : "am"}`;
};
export const dayKey = (date: Date) => format(date, "yyyy-MM-dd");
const dayText = (day: string) => format(parseISO(day), "EEE d MMM");
const indiaDay = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" });
const indiaTime = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit" });

/** Puts the weekly timetable, its one-off changes, events, tests and homework on their days. */
export const buildAgenda = (from: string, to: string, { classes, changes, events, tests, homework }: {
  classes: ClassTimes[]; changes: ClassChange[]; events: SchoolEvent[];
  tests: { id: string; title: string; subject: string; starts_at: string }[]; homework: { id: string; title: string; subject: string; due_date: string }[];
}) => {
  const days = new Map<string, AgendaItem[]>();
  for (let day = parseISO(from); !isBefore(parseISO(to), day); day = addDays(day, 1)) days.set(dayKey(day), []);
  const add = (day: string, item: AgendaItem) => days.get(day)?.push(item);
  // A holiday for the whole centre has no classes.
  const holidays = new Set(events.filter((event) => event.event_type.toLowerCase() === "holiday" && (event.audience ?? "all") === "all" && !event.class_id && !event.grade).map((event) => event.event_date));

  for (const event of events) add(event.event_date, { key: `event-${event.id}`, kind: "event", time: "", title: event.title, detail: [eventTypeName(event.event_type), event.description].filter(Boolean).join(". "), event });

  for (const { id, name, weekdays, start_time: start, end_time: end } of classes) {
    if (!start || !end) continue;
    for (const day of days.keys()) {
      if (!weekdays?.includes(WEEKDAYS[(parseISO(day).getDay() + 6) % 7]) || holidays.has(day)) continue;
      const change = changes.find((item) => item.class_id === id && item.class_date === day);
      const session = { classId: id, className: name, date: day, start, end, change };
      const usual = `${clockText(start)} to ${clockText(end)}`;
      if (!change) add(day, { key: `class-${id}-${day}`, kind: "class", time: start, title: name, detail: usual, session });
      else if (change.cancelled) add(day, { key: `class-${id}-${day}`, kind: "class", time: start, title: name, detail: ["Cancelled", change.note].filter(Boolean).join(". "), off: true, session });
      else if (change.new_date !== day) add(day, { key: `class-${id}-${day}`, kind: "class", time: start, title: name, detail: `Moved to ${dayText(change.new_date!)}, ${clockText(change.new_start!)}`, off: true, session });
    }
    for (const change of changes) {
      if (change.class_id !== id || change.cancelled) continue;
      const moved = change.new_date === change.class_date ? `usually ${clockText(start)}` : `moved from ${dayText(change.class_date)}`;
      add(change.new_date!, {
        key: `moved-${change.id}`, kind: "class", time: change.new_start!, title: name,
        detail: [`${clockText(change.new_start!)} to ${clockText(change.new_end!)}, ${moved}`, change.note].filter(Boolean).join(". "),
        session: { classId: id, className: name, date: change.class_date, start, end, change },
      });
    }
  }
  for (const test of tests) add(indiaDay.format(new Date(test.starts_at)), { key: `test-${test.id}`, kind: "test", time: indiaTime.format(new Date(test.starts_at)), title: test.title, detail: `${test.subject} test, opens at ${clockText(indiaTime.format(new Date(test.starts_at)))}` });
  for (const item of homework) add(indiaDay.format(new Date(item.due_date)), { key: `homework-${item.id}`, kind: "homework", time: "", title: item.title, detail: `${item.subject} homework due` });

  days.forEach((items) => items.sort((a, b) => a.time.localeCompare(b.time) || a.title.localeCompare(b.title)));
  return days;
};

/** Everything the signed-in person may see between two days. The row access rules choose the classes, events and work. */
export const loadAgenda = async (from: string, to: string) => {
  const start = `${from}T00:00:00+05:30`;
  const end = `${to}T23:59:59+05:30`;
  const [classes, changes, events, tests, homework] = await Promise.all([
    allRows((a, b) => supabase.from("classes").select("id, name, weekdays, start_time, end_time").order("name").order("id").range(a, b)),
    allRows((a, b) => supabase.from("class_changes").select("id, class_id, class_date, cancelled, new_date, new_start, new_end, note")
      .or(`and(class_date.gte.${from},class_date.lte.${to}),and(new_date.gte.${from},new_date.lte.${to})`).order("id").range(a, b)),
    allRows((a, b) => supabase.from("school_events").select("id, title, description, event_date, event_type, audience, class_id, grade, created_by")
      .gte("event_date", from).lte("event_date", to).order("event_date").order("id").range(a, b)),
    allRows((a, b) => supabase.from("tests").select("id, title, subject, starts_at").in("status", ["scheduled", "active"]).gte("starts_at", start).lte("starts_at", end).order("id").range(a, b)),
    allRows((a, b) => supabase.from("assignments").select("id, title, subject, due_date").eq("status", "published").gte("due_date", start).lte("due_date", end).order("id").range(a, b)),
  ]);
  return buildAgenda(from, to, { classes, changes, events, tests: tests as { id: string; title: string; subject: string; starts_at: string }[], homework });
};
