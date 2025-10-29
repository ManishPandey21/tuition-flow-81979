import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import Landing from "./pages/Landing";
import Auth from "./pages/Auth";
import StudentDashboard from "./pages/dashboard/StudentDashboard";
import TeacherDashboard from "./pages/dashboard/TeacherDashboard";
import ParentDashboard from "./pages/dashboard/ParentDashboard";
import AdminDashboard from "./pages/dashboard/AdminDashboard";
import UserManagement from "./pages/admin/UserManagement";
import StudentManagement from "./pages/admin/StudentManagement";
import StudentDetails from "./pages/admin/StudentDetails";
import FeeManagement from "./pages/admin/FeeManagement";
import AttendanceManagement from "./pages/admin/AttendanceManagement";
import TestManagement from "./pages/admin/TestManagement";
import Settings from "./pages/admin/Settings";
import StudentProfile from "./pages/profile/StudentProfile";
import TeacherProfile from "./pages/profile/TeacherProfile";
import TakeTest from "./pages/student/TakeTest";
import PerformanceAnalytics from "./pages/student/PerformanceAnalytics";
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

const queryClient = new QueryClient();

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<Landing />} />
          <Route path="/auth" element={<Auth />} />
          <Route path="/dashboard/student" element={<StudentDashboard />} />
          <Route path="/dashboard/teacher" element={<TeacherDashboard />} />
          <Route path="/dashboard/parent" element={<ParentDashboard />} />
          <Route path="/dashboard/admin" element={<AdminDashboard />} />
          <Route path="/admin/users" element={<UserManagement />} />
          <Route path="/admin/students" element={<StudentManagement />} />
          <Route path="/admin/students/:id" element={<StudentDetails />} />
          <Route path="/admin/fees" element={<FeeManagement />} />
          <Route path="/admin/attendance" element={<AttendanceManagement />} />
          <Route path="/admin/tests" element={<TestManagement />} />
          <Route path="/admin/settings" element={<Settings />} />
          <Route path="/profile/student" element={<StudentProfile />} />
          <Route path="/profile/teacher" element={<TeacherProfile />} />
          <Route path="/student/test/:testId" element={<TakeTest />} />
          <Route path="/student/performance" element={<PerformanceAnalytics />} />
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
          {/* ADD ALL CUSTOM ROUTES ABOVE THE CATCH-ALL "*" ROUTE */}
          <Route path="*" element={<NotFound />} />
        </Routes>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
