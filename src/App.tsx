import React from "react";
import { isRecoveryVisit } from "@/lib/auth/passwordRecovery";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, useLocation, useNavigate } from "react-router-dom";
import { useClearCacheOnUserChange } from "@/hooks/useClearCacheOnUserChange";
import { BrandingHead } from "@/components/BrandingHead";
import Landing from "./pages/Landing";
import Auth from "./pages/Auth";
import StudentDashboard from "./pages/dashboard/StudentDashboard";
import TeacherDashboard from "./pages/dashboard/TeacherDashboard";
import ParentDashboard from "./pages/dashboard/ParentDashboard";
import AdminDashboard from "./pages/dashboard/AdminDashboard";
import UserManagement from "./pages/admin/UserManagement";
import StudentManagement from "./pages/admin/StudentManagement";
import StudentDetails from "./pages/admin/StudentDetails";
import AdminFeeManagement from "./pages/admin/FeeManagement";
import AttendanceManagement from "./pages/admin/AttendanceManagement";
import TestManagement from "./pages/admin/TestManagement";
import CurriculumManagement from "./pages/admin/CurriculumManagement";
import EmailCommunications from "./pages/admin/EmailCommunications";
import Settings from "./pages/admin/Settings";
import StudentProfile from "./pages/profile/StudentProfile";
import TeacherProfile from "./pages/profile/TeacherProfile";
import TakeTest from "./pages/student/TakeTest";
import StudentPerformanceAnalytics from "./pages/student/PerformanceAnalytics";
import TestResults from "./pages/teacher/TestResults";
import GradeSubmission from "./pages/teacher/GradeSubmission";
import OfflineScoreEntry from "./pages/teacher/OfflineScoreEntry";
import ClassPerformanceAnalytics from "./pages/teacher/ClassPerformanceAnalytics";
import AssignmentManagement from "./pages/teacher/AssignmentManagement";
import StudentAssignments from "./pages/student/StudentAssignments";
import AssignmentSubmission from "./pages/student/AssignmentSubmission";
import AssignmentGrading from "./pages/teacher/AssignmentGrading";
import TeacherAttendanceManagement from "./pages/teacher/AttendanceManagement";
import Messages from "./pages/Messages";
import Announcements from "./pages/Announcements";
import Reports from "./pages/admin/Reports";
import NotFound from "./pages/NotFound";
import ParentFeeManagement from "./pages/parent/FeeManagement";
import ParentAttendanceDetails from "./pages/parent/AttendanceDetails";
import ParentPerformanceAnalytics from "./pages/parent/PerformanceAnalytics";
import ParentHomeworkTracking from "./pages/parent/HomeworkTracking";
import ParentSchoolCalendar from "./pages/parent/SchoolCalendar";
import ParentReportCards from "./pages/parent/ReportCards";
import StudentSignupPage from "./pages/student/StudentSignup";
import ParentProfile from "./pages/profile/ParentProfile";
import ResetPassword from "./pages/ResetPassword";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { RouteTitle } from "@/components/RouteTitle";

// Reset links open the home page if the reset address isn't on the project's allowed list.
const PasswordRecoveryRedirect = () => {
  const navigate = useNavigate();
  const handled = React.useRef(false);
  React.useEffect(() => {
    // Only on arrival: navigate changes with every page, and people must be able to leave.
    if (handled.current) return;
    handled.current = true;
    if (isRecoveryVisit() && window.location.pathname !== "/reset-password") navigate("/reset-password", { replace: true });
  }, [navigate]);
  return null;
};

const PageErrorBoundary = ({ children }: { children: React.ReactNode }) => (
  <ErrorBoundary resetKey={useLocation().pathname}>{children}</ErrorBoundary>
);

// Wrapper component that handles cache clearing on user changes
const AppContent = () => {
  useClearCacheOnUserChange();
  
  return (
    <>
      <BrandingHead />
      <BrowserRouter>
      <RouteTitle />
      <PasswordRecoveryRedirect />
      <PageErrorBoundary>
      <Routes>
          <Route path="/" element={<Landing />} />
          <Route path="/auth" element={<Auth />} />
          <Route path="/reset-password" element={<ResetPassword />} />
          <Route path="/student-signup" element={<StudentSignupPage />} />
          <Route path="/dashboard/student" element={<StudentDashboard />} />
          <Route path="/dashboard/teacher" element={<TeacherDashboard />} />
          <Route path="/dashboard/parent" element={<ParentDashboard />} />
          <Route path="/dashboard/admin" element={<AdminDashboard />} />
          <Route path="/admin/users" element={<UserManagement />} />
          <Route path="/admin/students" element={<StudentManagement />} />
          <Route path="/admin/students/:id" element={<StudentDetails />} />
          <Route path="/admin/fees" element={<AdminFeeManagement />} />
          <Route path="/admin/attendance" element={<AttendanceManagement />} />
          <Route path="/admin/tests" element={<TestManagement />} />
          <Route path="/admin/curriculum" element={<CurriculumManagement />} />
          <Route path="/admin/emails" element={<EmailCommunications />} />
          <Route path="/admin/settings" element={<Settings />} />
          <Route path="/profile/student" element={<StudentProfile />} />
          <Route path="/profile/teacher" element={<TeacherProfile />} />
          <Route path="/profile/parent" element={<ParentProfile />} />
          <Route path="/student/test/:testId" element={<TakeTest />} />
          <Route path="/student/performance" element={<StudentPerformanceAnalytics />} />
          <Route path="/student/assignments" element={<StudentAssignments />} />
          <Route path="/student/assignment/:assignmentId" element={<AssignmentSubmission />} />
          <Route path="/teacher/test-results/:testId" element={<TestResults />} />
          <Route path="/teacher/test-results/:testId/submission/:submissionId" element={<GradeSubmission />} />
          <Route path="/teacher/offline-scores/:testId" element={<OfflineScoreEntry />} />
          <Route path="/teacher/class-analytics" element={<ClassPerformanceAnalytics />} />
          <Route path="/teacher/assignments" element={<AssignmentManagement />} />
          <Route path="/teacher/assignment/:assignmentId/grade" element={<AssignmentGrading />} />
          <Route path="/teacher/attendance" element={<TeacherAttendanceManagement />} />
          <Route path="/messages" element={<Messages />} />
          <Route path="/announcements" element={<Announcements />} />
          <Route path="/admin/reports" element={<Reports />} />
          <Route path="/parent/fees" element={<ParentFeeManagement />} />
          <Route path="/parent/attendance" element={<ParentAttendanceDetails />} />
          <Route path="/parent/performance" element={<ParentPerformanceAnalytics />} />
          <Route path="/parent/homework" element={<ParentHomeworkTracking />} />
          <Route path="/parent/calendar" element={<ParentSchoolCalendar />} />
          <Route path="/parent/reports" element={<ParentReportCards />} />
        {/* ADD ALL CUSTOM ROUTES ABOVE THE CATCH-ALL "*" ROUTE */}
          <Route path="*" element={<NotFound />} />
        </Routes>
      </PageErrorBoundary>
      </BrowserRouter>
    </>
  );
};

const App = () => {
  const [queryClient] = React.useState(() => new QueryClient());
  
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <Toaster />
        <Sonner />
        <AppContent />
      </TooltipProvider>
    </QueryClientProvider>
  );
};

export default App;
