import { ReactNode, useEffect, useState } from "react";
import { User } from "@supabase/supabase-js";
import { useNavigate, useLocation } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { clearUserData } from "@/lib/auth/clearUserSession";
import {
  GraduationCap,
  LayoutDashboard,
  BookOpen,
  Calendar,
  FileText,
  Users,
  Settings,
  LogOut,
  Award,
  BarChart3,
  UserCircle,
  DollarSign,
  UserCog,
  ClipboardCheck,
  Menu,
  Home,
  MessageSquare,
  Bell,
  WifiOff,
  BookMarked,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { Badge } from "@/components/ui/badge";

interface DashboardLayoutProps {
  children: ReactNode;
  role: "student" | "teacher" | "parent" | "admin";
  user: User | null;
}

const DashboardLayout = ({ children, role, user }: DashboardLayoutProps) => {
  const navigate = useNavigate();
  const location = useLocation();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [instituteName, setInstituteName] = useState("Locus Learning Centre");
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    const fetchSettings = async () => {
      const { data } = await supabase
        .from("settings")
        .select("institute_name")
        .single();
      
      if (data) {
        setInstituteName(data.institute_name);
      }
    };

    fetchSettings();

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
          { icon: BarChart3, label: "Performance", path: `/student/performance` },
          { icon: UserCircle, label: "My Profile", path: `/profile/student` },
          { icon: MessageSquare, label: "Messages", path: `/messages` },
          { icon: Bell, label: "Announcements", path: `/announcements` },
        ];
      case "teacher":
        return [
          ...baseNav,
          { icon: FileText, label: "Assignments", path: `/teacher/assignments` },
          { icon: ClipboardCheck, label: "Attendance", path: `/teacher/attendance` },
          { icon: BarChart3, label: "Class Analytics", path: `/teacher/class-analytics` },
          { icon: UserCircle, label: "My Profile", path: `/profile/teacher` },
          { icon: MessageSquare, label: "Messages", path: `/messages` },
          { icon: Bell, label: "Announcements", path: `/announcements` },
        ];
      case "parent":
        return [
          ...baseNav,
          { icon: MessageSquare, label: "Messages", path: `/messages` },
          { icon: Bell, label: "Announcements", path: `/announcements` },
          { icon: DollarSign, label: "Fees", path: `/parent/fees` },
          { icon: Calendar, label: "Attendance", path: `/parent/attendance` },
          { icon: BarChart3, label: "Performance", path: `/parent/performance` },
          { icon: BookOpen, label: "Homework", path: `/parent/homework` },
          { icon: Calendar, label: "School Calendar", path: `/parent/calendar` },
          { icon: FileText, label: "Report Cards", path: `/parent/reports` },
          { icon: UserCircle, label: "Profile", path: `/parent/profile` },
        ];
      case "admin":
        return [
          ...baseNav,
          { icon: Users, label: "User Management", path: `/admin/users` },
          { icon: UserCog, label: "Student Management", path: `/admin/students` },
          { icon: DollarSign, label: "Fee Management", path: `/admin/fees` },
          { icon: ClipboardCheck, label: "Attendance", path: `/admin/attendance` },
          { icon: Award, label: "Tests", path: `/admin/tests` },
          { icon: BarChart3, label: "Reports", path: `/admin/reports` },
          { icon: BookMarked, label: "Curriculum", path: `/admin/curriculum` },
          { icon: MessageSquare, label: "Messages", path: `/messages` },
          { icon: Bell, label: "Announcements", path: `/announcements` },
          { icon: Settings, label: "Settings", path: `/admin/settings` },
        ];
      default:
        return baseNav;
    }
  };

  const navigation = getRoleNavigation();
  
  const isActivePath = (path: string) => location.pathname === path;

  // Mobile quick actions
  const mobileQuickActions = [
    { icon: Home, label: "Home", path: `/dashboard/${role}`, key: 'home' },
    { icon: MessageSquare, label: "Messages", path: "/messages", key: 'messages' },
    { icon: Bell, label: "Alerts", path: "/announcements", key: 'announcements' },
    { 
      icon: UserCircle, 
      label: "Profile", 
      path: role === 'student' ? '/profile/student' : role === 'teacher' ? '/profile/teacher' : `/dashboard/${role}`,
      key: 'profile'
    },
  ];

  const NavigationContent = () => (
    <>
      {/* Logo */}
      <div className="p-6 border-b border-sidebar-border">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-sidebar-primary flex items-center justify-center">
            <GraduationCap className="w-6 h-6 text-sidebar-primary-foreground" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-sidebar-foreground">{instituteName}</h1>
            <p className="text-xs text-sidebar-foreground opacity-70">
              {role.charAt(0).toUpperCase() + role.slice(1)} Portal
            </p>
          </div>
        </div>
      </div>

      {/* Navigation */}
      <nav className="flex-1 p-4 space-y-2 overflow-y-auto">
        {navigation.map((item) => {
          const Icon = item.icon;
          const isActive = isActivePath(item.path);
          return (
            <button
              key={item.path}
              onClick={() => {
                navigate(item.path);
                setMobileMenuOpen(false);
              }}
              className={`w-full flex items-center gap-3 px-4 py-3 rounded-lg transition-smooth touch-manipulation ${
                isActive
                  ? 'bg-sidebar-primary text-sidebar-primary-foreground shadow-soft'
                  : 'text-sidebar-foreground hover:bg-sidebar-accent active:scale-95'
              }`}
            >
              <Icon className="w-5 h-5 flex-shrink-0" />
              <span className="font-medium">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* User Section */}
      <div className="p-4 border-t border-sidebar-border space-y-2">
        {!isOnline && (
          <div className="px-3 py-2 rounded-lg bg-orange-500/10 border border-orange-500/20 flex items-center gap-2">
            <WifiOff className="w-4 h-4 text-orange-500" />
            <span className="text-xs text-orange-500 font-medium">Offline Mode</span>
          </div>
        )}
        <div className="px-4 py-2 rounded-lg bg-sidebar-accent">
          <p className="text-sm font-medium text-sidebar-foreground truncate">
            {user?.user_metadata?.full_name || user?.email}
          </p>
          <p className="text-xs text-sidebar-foreground opacity-70 truncate">
            {user?.email}
          </p>
        </div>
        <Button
          variant="ghost"
          className="w-full justify-start text-sidebar-foreground hover:bg-sidebar-accent touch-manipulation active:scale-95"
          onClick={handleLogout}
        >
          <LogOut className="w-4 h-4 mr-3" />
          Logout
        </Button>
      </div>
    </>
  );

  return (
    <div className="min-h-screen bg-gradient-subtle flex flex-col md:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex w-64 bg-sidebar border-r border-sidebar-border shadow-medium flex-col">
        <NavigationContent />
      </aside>

      {/* Mobile Layout */}
      <div className="md:hidden fixed top-0 left-0 right-0 z-50 bg-sidebar border-b border-sidebar-border shadow-medium">
        {/* Mobile Header */}
        <div className="flex items-center justify-between p-4">
          <div className="flex items-center gap-3">
            <Sheet open={mobileMenuOpen} onOpenChange={setMobileMenuOpen}>
              <SheetTrigger asChild>
                <Button variant="ghost" size="icon" className="touch-manipulation active:scale-95">
                  <Menu className="w-5 h-5" />
                </Button>
              </SheetTrigger>
              <SheetContent side="left" className="w-72 p-0 bg-sidebar">
                <div className="h-full flex flex-col">
                  <NavigationContent />
                </div>
              </SheetContent>
            </Sheet>
            
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-sidebar-primary flex items-center justify-center">
                <GraduationCap className="w-5 h-5 text-sidebar-primary-foreground" />
              </div>
              <h1 className="text-base font-bold text-sidebar-foreground">{instituteName}</h1>
            </div>
          </div>
          
          {!isOnline && (
            <Badge variant="outline" className="border-orange-500 text-orange-500">
              <WifiOff className="w-3 h-3 mr-1" />
              Offline
            </Badge>
          )}
        </div>
      </div>

      {/* Main Content */}
      <main className="flex-1 overflow-auto pt-16 md:pt-0 pb-20 md:pb-0">
        <div className="container mx-auto p-4 md:p-8">
          {children}
        </div>
      </main>

      {/* Mobile Bottom Navigation */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 z-50 bg-sidebar border-t border-sidebar-border shadow-elegant">
        <div className="grid grid-cols-4 gap-1 p-2">
          {mobileQuickActions.map((action) => {
            const Icon = action.icon;
            const isActive = isActivePath(action.path);
            return (
              <button
                key={action.key}
                onClick={() => navigate(action.path)}
                className={`flex flex-col items-center justify-center gap-1 p-3 rounded-lg transition-smooth touch-manipulation active:scale-95 ${
                  isActive
                    ? 'bg-sidebar-primary text-sidebar-primary-foreground'
                    : 'text-sidebar-foreground hover:bg-sidebar-accent'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="text-xs font-medium">{action.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
};

export default DashboardLayout;
