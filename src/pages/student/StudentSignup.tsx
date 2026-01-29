import { ArrowLeft } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { StudentSignupForm } from "@/components/student/StudentSignupForm";
import { useBrandingSettings } from "@/hooks/useBrandingSettings";

const StudentSignupPage = () => {
  const navigate = useNavigate();
  const { data: branding } = useBrandingSettings();

  return (
    <div className="min-h-screen bg-gradient-subtle">
      <header className="border-b bg-card">
        <div className="container mx-auto px-4 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <img 
              src={branding?.logoDarkUrl || "/images/logo-dark.jpg"} 
              alt={branding?.instituteName || "Institute"} 
              className="w-10 h-10 rounded-lg object-contain"
            />
            <div>
              <p className="text-sm font-semibold text-foreground">Student Self-Registration</p>
              <p className="text-xs text-muted-foreground">Submit details for admin approval</p>
            </div>
          </div>
          <Button variant="ghost" onClick={() => navigate("/")}>
            <ArrowLeft className="h-4 w-4 mr-2" /> Back to Home
          </Button>
        </div>
      </header>

      <main className="container mx-auto px-4 py-10">
        <div className="max-w-6xl mx-auto space-y-6">
          <Card className="p-4 bg-primary/5 border-primary/20 text-sm text-primary-foreground">
            <p className="text-primary font-semibold">Registration requires admin approval before login is enabled.</p>
            <p className="text-muted-foreground text-xs">Provide accurate information to avoid delays. You will receive email updates after submission.</p>
          </Card>
          <StudentSignupForm />
        </div>
      </main>
    </div>
  );
};

export default StudentSignupPage;
