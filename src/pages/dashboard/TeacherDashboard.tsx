import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { User } from "@supabase/supabase-js";
import DashboardLayout from "@/components/dashboard/DashboardLayout";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Users, Calendar, FileText, BarChart3, TrendingUp } from "lucide-react";
import { Button } from "@/components/ui/button";

const TeacherDashboard = () => {
  const navigate = useNavigate();
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const checkAuth = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      
      if (!session) {
        navigate("/auth?role=teacher");
        return;
      }
      
      setUser(session.user);
      setIsLoading(false);
    };

    checkAuth();

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (!session) {
        navigate("/auth?role=teacher");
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
      title: "Total Classes",
      value: "8",
      icon: Users,
      description: "Active classes",
      color: "from-blue-500 to-indigo-600",
    },
    {
      title: "Total Students",
      value: "156",
      icon: Users,
      description: "Enrolled students",
      color: "from-purple-500 to-pink-600",
    },
    {
      title: "Pending Grading",
      value: "23",
      icon: FileText,
      description: "Assignments to review",
      color: "from-orange-500 to-red-600",
    },
    {
      title: "Classes Today",
      value: "4",
      icon: Calendar,
      description: "Scheduled for today",
      color: "from-green-500 to-teal-600",
    },
  ];

  return (
    <DashboardLayout role="teacher" user={user}>
      <div className="space-y-6">
        <div>
          <h2 className="text-3xl font-bold text-foreground">Welcome back, {user?.user_metadata?.full_name || "Teacher"}!</h2>
          <p className="text-muted-foreground mt-1">Here's an overview of your teaching activities</p>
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
              <CardTitle>Today's Schedule</CardTitle>
              <CardDescription>Your classes for today</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                {[
                  { name: "Mathematics - Grade 10", time: "9:00 AM - 10:00 AM" },
                  { name: "Physics - Grade 11", time: "11:00 AM - 12:00 PM" },
                  { name: "Mathematics - Grade 12", time: "2:00 PM - 3:00 PM" },
                ].map((classItem) => (
                  <div key={classItem.name} className="flex items-center justify-between p-3 rounded-lg bg-muted hover:bg-secondary transition-base cursor-pointer">
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded bg-gradient-primary flex items-center justify-center">
                        <Calendar className="w-4 h-4 text-white" />
                      </div>
                      <span className="font-medium text-foreground">{classItem.name}</span>
                    </div>
                    <span className="text-sm text-muted-foreground">{classItem.time}</span>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>

          <Card className="shadow-soft">
            <CardHeader>
              <CardTitle>Recent Activity</CardTitle>
              <CardDescription>Latest classroom updates</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                {[
                  { activity: "15 new assignments submitted", time: "2 hours ago" },
                  { activity: "Grade 11 Physics quiz graded", time: "5 hours ago" },
                  { activity: "New announcement posted", time: "1 day ago" },
                ].map((item) => (
                  <div key={item.activity} className="flex items-center justify-between p-3 rounded-lg bg-muted hover:bg-secondary transition-base cursor-pointer">
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded bg-gradient-to-br from-green-500 to-teal-600 flex items-center justify-center">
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

          <Card className="shadow-soft">
            <CardHeader>
              <CardTitle>Class Analytics</CardTitle>
              <CardDescription>Performance insights and reports</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                <p className="text-sm text-muted-foreground">
                  View comprehensive analytics including grade distribution, subject performance, and top performers.
                </p>
                <Button 
                  onClick={() => navigate("/teacher/class-analytics")} 
                  className="w-full"
                >
                  <TrendingUp className="w-4 h-4 mr-2" />
                  View Class Analytics
                </Button>
              </div>
            </CardContent>
          </Card>

          <Card className="shadow-soft">
            <CardHeader>
              <CardTitle>Assignment Management</CardTitle>
              <CardDescription>Create and track homework</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                <p className="text-sm text-muted-foreground">
                  Create assignments, track submissions, and manage homework for your classes.
                </p>
                <Button 
                  onClick={() => navigate("/teacher/assignments")} 
                  className="w-full"
                >
                  <FileText className="w-4 h-4 mr-2" />
                  Manage Assignments
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </DashboardLayout>
  );
};

export default TeacherDashboard;
