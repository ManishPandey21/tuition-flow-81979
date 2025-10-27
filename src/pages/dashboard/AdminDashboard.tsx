import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { User } from "@supabase/supabase-js";
import DashboardLayout from "@/components/dashboard/DashboardLayout";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Users, BookOpen, GraduationCap, BarChart3 } from "lucide-react";

const AdminDashboard = () => {
  const navigate = useNavigate();
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const checkAuth = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      
      if (!session) {
        navigate("/auth?role=admin");
        return;
      }
      
      setUser(session.user);
      setIsLoading(false);
    };

    checkAuth();

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (!session) {
        navigate("/auth?role=admin");
      } else {
        setUser(session.user);
      }
    });

    return () => subscription.unsubscribe();
  }, [navigate]);

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin w-8 h-8 border-4 border-primary border-t-transparent rounded-full"></div>
      </div>
    );
  }

  const stats = [
    {
      title: "Total Students",
      value: "542",
      icon: GraduationCap,
      description: "Active enrollments",
      color: "from-blue-500 to-indigo-600",
    },
    {
      title: "Total Teachers",
      value: "45",
      icon: Users,
      description: "Teaching staff",
      color: "from-purple-500 to-pink-600",
    },
    {
      title: "Active Courses",
      value: "28",
      icon: BookOpen,
      description: "Running this semester",
      color: "from-green-500 to-teal-600",
    },
    {
      title: "Revenue",
      value: "$124K",
      icon: BarChart3,
      description: "This month",
      color: "from-orange-500 to-red-600",
    },
  ];

  return (
    <DashboardLayout role="admin" user={user}>
      <div className="space-y-6">
        <div>
          <h2 className="text-3xl font-bold text-foreground">Admin Dashboard</h2>
          <p className="text-muted-foreground mt-1">System overview and management</p>
        </div>

        <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6">
          {stats.map((stat) => {
            const Icon = stat.icon;
            return (
              <Card key={stat.title} className="shadow-soft hover:shadow-medium transition-smooth">
                <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
                  <CardTitle className="text-sm font-medium text-muted-foreground">
                    {stat.title}
                  </CardTitle>
                  <div className={`w-10 h-10 rounded-lg bg-gradient-to-br ${stat.color} flex items-center justify-center`}>
                    <Icon className="w-5 h-5 text-white" />
                  </div>
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold text-foreground">{stat.value}</div>
                  <p className="text-xs text-muted-foreground mt-1">{stat.description}</p>
                </CardContent>
              </Card>
            );
          })}
        </div>

        <div className="grid md:grid-cols-2 gap-6">
          <Card className="shadow-soft">
            <CardHeader>
              <CardTitle>Recent Enrollments</CardTitle>
              <CardDescription>Latest student registrations</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                {[
                  { name: "Emma Wilson", course: "Mathematics", date: "Today" },
                  { name: "James Brown", course: "Physics", date: "Yesterday" },
                  { name: "Olivia Davis", course: "Chemistry", date: "2 days ago" },
                ].map((enrollment) => (
                  <div key={enrollment.name} className="flex items-center justify-between p-3 rounded-lg bg-muted hover:bg-secondary transition-base cursor-pointer">
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded bg-gradient-primary flex items-center justify-center">
                        <GraduationCap className="w-4 h-4 text-white" />
                      </div>
                      <div>
                        <p className="font-medium text-foreground">{enrollment.name}</p>
                        <p className="text-sm text-muted-foreground">{enrollment.course}</p>
                      </div>
                    </div>
                    <span className="text-sm text-muted-foreground">{enrollment.date}</span>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>

          <Card className="shadow-soft">
            <CardHeader>
              <CardTitle>System Activity</CardTitle>
              <CardDescription>Recent system events</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                {[
                  { activity: "New course 'Advanced Calculus' created", time: "1 hour ago" },
                  { activity: "5 new teachers onboarded", time: "3 hours ago" },
                  { activity: "Monthly report generated", time: "5 hours ago" },
                ].map((item) => (
                  <div key={item.activity} className="flex items-center justify-between p-3 rounded-lg bg-muted hover:bg-secondary transition-base cursor-pointer">
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded bg-gradient-to-br from-orange-500 to-red-600 flex items-center justify-center">
                        <BarChart3 className="w-4 h-4 text-white" />
                      </div>
                      <span className="font-medium text-foreground">{item.activity}</span>
                    </div>
                    <span className="text-sm text-accent">{item.time}</span>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </DashboardLayout>
  );
};

export default AdminDashboard;
