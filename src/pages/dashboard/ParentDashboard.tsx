import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { User } from "@supabase/supabase-js";
import DashboardLayout from "@/components/dashboard/DashboardLayout";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Users, Calendar, Award, TrendingUp } from "lucide-react";

const ParentDashboard = () => {
  const navigate = useNavigate();
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const checkAuth = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      
      if (!session) {
        navigate("/auth?role=parent");
        return;
      }
      
      setUser(session.user);
      setIsLoading(false);
    };

    checkAuth();

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (!session) {
        navigate("/auth?role=parent");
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
      title: "Children",
      value: "2",
      icon: Users,
      description: "Registered students",
      color: "from-blue-500 to-indigo-600",
    },
    {
      title: "Attendance",
      value: "94%",
      icon: Calendar,
      description: "This month",
      color: "from-purple-500 to-pink-600",
    },
    {
      title: "Average Grade",
      value: "87%",
      icon: Award,
      description: "Combined average",
      color: "from-green-500 to-teal-600",
    },
    {
      title: "Progress",
      value: "+5%",
      icon: TrendingUp,
      description: "vs last month",
      color: "from-orange-500 to-red-600",
    },
  ];

  return (
    <DashboardLayout role="parent" user={user}>
      <div className="space-y-6">
        <div>
          <h2 className="text-3xl font-bold text-foreground">Welcome back, {user?.user_metadata?.full_name || "Parent"}!</h2>
          <p className="text-muted-foreground mt-1">Track your children's academic progress</p>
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
              <CardTitle>Children Overview</CardTitle>
              <CardDescription>Academic performance summary</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                {[
                  { name: "Sarah Johnson", grade: "Grade 10", average: "92%" },
                  { name: "Michael Johnson", grade: "Grade 8", average: "82%" },
                ].map((child) => (
                  <div key={child.name} className="flex items-center justify-between p-3 rounded-lg bg-muted hover:bg-secondary transition-base cursor-pointer">
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded bg-gradient-primary flex items-center justify-center">
                        <Users className="w-4 h-4 text-white" />
                      </div>
                      <div>
                        <p className="font-medium text-foreground">{child.name}</p>
                        <p className="text-sm text-muted-foreground">{child.grade}</p>
                      </div>
                    </div>
                    <span className="text-sm font-medium text-foreground">{child.average}</span>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>

          <Card className="shadow-soft">
            <CardHeader>
              <CardTitle>Recent Updates</CardTitle>
              <CardDescription>Latest notifications</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                {[
                  { message: "Sarah scored 95% in Math test", time: "2 hours ago" },
                  { message: "Michael's assignment submitted", time: "5 hours ago" },
                  { message: "Parent-teacher meeting scheduled", time: "1 day ago" },
                ].map((update) => (
                  <div key={update.message} className="flex items-center justify-between p-3 rounded-lg bg-muted hover:bg-secondary transition-base cursor-pointer">
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded bg-gradient-to-br from-green-500 to-teal-600 flex items-center justify-center">
                        <Award className="w-4 h-4 text-white" />
                      </div>
                      <span className="font-medium text-foreground">{update.message}</span>
                    </div>
                    <span className="text-sm text-accent">{update.time}</span>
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

export default ParentDashboard;
