import { Helmet } from "react-helmet-async";
import { matchPath, useLocation } from "react-router-dom";

/** Pages that set their own title (home, sign-in, registration) are not listed. */
const TITLES: [pattern: string, title: string][] = [
  ["/reset-password", "Reset Password"],
  ["/verify-email", "Email Verification"],
  ["/dashboard/student", "Student Dashboard"],
  ["/dashboard/teacher", "Teacher Dashboard"],
  ["/dashboard/parent", "Parent Dashboard"],
  ["/dashboard/admin", "Admin Dashboard"],
  ["/admin/users", "User Management"],
  ["/admin/students", "Student Management"],
  ["/admin/students/:id", "Student Profile"],
  ["/admin/fees", "Fee Management"],
  ["/admin/attendance", "Attendance Management"],
  ["/admin/tests", "Test Management"],
  ["/admin/curriculum", "Curriculum Management"],
  ["/admin/emails", "Email Communications"],
  ["/admin/reports", "Reports"],
  ["/admin/settings", "Settings"],
  ["/admin/activity", "Activity Log"],
  ["/dashboard/staff", "Staff Dashboard"],
  ["/staff/fees", "Fees"],
  ["/staff/students", "Students"],
  ["/staff/registrations", "Registrations"],
  ["/staff/attendance", "Attendance"],
  ["/profile/:role", "My Profile"],
  ["/student/test/:testId", "Test"],
  ["/student/practice", "Practice"],
  ["/student/practice/:sessionId", "Practice"],
  ["/student-progress", "Student Progress"],
  ["/student/performance", "Performance"],
  ["/student/assignments", "Assignments"],
  ["/student/assignment/:assignmentId", "Assignment"],
  ["/teacher/tests", "Test Management"],
  ["/teacher/test-results/:testId", "Test Results"],
  ["/teacher/test-results/:testId/submission/:submissionId", "Grade Submission"],
  ["/teacher/offline-scores/:testId", "Offline Scores"],
  ["/teacher/class-analytics", "Class Analytics"],
  ["/teacher/assignments", "Assignments"],
  ["/teacher/assignment/:assignmentId/grade", "Grade Assignment"],
  ["/teacher/attendance", "Attendance"],
  ["/messages", "Messages"],
  ["/announcements", "Announcements"],
  ["/notifications", "Alerts"],
  ["/calendar", "Calendar"],
  ["/library", "Study Library"],
  ["/doubts", "Doubts"],
  ["/doubts/:doubtId", "Doubt"],
  ["/report-cards", "Report Cards"],
  ["/parent-summaries", "Parent Summaries"],
  ["/student/reports", "Report Cards"],
  ["/parent/fees", "Fees"],
  ["/parent/attendance", "Attendance"],
  ["/parent/performance", "Performance"],
  ["/parent/homework", "Homework"],
  ["/parent/reports", "Report Cards"],
];
const OWN_TITLE = ["/", "/auth", "/student-signup"];

export function RouteTitle() {
  const { pathname } = useLocation();
  if (OWN_TITLE.some((pattern) => matchPath(pattern, pathname))) return null;
  const title = TITLES.find(([pattern]) => matchPath(pattern, pathname))?.[1] ?? "Page not found";
  return <Helmet><title>{`${title} — Locus Learning Centre`}</title></Helmet>;
}
