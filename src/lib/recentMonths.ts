import { format, startOfMonth, subMonths } from "date-fns";

/** The latest calendar months in order, oldest first, with each month's rows. Months without rows are kept. */
export const recentMonths = <T>(rows: T[], dateOf: (row: T) => string, count = 6) =>
  Array.from({ length: count }, (_, index) => {
    const start = subMonths(startOfMonth(new Date()), count - 1 - index);
    const key = format(start, "yyyy-MM");
    return { month: format(start, "MMM yyyy"), rows: rows.filter((row) => format(new Date(dateOf(row)), "yyyy-MM") === key) };
  });
