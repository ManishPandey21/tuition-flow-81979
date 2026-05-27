import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { GraduationCap, Users, UserCircle, Shield } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import { useBrandingSettings } from "@/hooks/useBrandingSettings";

const Landing = () => {
  const navigate = useNavigate();
  const { data: branding } = useBrandingSettings();

  const roles = [
    {
      id: "student",
      title: "Student",
      description: "Access courses, assignments, and track your progress",
      icon: GraduationCap,
      color: "from-blue-500 to-indigo-600",
    },
    {
      id: "teacher",
      title: "Teacher",
      description: "Manage classes, create assignments, and monitor student performance",
      icon: Users,
      color: "from-purple-500 to-pink-600",
    },
    {
      id: "parent",
      title: "Parent",
      description: "Monitor your child's academic progress and attendance",
      icon: UserCircle,
      color: "from-green-500 to-teal-600",
    },
    {
      id: "admin",
      title: "Admin",
      description: "Full system access to manage users, courses, and settings",
      icon: Shield,
      color: "from-orange-500 to-red-600",
    },
  ];

  return (
    <div className="min-h-screen bg-gradient-subtle">
      <Helmet>
        <title>Locus Learning Centre — Tuition Management System</title>
        <meta name="description" content="Locus Learning Centre's all-in-one tuition management platform for students, parents, teachers, and administrators — attendance, fees, tests, and reports." />
        <link rel="canonical" href="https://locuslearningcentre.com/" />
        <meta property="og:title" content="Locus Learning Centre — Tuition Management System" />
        <meta property="og:description" content="All-in-one tuition management platform for students, parents, teachers, and administrators." />
        <meta property="og:url" content="https://locuslearningcentre.com/" />
        <meta property="og:type" content="website" />
      </Helmet>
      {/* Header */}
      <header className="border-b bg-card shadow-soft">
        <div className="container mx-auto px-4 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <img 
              src={branding?.logoDarkUrl || "/images/logo-dark.jpg"} 
              alt={branding?.instituteName || "Institute"} 
              className="w-10 h-10 rounded-lg object-contain"
            />
            <div>
              <h1 className="text-xl font-bold text-foreground">{branding?.instituteName || "Locus Learning Centre"}</h1>
              <p className="text-xs text-muted-foreground">Tuition Management System</p>
            </div>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => navigate("/student-signup")}>
              Student Sign Up
            </Button>
            <Button onClick={() => navigate("/auth")} variant="secondary">
              Sign In
            </Button>
          </div>
        </div>
      </header>

      <main>
      {/* Hero Section */}
      <section className="container mx-auto px-4 py-16 text-center">
        <div className="max-w-3xl mx-auto space-y-6">
          {/* Promotional Video */}
          {branding?.promoVideoUrl && (
            <div className="mb-6 rounded-lg overflow-hidden shadow-md max-w-xs mx-auto">
              <video
                src={branding.promoVideoUrl}
                autoPlay
                muted
                loop
                playsInline
                className="w-full"
              />
            </div>
          )}
          <h2 className="text-5xl font-bold text-blue-500">
            Welcome to {branding?.instituteName || "Locus Learning Centre"}
          </h2>
          <p className="text-xl text-muted-foreground">
            A comprehensive tuition management platform for students, teachers, parents, and administrators
          </p>
        </div>
      </section>

      {/* Role Selection Cards */}
      <section className="container mx-auto px-4 py-8 pb-16">
        <div className="max-w-5xl mx-auto">
          <h3 className="text-2xl font-semibold text-center mb-8 text-foreground">
            Choose Your Role
          </h3>
          <div className="grid md:grid-cols-2 gap-6">
            {roles.map((role) => {
              const Icon = role.icon;
              return (
                <Card
                  key={role.id}
                  className="p-6 hover:shadow-large transition-smooth cursor-pointer group"
                  onClick={() => navigate(`/auth?role=${role.id}`)}
                >
                  <div className="flex items-start gap-4">
                    <div className={`w-14 h-14 rounded-xl bg-gradient-to-br ${role.color} flex items-center justify-center flex-shrink-0 group-hover:scale-110 transition-smooth`}>
                      <Icon className="w-7 h-7 text-white" />
                    </div>
                    <div className="flex-1">
                      <h4 className="text-xl font-semibold mb-2 text-foreground group-hover:text-primary transition-base">
                        {role.title}
                      </h4>
                      <p className="text-muted-foreground text-sm leading-relaxed">
                        {role.description}
                      </p>
                      <Button
                        variant="ghost"
                        className="mt-4 group-hover:bg-secondary transition-base"
                        size="sm"
                      >
                        Continue as {role.title}
                      </Button>
                    </div>
                  </div>
                </Card>
              );
            })}
          </div>
        </div>
      </section>
      </main>

      {/* Footer */}
      <footer className="border-t bg-card mt-16">
        <div className="container mx-auto px-4 py-6 text-center text-sm text-muted-foreground">
          <p>&copy; 2025 {branding?.instituteName || "Locus Learning Centre"}. All rights reserved.</p>
        </div>
      </footer>
    </div>
  );
};

export default Landing;
