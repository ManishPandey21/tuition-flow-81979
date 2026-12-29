import { endOfMonth, format, startOfMonth } from "date-fns";

export interface AttendanceSummary {
  total: number;
  present: number;
  absent: number;
  late: number;
  excused: number;
  /** Present or late. */
  attended: number;
  /** Days that count towards the percentage: everything except excused. */
  counted: number;
  percentage: number;
}

/** The one attendance rule for every page: late counts as attended, and excused days are left out. */
export const summariseAttendance = (records: { status: string }[]): AttendanceSummary => {
  const count = (status: string) => records.filter((record) => record.status === status).length;
  const present = count("present");
  const absent = count("absent");
  const late = count("late");
  const attended = present + late;
  const counted = attended + absent;
  return {
    total: records.length, present, absent, late, excused: count("excused"), attended, counted,
    percentage: counted > 0 ? Math.round((attended / counted) * 1000) / 10 : 0,
  };
};

export const ATTENDANCE_RULE = "Late counts as attended. Excused days are left out.";

/** First and last day of a month as calendar dates. Converting to UTC would shift them by a day in India. */
export const monthBounds = (month: Date) => ({
  from: format(startOfMonth(month), "yyyy-MM-dd"),
  to: format(endOfMonth(month), "yyyy-MM-dd"),
});

interface StudentRecord {
  student_id: string;
  status: string;
  students: { full_name: string; student_id: string | null };
}

export const attendanceByStudent = (records: StudentRecord[]) => {
  const groups = new Map<string, StudentRecord[]>();
  records.forEach((record) => groups.set(record.student_id, [...(groups.get(record.student_id) ?? []), record]));
  return Array.from(groups, ([studentId, rows]) => ({
    studentId,
    studentName: rows[0].students.full_name,
    studentCode: rows[0].students.student_id ?? "",
    ...summariseAttendance(rows),
  }));
};
