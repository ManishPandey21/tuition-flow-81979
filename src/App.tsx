import React from "react";
import { isRecoveryVisit } from "@/lib/auth/passwordRecovery";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Navigate, Routes, Route, useLocation, useNavigate } from "react-router-dom";
import { useClearCacheOnUserChange } from "@/hooks/useClearCacheOnUserChange";
import { BrandingHead } from "@/components/BrandingHead";
import Landing from "./pages/Landing";
import NotFound from "./pages/NotFound";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { RouteTitle } from "@/components/RouteTitle";
import { PageLoading } from "@/components/PageLoading";
import { RequireRole } from "@/components/RequireRole";

// Each page loads when it is first opened, so visitors don't download every portal.
const Auth = React.lazy(() => import("./pages/Auth"));
const StudentDashboard = React.lazy(() => import("./pages/dashboard/StudentDashboard"));
const TeacherDashboard = React.lazy(() => import("./pages/dashboard/TeacherDashboard"));
const ParentDashboard = React.lazy(() => import("./pages/dashboard/ParentDashboard"));
const AdminDashboard = React.lazy(() => import("./pages/dashboard/AdminDashboard"));
const UserManagement = React.lazy(() => import("./pages/admin/UserManagement"));
const StudentManagement = React.lazy(() => import("./pages/admin/StudentManagement"));
const StudentDetails = React.lazy(() => import("./pages/admin/StudentDetails"));
const AdminFeeManagement = React.lazy(() => import("./pages/admin/FeeManagement"));
const AttendanceManagement = React.lazy(() => import("./pages/admin/AttendanceManagement"));
const TestManagement = React.lazy(() => import("./pages/admin/TestManagement"));
const CurriculumManagement = React.lazy(() => import("./pages/admin/CurriculumManagement"));
const EmailCommunications = React.lazy(() => import("./pages/admin/EmailCommunications"));
const Settings = React.lazy(() => import("./pages/admin/Settings"));
const StudentProfile = React.lazy(() => import("./pages/profile/StudentProfile"));
const TeacherProfile = React.lazy(() => import("./pages/profile/TeacherProfile"));
const TakeTest = React.lazy(() => import("./pages/student/TakeTest"));
const StudentPerformanceAnalytics = React.lazy(() => import("./pages/student/PerformanceAnalytics"));
const Practice = React.lazy(() => import("./pages/student/Practice"));
const PracticeSession = React.lazy(() => import("./pages/student/PracticeSession"));
const StudentProgress = React.lazy(() => import("./pages/StudentProgress"));
const TestResults = React.lazy(() => import("./pages/teacher/TestResults"));
const GradeSubmission = React.lazy(() => import("./pages/teacher/GradeSubmission"));
const OfflineScoreEntry = React.lazy(() => import("./pages/teacher/OfflineScoreEntry"));
const ClassPerformanceAnalytics = React.lazy(() => import("./pages/teacher/ClassPerformanceAnalytics"));
const AssignmentManagement = React.lazy(() => import("./pages/teacher/AssignmentManagement"));
const StudentAssignments = React.lazy(() => import("./pages/student/StudentAssignments"));
const AssignmentSubmission = React.lazy(() => import("./pages/student/AssignmentSubmission"));
const AssignmentGrading = React.lazy(() => import("./pages/teacher/AssignmentGrading"));
const TeacherAttendanceManagement = React.lazy(() => import("./pages/teacher/AttendanceManagement"));
const Messages = React.lazy(() => import("./pages/Messages"));
const Announcements = React.lazy(() => import("./pages/Announcements"));
const Notifications = React.lazy(() => import("./pages/Notifications"));
const SharedCalendar = React.lazy(() => import("./pages/SharedCalendar"));
const StudyLibrary = React.lazy(() => import("./pages/StudyLibrary"));
const Doubts = React.lazy(() => import("./pages/Doubts"));
const DoubtThread = React.lazy(() => import("./pages/DoubtThread"));
const ReportCards = React.lazy(() => import("./pages/ReportCards"));
const ReportCardBuilder = React.lazy(() => import("./pages/ReportCardBuilder"));
const ParentSummaries = React.lazy(() => import("./pages/ParentSummaries"));
const Reports = React.lazy(() => import("./pages/admin/Reports"));
const ParentFeeManagement = React.lazy(() => import("./pages/parent/FeeManagement"));
const ParentAttendanceDetails = React.lazy(() => import("./pages/parent/AttendanceDetails"));
const ParentPerformanceAnalytics = React.lazy(() => import("./pages/parent/PerformanceAnalytics"));
const ParentHomeworkTracking = React.lazy(() => import("./pages/parent/HomeworkTracking"));
const ActivityLog = React.lazy(() => import("./pages/admin/ActivityLog"));
const StaffDashboard = React.lazy(() => import("./pages/staff/StaffDashboard"));
const StaffFees = React.lazy(() => import("./pages/staff/StaffFees"));
const StaffStudents = React.lazy(() => import("./pages/staff/StaffStudents"));
const StaffRegistrations = React.lazy(() => import("./pages/staff/StaffRegistrations"));
const StaffAttendance = React.lazy(() => import("./pages/staff/StaffAttendance"));
const StudentSignupPage = React.lazy(() => import("./pages/student/StudentSignup"));
const ParentProfile = React.lazy(() => import("./pages/profile/ParentProfile"));
const VerifyEmail = React.lazy(() => import("./pages/VerifyEmail"));
const ResetPassword = React.lazy(() => import("./pages/ResetPassword"));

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
      <React.Suspense fallback={<PageLoading />}>
      <Routes>
          <Route path="/" element={<Landing />} />
          <Route path="/auth" element={<Auth />} />
          <Route path="/reset-password" element={<ResetPassword />} />
          <Route path="/student-signup" element={<StudentSignupPage />} />
          <Route path="/verify-email" element={<VerifyEmail />} />
          <Route element={<RequireRole roles={["student"]} />}>
            <Route path="/dashboard/student" element={<StudentDashboard />} />
            <Route path="/profile/student" element={<StudentProfile />} />
            <Route path="/student/test/:testId" element={<TakeTest />} />
            <Route path="/student/practice" element={<Practice />} />
            <Route path="/student/practice/:sessionId" element={<PracticeSession />} />
            <Route path="/student/reports" element={<ReportCards />} />
            <Route path="/student/performance" element={<StudentPerformanceAnalytics />} />
            <Route path="/student/assignments" element={<StudentAssignments />} />
            <Route path="/student/assignment/:assignmentId" element={<AssignmentSubmission />} />
          </Route>
          <Route element={<RequireRole roles={["parent"]} />}>
            <Route path="/dashboard/parent" element={<ParentDashboard />} />
            <Route path="/profile/parent" element={<ParentProfile />} />
            <Route path="/parent/fees" element={<ParentFeeManagement />} />
            <Route path="/parent/attendance" element={<ParentAttendanceDetails />} />
            <Route path="/parent/performance" element={<ParentPerformanceAnalytics />} />
            <Route path="/parent/homework" element={<ParentHomeworkTracking />} />
            <Route path="/parent/calendar" element={<Navigate to="/calendar" replace />} />
            <Route path="/parent/reports" element={<ReportCards />} />
          </Route>
          <Route element={<RequireRole roles={["teacher"]} />}>
            <Route path="/dashboard/teacher" element={<TeacherDashboard />} />
            <Route path="/teacher/tests" element={<TestManagement />} />
            <Route path="/profile/teacher" element={<TeacherProfile />} />
            <Route path="/teacher/class-analytics" element={<ClassPerformanceAnalytics />} />
            <Route path="/teacher/assignments" element={<AssignmentManagement />} />
            <Route path="/teacher/assignment/:assignmentId/grade" element={<AssignmentGrading />} />
            <Route path="/teacher/attendance" element={<TeacherAttendanceManagement />} />
          </Route>
          <Route element={<RequireRole roles={["admin"]} />}>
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
            <Route path="/admin/reports" element={<Reports />} />
            <Route path="/admin/activity" element={<ActivityLog />} />
          </Route>
          <Route element={<RequireRole roles={["staff"]} />}>
            <Route path="/dashboard/staff" element={<StaffDashboard />} />
            <Route path="/staff/fees" element={<StaffFees />} />
            <Route path="/staff/students" element={<StaffStudents />} />
            <Route path="/staff/registrations" element={<StaffRegistrations />} />
            <Route path="/staff/attendance" element={<StaffAttendance />} />
          </Route>
          <Route element={<RequireRole roles={["teacher", "admin"]} />}>
            <Route path="/student-progress" element={<StudentProgress />} />
            <Route path="/report-cards" element={<ReportCardBuilder />} />
            <Route path="/parent-summaries" element={<ParentSummaries />} />
            <Route path="/teacher/test-results/:testId" element={<TestResults />} />
            <Route path="/teacher/test-results/:testId/submission/:submissionId" element={<GradeSubmission />} />
            <Route path="/teacher/offline-scores/:testId" element={<OfflineScoreEntry />} />
          </Route>
          <Route element={<RequireRole roles={["admin", "teacher", "student"]} />}>
            <Route path="/doubts" element={<Doubts />} />
            <Route path="/doubts/:doubtId" element={<DoubtThread />} />
          </Route>
          <Route element={<RequireRole roles={["admin", "teacher", "parent", "student"]} />}>
            <Route path="/library" element={<StudyLibrary />} />
            <Route path="/messages" element={<Messages />} />
            <Route path="/notifications" element={<Notifications />} />
          </Route>
          <Route element={<RequireRole roles={["admin", "teacher", "staff", "parent", "student"]} />}>
            <Route path="/announcements" element={<Announcements />} />
            <Route path="/calendar" element={<SharedCalendar />} />
          </Route>
        {/* ADD ALL CUSTOM ROUTES ABOVE THE CATCH-ALL "*" ROUTE */}
          <Route path="*" element={<NotFound />} />
        </Routes>
      </React.Suspense>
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
