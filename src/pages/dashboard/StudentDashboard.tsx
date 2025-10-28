import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { User } from "@supabase/supabase-js";
import DashboardLayout from "@/components/dashboard/DashboardLayout";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { BookOpen, Calendar, FileText, Award, TrendingUp } from "lucide-react";
import { Button } from "@/components/ui/button";

const StudentDashboard = () => {
  const navigate = useNavigate();
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const checkAuth = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      
      if (!session) {
        navigate("/auth?role=student");
        return;
      }
      
      setUser(session.user);
      setIsLoading(false);
    };

    checkAuth();

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (!session) {
        navigate("/auth?role=student");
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
      title: "Active Courses",
      value: "5",
      icon: BookOpen,
      description: "Currently enrolled",
      color: "from-blue-500 to-indigo-600",
    },
    {
      title: "Upcoming Classes",
      value: "12",
      icon: Calendar,
      description: "This week",
      color: "from-purple-500 to-pink-600",
    },
    {
      title: "Assignments",
      value: "8",
      icon: FileText,
      description: "Pending submission",
      color: "from-orange-500 to-red-600",
    },
    {
      title: "Average Score",
      value: "85%",
      icon: Award,
      description: "Last semester",
      color: "from-green-500 to-teal-600",
      action: () => navigate("/student/performance"),
    },
  ];

  return (
    <DashboardLayout role="student" user={user}>
      <div className="space-y-6">
        <div>
          <h2 className="text-3xl font-bold text-foreground">Welcome back, {user?.user_metadata?.full_name || "Student"}!</h2>
          <p className="text-muted-foreground mt-1">Here's an overview of your academic progress</p>
        </div>

        <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6">
          {stats.map((stat) => {
            const Icon = stat.icon;
            return (
              <Card 
                key={stat.title} 
                className="shadow-soft hover:shadow-medium transition-smooth cursor-pointer"
                onClick={stat.action}
              >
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
              <CardTitle>Recent Courses</CardTitle>
              <CardDescription>Your active learning paths</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                {["Mathematics", "Physics", "Chemistry"].map((course) => (
                  <div key={course} className="flex items-center justify-between p-3 rounded-lg bg-muted hover:bg-secondary transition-base cursor-pointer">
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded bg-gradient-primary flex items-center justify-center">
                        <BookOpen className="w-4 h-4 text-white" />
                      </div>
                      <span className="font-medium text-foreground">{course}</span>
                    </div>
                    <span className="text-sm text-muted-foreground">In Progress</span>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>

          <Card className="shadow-soft">
            <CardHeader>
              <CardTitle>Upcoming Assignments</CardTitle>
              <CardDescription>Due this week</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                {[
                  { name: "Math Problem Set 5", due: "Due in 2 days" },
                  { name: "Physics Lab Report", due: "Due in 4 days" },
                  { name: "Chemistry Quiz", due: "Due in 5 days" },
                ].map((assignment) => (
                  <div key={assignment.name} className="flex items-center justify-between p-3 rounded-lg bg-muted hover:bg-secondary transition-base cursor-pointer">
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded bg-gradient-to-br from-orange-500 to-red-600 flex items-center justify-center">
                        <FileText className="w-4 h-4 text-white" />
                      </div>
                      <span className="font-medium text-foreground">{assignment.name}</span>
                    </div>
                    <span className="text-sm text-accent">{assignment.due}</span>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>

          <Card className="shadow-soft">
            <CardHeader>
              <CardTitle>Performance Analytics</CardTitle>
              <CardDescription>Track your academic progress</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                <p className="text-sm text-muted-foreground">
                  View detailed analytics of your performance including subject-wise analysis, trends, and areas for improvement.
                </p>
                <Button 
                  onClick={() => navigate("/student/performance")} 
                  className="w-full"
                >
                  <TrendingUp className="w-4 h-4 mr-2" />
                  View Performance Analytics
                </Button>
              </div>
            </CardContent>
          </Card>

          <Card className="shadow-soft">
            <CardHeader>
              <CardTitle>My Assignments</CardTitle>
              <CardDescription>View and submit homework</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                <p className="text-sm text-muted-foreground">
                  View all your pending and submitted assignments, track due dates, and submit your work.
                </p>
                <Button 
                  onClick={() => navigate("/student/assignments")} 
                  className="w-full"
                >
                  <FileText className="w-4 h-4 mr-2" />
                  View Assignments
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </DashboardLayout>
  );
};

export default StudentDashboard;
