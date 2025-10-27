import { ReactNode, useEffect, useState } from "react";
import { User } from "@supabase/supabase-js";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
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
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";

interface DashboardLayoutProps {
  children: ReactNode;
  role: "student" | "teacher" | "parent" | "admin";
  user: User | null;
}

const DashboardLayout = ({ children, role, user }: DashboardLayoutProps) => {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [instituteName, setInstituteName] = useState("EduManage");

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
  }, []);

  const handleLogout = async () => {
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
          { icon: BookOpen, label: "My Courses", path: `/dashboard/${role}/courses` },
          { icon: FileText, label: "Assignments", path: `/dashboard/${role}/assignments` },
          { icon: Calendar, label: "Schedule", path: `/dashboard/${role}/schedule` },
          { icon: Award, label: "Grades", path: `/dashboard/${role}/grades` },
          { icon: UserCircle, label: "My Profile", path: `/profile/student` },
        ];
      case "teacher":
        return [
          ...baseNav,
          { icon: Users, label: "My Classes", path: `/dashboard/${role}/classes` },
          { icon: FileText, label: "Assignments", path: `/dashboard/${role}/assignments` },
          { icon: BarChart3, label: "Analytics", path: `/dashboard/${role}/analytics` },
          { icon: Calendar, label: "Schedule", path: `/dashboard/${role}/schedule` },
          { icon: UserCircle, label: "My Profile", path: `/profile/teacher` },
        ];
      case "parent":
        return [
          ...baseNav,
          { icon: Users, label: "Children", path: `/dashboard/${role}/children` },
          { icon: BarChart3, label: "Progress", path: `/dashboard/${role}/progress` },
          { icon: Calendar, label: "Attendance", path: `/dashboard/${role}/attendance` },
        ];
      case "admin":
        return [
          ...baseNav,
          { icon: Users, label: "User Management", path: `/admin/users` },
          { icon: UserCog, label: "Student Management", path: `/admin/students` },
          { icon: DollarSign, label: "Fee Management", path: `/admin/fees` },
          { icon: ClipboardCheck, label: "Attendance", path: `/admin/attendance` },
          { icon: BookOpen, label: "Courses", path: `/dashboard/${role}/courses` },
          { icon: BarChart3, label: "Reports", path: `/dashboard/${role}/reports` },
          { icon: Settings, label: "Settings", path: `/dashboard/${role}/settings` },
        ];
      default:
        return baseNav;
    }
  };

  const navigation = getRoleNavigation();

  return (
    <div className="min-h-screen bg-gradient-subtle flex">
      {/* Sidebar */}
      <aside className="w-64 bg-sidebar border-r border-sidebar-border shadow-medium flex flex-col">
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
        <nav className="flex-1 p-4 space-y-2">
          {navigation.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.path}
                onClick={() => navigate(item.path)}
                className="w-full flex items-center gap-3 px-4 py-3 rounded-lg text-sidebar-foreground hover:bg-sidebar-accent transition-base"
              >
                <Icon className="w-5 h-5" />
                <span className="font-medium">{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* User Section */}
        <div className="p-4 border-t border-sidebar-border space-y-2">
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
            className="w-full justify-start text-sidebar-foreground hover:bg-sidebar-accent"
            onClick={handleLogout}
          >
            <LogOut className="w-4 h-4 mr-3" />
            Logout
          </Button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 overflow-auto">
        <div className="container mx-auto p-8">
          {children}
        </div>
      </main>
    </div>
  );
};

export default DashboardLayout;
