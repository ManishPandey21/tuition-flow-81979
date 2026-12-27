import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Skeleton } from "@/components/ui/skeleton";
import DashboardLayout from "@/components/dashboard/DashboardLayout";
import { useToast } from "@/hooks/use-toast";
import { ensureUserRole } from "@/lib/auth/ensureUserRole";
import { User, Bell, Mail, MessageSquare, Save } from "lucide-react";
import { z } from "zod";

const contactSchema = z.object({
  full_name: z.string().trim().min(2).max(100),
  email: z.string().trim().email().max(255),
  phone: z.string().trim().max(25).refine(value => !value || /^(?:\+?[1-9]\d{9,14})$/.test(value.replace(/[\s()-]/g, "")), "Enter a valid phone number"),
  whatsapp_number: z.string().trim().max(25).refine(value => !value || /^(?:\+?[1-9]\d{9,14})$/.test(value.replace(/[\s()-]/g, "")), "Enter a valid WhatsApp number"),
});

export default function ParentProfile() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [user, setUser] = useState<any>(null);
  const [parentData, setParentData] = useState<any>(null);
  const [formData, setFormData] = useState({
    full_name: "",
    email: "",
    phone: "",
    whatsapp_number: "",
  });
  const [notifications, setNotifications] = useState({
    attendance_alerts: true,
    fee_reminders: true,
    assignment_updates: true,
    announcement_alerts: true,
    report_card_notifications: true,
  });

  useEffect(() => {
    checkAuth();
  }, []);

  const checkAuth = async () => {
    try {
      const { data: { session }, error: sessionError } = await supabase.auth.getSession();
      if (sessionError) throw sessionError;
      
      if (!session) {
        navigate("/auth");
        return;
      }

      await ensureUserRole(session.user, "parent");
      setUser(session.user);
      await fetchParentProfile(session.user.id);
    } catch (err: any) {
      setError(err.message || "Failed to load profile");
      setLoading(false);
    }
  };

  const fetchParentProfile = async (userId: string) => {
    try {
      const { data, error } = await supabase
        .from("parents")
        .select(`
          *,
          students:students!parents_student_id_fkey (
            full_name,
            grade
          )
        `)
        .eq("user_id", userId)
        .order("created_at")
        .limit(1)
        .maybeSingle();

      if (error) throw error;

      if (data) {
        setParentData(data);
        setFormData({
          full_name: data.full_name || "",
          email: data.email || "",
          phone: data.phone || "",
          whatsapp_number: data.whatsapp_number || "",
        });
      }
    } catch (err: any) {
      setError(err.message || "Failed to fetch profile");
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async () => {
    setSaving(true);
    setError(null);

    try {
      if (!user) throw new Error("Please sign in again");
      const validated = contactSchema.parse(formData);
      const { error } = await supabase
        .from("parents")
        .update({
          full_name: validated.full_name,
          email: validated.email,
          phone: validated.phone,
          whatsapp_number: validated.whatsapp_number,
          updated_at: new Date().toISOString(),
        })
        .eq("user_id", user.id);

      if (error) throw error;

      toast({
        title: "Success",
        description: "Profile updated successfully",
      });

      await fetchParentProfile(user.id);
    } catch (err: any) {
      setError(err instanceof z.ZodError ? err.issues[0]?.message || "Check your contact details" : err.message || "Failed to update profile");
      toast({
        title: "Error",
        description: "Failed to update profile",
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <DashboardLayout role="parent" user={user}>
        <Skeleton className="h-10 w-48 mb-6" />
        <div className="space-y-6">
          <Skeleton className="h-64 w-full" />
          <Skeleton className="h-64 w-full" />
        </div>
      </DashboardLayout>
    );
  }

  if (error && !parentData) {
    return (
      <DashboardLayout role="parent" user={user}>
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout role="parent" user={user}>
      <div className="mb-6">
        <h1 className="text-3xl font-bold">Profile Settings</h1>
        <p className="text-muted-foreground">Manage your contact information and notification preferences</p>
      </div>

      {error && (
        <Alert variant="destructive" className="mb-6">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      <div className="grid gap-6">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <User className="h-5 w-5" />
              Personal Information
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="full_name">Full Name</Label>
              <Input
                id="full_name"
                value={formData.full_name}
                onChange={(e) => setFormData({ ...formData, full_name: e.target.value })}
                placeholder="Enter your full name"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="email">Email Address</Label>
              <Input
                id="email"
                type="email"
                value={formData.email}
                onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                placeholder="your.email@example.com"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="phone">Phone Number</Label>
              <Input
                id="phone"
                type="tel"
                value={formData.phone}
                onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                placeholder="+91 98765 43210"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="whatsapp">WhatsApp Number</Label>
              <Input
                id="whatsapp"
                type="tel"
                value={formData.whatsapp_number}
                onChange={(e) => setFormData({ ...formData, whatsapp_number: e.target.value })}
                placeholder="+91 98765 43210"
              />
            </div>

            {parentData?.students && (
              <div className="pt-4 border-t">
                <Label className="text-sm text-muted-foreground">Child Information</Label>
                <div className="mt-2 p-3 bg-muted rounded-lg">
                  <p className="font-medium">{parentData.students.full_name}</p>
                  <p className="text-sm text-muted-foreground">Grade: {parentData.students.grade}</p>
                </div>
              </div>
            )}

            <Button onClick={handleSave} disabled={saving} className="w-full">
              <Save className="h-4 w-4 mr-2" />
              {saving ? "Saving..." : "Save Changes"}
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Bell className="h-5 w-5" />
              Notification Preferences
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center justify-between">
              <div className="space-y-0.5">
                <Label>Attendance Alerts</Label>
                <p className="text-sm text-muted-foreground">Get notified about attendance issues</p>
              </div>
              <Switch
                aria-label="Attendance Alerts"
                checked={notifications.attendance_alerts}
                onCheckedChange={(checked) =>
                  setNotifications({ ...notifications, attendance_alerts: checked })
                }
              />
            </div>

            <div className="flex items-center justify-between">
              <div className="space-y-0.5">
                <Label>Fee Reminders</Label>
                <p className="text-sm text-muted-foreground">Receive reminders about pending fees</p>
              </div>
              <Switch
                aria-label="Fee Reminders"
                checked={notifications.fee_reminders}
                onCheckedChange={(checked) =>
                  setNotifications({ ...notifications, fee_reminders: checked })
                }
              />
            </div>

            <div className="flex items-center justify-between">
              <div className="space-y-0.5">
                <Label>Assignment Updates</Label>
                <p className="text-sm text-muted-foreground">Get updates on homework and assignments</p>
              </div>
              <Switch
                aria-label="Assignment Updates"
                checked={notifications.assignment_updates}
                onCheckedChange={(checked) =>
                  setNotifications({ ...notifications, assignment_updates: checked })
                }
              />
            </div>

            <div className="flex items-center justify-between">
              <div className="space-y-0.5">
                <Label>Announcement Alerts</Label>
                <p className="text-sm text-muted-foreground">Receive school announcements</p>
              </div>
              <Switch
                aria-label="Announcement Alerts"
                checked={notifications.announcement_alerts}
                onCheckedChange={(checked) =>
                  setNotifications({ ...notifications, announcement_alerts: checked })
                }
              />
            </div>

            <div className="flex items-center justify-between">
              <div className="space-y-0.5">
                <Label>Report Card Notifications</Label>
                <p className="text-sm text-muted-foreground">Get notified when report cards are available</p>
              </div>
              <Switch
                aria-label="Report Card Notifications"
                checked={notifications.report_card_notifications}
                onCheckedChange={(checked) =>
                  setNotifications({ ...notifications, report_card_notifications: checked })
                }
              />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <MessageSquare className="h-5 w-5" />
              Communication
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <p className="text-sm text-muted-foreground">
              Stay connected with your child's teachers and school administration
            </p>
            <Button
              variant="outline"
              className="w-full"
              onClick={() => navigate("/messages")}
            >
              <Mail className="h-4 w-4 mr-2" />
              Go to Messages
            </Button>
          </CardContent>
        </Card>
      </div>
    </DashboardLayout>
  );
}
