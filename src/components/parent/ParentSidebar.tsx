import { NavLink, useLocation } from "react-router-dom";
import {
  Home,
  IndianRupee,
  Calendar,
  TrendingUp,
  BookOpen,
  CalendarDays,
  FileText,
  User,
  MessageSquare,
  Bell,
} from "lucide-react";
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@/components/ui/sidebar";

const items = [
  { title: "Dashboard", url: "/dashboard/parent", icon: Home },
  { title: "Messages", url: "/messages", icon: MessageSquare },
  { title: "Announcements", url: "/announcements", icon: Bell },
  { title: "Fees", url: "/parent/fees", icon: IndianRupee },
  { title: "Attendance", url: "/parent/attendance", icon: Calendar },
  { title: "Performance", url: "/parent/performance", icon: TrendingUp },
  { title: "Homework", url: "/parent/homework", icon: BookOpen },
  { title: "School Calendar", url: "/parent/calendar", icon: CalendarDays },
  { title: "Report Cards", url: "/parent/reports", icon: FileText },
  { title: "Profile", url: "/profile/parent", icon: User },
];

export function ParentSidebar() {
  const { state } = useSidebar();
  const location = useLocation();
  const currentPath = location.pathname;

  const getNavCls = (path: string) =>
    currentPath === path
      ? "bg-primary/10 text-primary font-medium"
      : "hover:bg-accent";

  return (
    <Sidebar className={state === "collapsed" ? "w-14" : "w-60"} collapsible="icon">
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel>Parent Portal</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {items.map((item) => (
                <SidebarMenuItem key={item.title}>
                  <SidebarMenuButton asChild>
                    <NavLink to={item.url} end className={getNavCls(item.url)}>
                      <item.icon className="h-4 w-4" />
                      {state !== "collapsed" && <span>{item.title}</span>}
                    </NavLink>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
    </Sidebar>
  );
}
