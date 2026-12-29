import { ReactNode, useEffect, useState } from "react";
import { User } from "@supabase/supabase-js";
import { Link, useNavigate, useLocation } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { BrandMark } from "@/components/BrandMark";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { clearUserData } from "@/lib/auth/clearUserSession";
import { useBrandingSettings } from "@/hooks/useBrandingSettings";
import {
  LayoutDashboard,
  Mail,
  BookOpen,
  Calendar,
  FileText,
  Users,
  Settings,
  LogOut,
  Award,
  BarChart3,
  UserCircle,
  IndianRupee,
  UserCog,
  ClipboardCheck,
  Menu,
  Home,
  MessageSquare,
  Megaphone,
  WifiOff,
  BookMarked,
  NotebookPen,
  Library,
  MessageCircleQuestion,
  Dumbbell,
  HeartHandshake,
  History,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { Badge } from "@/components/ui/badge";
import { AlertBell } from "@/components/alerts/AlertBell";
import { STAFF_AREAS, useStaffAccount } from "@/lib/staffAccess";

interface DashboardLayoutProps {
  children: ReactNode;
  role: "student" | "teacher" | "parent" | "admin" | "staff";
  user: User | null;
}

const DashboardLayout = ({ children, role, user }: DashboardLayoutProps) => {
  const navigate = useNavigate();
  const location = useLocation();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { data: branding } = useBrandingSettings();
  const { data: staff } = useStaffAccount(role === "staff");
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    // Online/Offline detection
    const handleOnline = () => {
      setIsOnline(true);
      toast({
        title: "Back online",
        description: "Your connection has been restored.",
      });
    };
    const handleOffline = () => {
      setIsOnline(false);
      toast({
        title: "You're offline",
        description: "Some features may be limited.",
        variant: "destructive",
      });
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [toast]);

  const handleLogout = async () => {
    // Clear React Query cache to prevent stale data
    queryClient.clear();
    
    // Clear user-specific localStorage data
    clearUserData();
    
    // Sign out from Supabase
    await supabase.auth.signOut();
    
    toast({
      title: "Logged out",
      description: "You have been successfully logged out.",
    });
    navigate("/");
  };

  const getRoleNavigation = () => {
    const baseNav = [
      { icon: LayoutDashboard, label: "Dashboard", path: `/dashboard/${role}` },
    ];

    switch (role) {
      case "student":
        return [
          ...baseNav,
          { icon: FileText, label: "Assignments", path: `/student/assignments` },
          { icon: Library, label: "Study Library", path: `/library` },
          { icon: MessageCircleQuestion, label: "Doubts", path: `/doubts` },
          { icon: Calendar, label: "Calendar", path: `/calendar` },
          { icon: Dumbbell, label: "Practice", path: `/student/practice` },
          { icon: BarChart3, label: "Performance", path: `/student/performance` },
          { icon: Award, label: "Report Cards", path: `/student/reports` },
          { icon: UserCircle, label: "My Profile", path: `/profile/student` },
          { icon: MessageSquare, label: "Messages", path: `/messages` },
          { icon: Megaphone, label: "Announcements", path: `/announcements` },
        ];
      case "teacher":
        return [
          ...baseNav,
          { icon: FileText, label: "Assignments", path: `/teacher/assignments` },
          { icon: Library, label: "Study Library", path: `/library` },
          { icon: MessageCircleQuestion, label: "Doubts", path: `/doubts` },
          { icon: Award, label: "Tests", path: `/teacher/tests` },
          { icon: ClipboardCheck, label: "Attendance", path: `/teacher/attendance` },
          { icon: Calendar, label: "Calendar", path: `/calendar` },
          { icon: HeartHandshake, label: "Student Progress", path: `/student-progress` },
          { icon: BarChart3, label: "Class Analytics", path: `/teacher/class-analytics` },
          { icon: BookMarked, label: "Report Cards", path: `/report-cards` },
          { icon: NotebookPen, label: "Parent Summaries", path: `/parent-summaries` },
          { icon: UserCircle, label: "My Profile", path: `/profile/teacher` },
          { icon: MessageSquare, label: "Messages", path: `/messages` },
          { icon: Megaphone, label: "Announcements", path: `/announcements` },
        ];
      case "parent":
        return [
          ...baseNav,
          { icon: MessageSquare, label: "Messages", path: `/messages` },
          { icon: Megaphone, label: "Announcements", path: `/announcements` },
          { icon: IndianRupee, label: "Fees", path: `/parent/fees` },
          { icon: ClipboardCheck, label: "Attendance", path: `/parent/attendance` },
          { icon: BarChart3, label: "Performance", path: `/parent/performance` },
          { icon: BookOpen, label: "Homework", path: `/parent/homework` },
          { icon: Library, label: "Study Library", path: `/library` },
          { icon: Calendar, label: "Calendar", path: `/calendar` },
          { icon: FileText, label: "Report Cards", path: `/parent/reports` },
          { icon: UserCircle, label: "Profile", path: `/profile/parent` },
        ];
      case "staff":
        return [
          ...baseNav,
          ...STAFF_AREAS.filter(({ area }) => staff?.permissions.includes(area)).map(({ icon, label, path }) => ({ icon, label, path })),
          { icon: Calendar, label: "Calendar", path: `/calendar` },
          { icon: Megaphone, label: "Announcements", path: `/announcements` },
        ];
      case "admin":
        return [
          ...baseNav,
          { icon: Users, label: "User Management", path: `/admin/users` },
          { icon: UserCog, label: "Student Management", path: `/admin/students` },
          { icon: IndianRupee, label: "Fee Management", path: `/admin/fees` },
          { icon: ClipboardCheck, label: "Attendance", path: `/admin/attendance` },
          { icon: Award, label: "Tests", path: `/admin/tests` },
          { icon: Calendar, label: "Calendar", path: `/calendar` },
          { icon: FileText, label: "Report Cards", path: `/report-cards` },
          { icon: NotebookPen, label: "Parent Summaries", path: `/parent-summaries` },
          { icon: HeartHandshake, label: "Student Progress", path: `/student-progress` },
          { icon: BarChart3, label: "Reports", path: `/admin/reports` },
          { icon: BookMarked, label: "Curriculum", path: `/admin/curriculum` },
          { icon: Library, label: "Study Library", path: `/library` },
          { icon: MessageCircleQuestion, label: "Doubts", path: `/doubts` },
          { icon: MessageSquare, label: "Messages", path: `/messages` },
          { icon: Megaphone, label: "Announcements", path: `/announcements` },
          { icon: Mail, label: "Email Communications", path: `/admin/emails` },
          { icon: History, label: "Activity Log", path: `/admin/activity` },
          { icon: Settings, label: "Settings", path: `/admin/settings` },
        ];
      default:
        return baseNav;
    }
  };

  const navigation = getRoleNavigation();
  
  const isActivePath = (path: string) => location.pathname === path || (path === "/doubts" && location.pathname.startsWith("/doubts/"));

  // Mobile quick actions
  const mobileQuickActions = role === "staff" ? navigation.slice(0, 4).map((item) => ({ ...item, key: item.path })) : [
    { icon: Home, label: "Home", path: `/dashboard/${role}`, key: 'home' },
    { icon: MessageSquare, label: "Messages", path: "/messages", key: 'messages' },
    { icon: Megaphone, label: "Notices", path: "/announcements", key: 'announcements' },
    role === "admin" ? { icon: Settings, label: "Settings", path: "/admin/settings", key: 'settings' } : {
      icon: UserCircle, 
      label: "Profile", 
      path: `/profile/${role}`,
      key: 'profile'
    },
  ];

  const navigationContent = (bell: ReactNode) => (
    <>
      {/* Logo */}
      <div className="px-5 py-5 border-b border-sidebar-border">
        <div className="flex items-center gap-3">
          <BrandMark className="h-12 w-12" />
          <div className="min-w-0 flex-1">
            <p className="text-[17px] font-semibold leading-tight text-sidebar-foreground">{branding?.instituteName || "Locus Learning Centre"}</p>
            <p className="text-xs text-sidebar-foreground">
              {role.charAt(0).toUpperCase() + role.slice(1)} Portal
            </p>
          </div>
          {bell}
        </div>
      </div>

      {/* Navigation */}
      <nav aria-label="Main" className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
        {navigation.map((item) => {
          const Icon = item.icon;
          const isActive = isActivePath(item.path);
          return (
            <Link
              key={item.path}
              to={item.path}
              aria-current={isActive ? "page" : undefined}
              onClick={() => setMobileMenuOpen(false)}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg transition-smooth touch-manipulation ${
                isActive
                  ? 'bg-sidebar-primary text-sidebar-primary-foreground shadow-soft'
                  : 'text-sidebar-foreground hover:bg-sidebar-accent active:scale-95'
              }`}
            >
              <Icon className="w-5 h-5 flex-shrink-0" />
              <span className="text-[15px] font-medium">{item.label}</span>
            </Link>
          );
        })}
      </nav>

      {/* User Section */}
      <div className="p-4 border-t border-sidebar-border space-y-2">
        {!isOnline && (
          <div className="px-3 py-2 rounded-lg bg-sidebar-accent border border-sidebar-foreground/40 flex items-center gap-2">
            <WifiOff className="w-4 h-4 text-sidebar-foreground" />
            <span className="text-xs text-sidebar-foreground font-medium">Offline Mode</span>
          </div>
        )}
        <div className="px-4 py-2 rounded-lg bg-sidebar-accent">
          <p className="text-sm font-medium text-sidebar-foreground truncate">
            {user?.user_metadata?.full_name || user?.email}
          </p>
          <p className="text-xs text-sidebar-foreground truncate">
            {user?.email}
          </p>
        </div>
        <Button
          variant="ghost"
          className="w-full justify-start text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground touch-manipulation active:scale-95"
          onClick={handleLogout}
        >
          <LogOut className="w-4 h-4 mr-3" />
          Logout
        </Button>
      </div>
    </>
  );

  return (
    <div className="min-h-screen bg-muted flex flex-col md:flex-row">
      <a href="#main-content" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[60] focus:rounded-md focus:bg-background focus:px-4 focus:py-2 focus:text-foreground focus:shadow-large">
        Skip to content
      </a>
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex w-64 md:sticky md:top-0 md:h-screen bg-sidebar border-r border-sidebar-border shadow-medium flex-col">
        {navigationContent(role === "staff" ? null : <AlertBell />)}
      </aside>

      {/* Mobile Layout */}
      <header className="md:hidden fixed top-0 left-0 right-0 z-50 bg-sidebar border-b border-sidebar-border shadow-medium">
        {/* Mobile Header */}
        <div className="flex items-center justify-between p-4">
          <div className="flex items-center gap-3">
            <Sheet open={mobileMenuOpen} onOpenChange={setMobileMenuOpen}>
              <SheetTrigger asChild>
                <Button aria-label="Open menu" variant="ghost" size="icon" className="text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground touch-manipulation active:scale-95">
                  <Menu className="w-5 h-5" />
                </Button>
              </SheetTrigger>
              <SheetContent side="left" className="w-72 p-0 bg-sidebar text-sidebar-foreground" aria-describedby={undefined}>
                <SheetTitle className="sr-only">Menu</SheetTitle>
                <div className="h-full flex flex-col">
                  {navigationContent(null)}
                </div>
              </SheetContent>
            </Sheet>
            
            <div className="flex items-center gap-2">
              <BrandMark className="h-9 w-9" />
              <p className="text-base font-bold text-sidebar-foreground">{branding?.instituteName || "Locus Learning Centre"}</p>
            </div>
          </div>
          
          <div className="flex items-center gap-2">
            {!isOnline && (
              <Badge variant="outline" className="border-sidebar-foreground text-sidebar-foreground">
                <WifiOff className="w-3 h-3 mr-1" />
                Offline
              </Badge>
            )}
            {role !== "staff" && <AlertBell />}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main id="main-content" tabIndex={-1} className="flex-1 min-w-0 overflow-auto outline-none pt-16 md:pt-0 pb-20 md:pb-0">
        <div className="container mx-auto p-4 md:p-8">
          {children}
        </div>
      </main>

      {/* Mobile Bottom Navigation */}
      <nav aria-label="Quick links" className="md:hidden fixed bottom-0 left-0 right-0 z-50 bg-sidebar border-t border-sidebar-border shadow-elegant">
        <div className="grid grid-cols-4 gap-1 p-2">
          {mobileQuickActions.map((action) => {
            const Icon = action.icon;
            const isActive = isActivePath(action.path);
            return (
              <Link
                key={action.key}
                to={action.path}
                aria-current={isActive ? "page" : undefined}
                className={`flex flex-col items-center justify-center gap-1 p-3 rounded-lg transition-smooth touch-manipulation active:scale-95 ${
                  isActive
                    ? 'bg-sidebar-primary text-sidebar-primary-foreground'
                    : 'text-sidebar-foreground hover:bg-sidebar-accent'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="text-xs font-medium">{action.label}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
};

export default DashboardLayout;
