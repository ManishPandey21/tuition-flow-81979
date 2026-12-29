import { MIN_PASSWORD_LENGTH, PASSWORD_LENGTH_MESSAGE } from "@/lib/auth/passwordRules";
import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { User } from "@supabase/supabase-js";
import DashboardLayout from "@/components/dashboard/DashboardLayout";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { useToast } from "@/hooks/use-toast";
import { ensureUserRole } from "@/lib/auth/ensureUserRole";
import { Building2, Upload, Lock, Loader2 } from "lucide-react";
import { useForm } from "react-hook-form";
import BrandingUpload from "@/components/admin/settings/BrandingUpload";
import PhoneLoginSettings from "@/components/admin/settings/PhoneLoginSettings";
import WhatsAppSettings from "@/components/admin/settings/WhatsAppSettings";
import AlertEmailSettings from "@/components/admin/settings/AlertEmailSettings";
import AiDraftSettings from "@/components/admin/settings/AiDraftSettings";
import EmailDeliverySettings from "@/components/admin/settings/EmailDeliverySettings";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useSearchParams } from "react-router-dom";
import { isCurrentPassword } from "@/lib/auth/checkPassword";

interface InstituteForm {
  instituteName: string;
  contactPerson: string;
  phoneNumber: string;
  watermarkText: string;
  instituteNameColor: string;
  contactInfoColor: string;
  instituteNameSize: number;
  contactInfoSize: number;
  useLogoInWatermark: boolean;
}

interface PasswordForm {
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
}

interface BrandingSettings {
  logoLightUrl: string;
  logoDarkUrl: string;
  faviconUrl: string;
  promoVideoUrl: string;
}

const Settings = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const selectedTab = ["general", "sms", "whatsapp", "email", "ai"].includes(searchParams.get("tab") || "") ? searchParams.get("tab") || "general" : "general";
  const { toast } = useToast();
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSavingInstitute, setIsSavingInstitute] = useState(false);
  const [isSavingPassword, setIsSavingPassword] = useState(false);
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [currentLogoUrl, setCurrentLogoUrl] = useState<string>("");
  const [logoPreview, setLogoPreview] = useState<string>("");
  const [brandingSettings, setBrandingSettings] = useState<BrandingSettings>({
    logoLightUrl: "",
    logoDarkUrl: "",
    faviconUrl: "",
    promoVideoUrl: "",
  });

  const instituteForm = useForm<InstituteForm>({
    defaultValues: {
      instituteName: "",
      contactPerson: "",
      phoneNumber: "",
      watermarkText: "CONFIDENTIAL",
      instituteNameColor: "#000000",
      contactInfoColor: "#000000",
      instituteNameSize: 22,
      contactInfoSize: 12,
      useLogoInWatermark: false,
    },
  });
  const passwordForm = useForm<PasswordForm>();

  useEffect(() => {
    const checkAuth = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      
      if (!session) {
        navigate("/auth?role=admin");
        return;
      }
      
      await ensureUserRole(session.user, "admin");
      setUser(session.user);
      await fetchSettings();
      setIsLoading(false);
    };

    checkAuth();

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (!session) {
        navigate("/auth?role=admin");
      } else {
        setUser(session.user);
        // Auth operations must run after the auth callback releases its lock.
        setTimeout(() => { void ensureUserRole(session.user, "admin"); }, 0);
      }
    });

    return () => subscription.unsubscribe();
  }, [navigate]);

  const fetchSettings = async () => {
    try {
      const { data, error } = await supabase
        .from("settings")
        .select(
          "institute_name, logo_url, contact_person, phone_number, watermark_text, institute_name_color, contact_info_color, institute_name_font_size, contact_info_font_size, use_logo_in_watermark, logo_light_url, logo_dark_url, favicon_url, promo_video_url"
        )
        .single();
      
      if (error) throw error;
      
      if (data) {
        instituteForm.reset({ 
          instituteName: data.institute_name,
          contactPerson: data.contact_person || "",
          phoneNumber: data.phone_number || "",
          watermarkText: data.watermark_text || "CONFIDENTIAL",
          instituteNameColor: data.institute_name_color || "#000000",
          contactInfoColor: data.contact_info_color || "#000000",
          instituteNameSize: data.institute_name_font_size || 22,
          contactInfoSize: data.contact_info_font_size || 12,
          useLogoInWatermark: data.use_logo_in_watermark ?? false
        });
        setCurrentLogoUrl(data.logo_url || "");
        setBrandingSettings({
          logoLightUrl: data.logo_light_url || "",
          logoDarkUrl: data.logo_dark_url || "",
          faviconUrl: data.favicon_url || "",
          promoVideoUrl: data.promo_video_url || "",
        });
      }
    } catch (error: any) {
      toast({
        title: "Error",
        description: "Failed to load settings",
        variant: "destructive",
      });
    }
  };

  const handleLogoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 2 * 1024 * 1024) {
        toast({
          title: "Error",
          description: "Logo size must be less than 2MB",
          variant: "destructive",
        });
        return;
      }
      setLogoFile(file);
      setLogoPreview(URL.createObjectURL(file));
    }
  };

  const uploadLogo = async () => {
    if (!logoFile) return currentLogoUrl;

    try {
      const fileExt = logoFile.name.split('.').pop();
      const fileName = `logo-${Date.now()}.${fileExt}`;
      const filePath = `${fileName}`;

      const { error: uploadError } = await supabase.storage
        .from('institute-assets')
        .upload(filePath, logoFile, { upsert: true });

      if (uploadError) throw uploadError;

      const { data: { publicUrl } } = supabase.storage
        .from('institute-assets')
        .getPublicUrl(filePath);

      return publicUrl;
    } catch (error: any) {
      toast({
        title: "Error",
        description: "Failed to upload logo",
        variant: "destructive",
      });
      return currentLogoUrl;
    }
  };

  const onSubmitInstitute = async (data: InstituteForm) => {
    setIsSavingInstitute(true);
    try {
      const logoUrl = await uploadLogo();

      const { error } = await supabase
        .from("settings")
        .update({
          institute_name: data.instituteName,
          logo_url: logoUrl,
          contact_person: data.contactPerson,
          phone_number: data.phoneNumber,
          watermark_text: data.watermarkText,
          institute_name_color: data.instituteNameColor,
          contact_info_color: data.contactInfoColor,
          institute_name_font_size: data.instituteNameSize,
          contact_info_font_size: data.contactInfoSize,
          use_logo_in_watermark: data.useLogoInWatermark,
        })
        .eq("id", (await supabase.from("settings").select("id").single()).data?.id);

      if (error) throw error;

      toast({
        title: "Success",
        description: "Institute settings updated successfully",
      });

      await fetchSettings();
      setLogoFile(null);
      setLogoPreview("");
    } catch (error: any) {
      toast({
        title: "Error",
        description: error.message || "Failed to update settings",
        variant: "destructive",
      });
    } finally {
      setIsSavingInstitute(false);
    }
  };

  const onSubmitPassword = async (data: PasswordForm) => {
    if (data.newPassword !== data.confirmPassword) {
      toast({
        title: "Error",
        description: "New passwords do not match",
        variant: "destructive",
      });
      return;
    }

    if (data.newPassword.length < MIN_PASSWORD_LENGTH) {
      toast({
        title: "Error",
        description: PASSWORD_LENGTH_MESSAGE,
        variant: "destructive",
      });
      return;
    }

    setIsSavingPassword(true);
    try {
      if (!(await isCurrentPassword(user!.email!, data.currentPassword))) {
        passwordForm.setError("currentPassword", { message: "Current password is wrong" });
        return;
      }

      const { error } = await supabase.auth.updateUser({
        password: data.newPassword,
      });

      if (error) throw error;

      toast({
        title: "Success",
        description: "Password updated successfully",
      });

      passwordForm.reset({
        currentPassword: "",
        newPassword: "",
        confirmPassword: "",
      });
    } catch (error: any) {
      toast({
        title: "Error",
        description: error.message || "Failed to update password",
        variant: "destructive",
      });
    } finally {
      setIsSavingPassword(false);
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <DashboardLayout role="admin" user={user}>
      <div className="space-y-6 max-w-4xl">
        <div>
          <h1 className="text-3xl font-bold text-foreground">Settings</h1>
          <p className="text-muted-foreground mt-1">Manage institute settings and account preferences</p>
        </div>

        <Tabs value={selectedTab} onValueChange={tab => setSearchParams({ tab })}>
        <TabsList className="grid h-auto w-full grid-cols-2 sm:grid-cols-5">
          <TabsTrigger value="general">General</TabsTrigger>
          <TabsTrigger value="sms">SMS Settings</TabsTrigger>
          <TabsTrigger value="whatsapp">WhatsApp</TabsTrigger>
          <TabsTrigger value="email">Email Settings</TabsTrigger>
          <TabsTrigger value="ai">AI Drafts</TabsTrigger>
        </TabsList>
        <TabsContent value="sms"><PhoneLoginSettings /></TabsContent>
        <TabsContent value="whatsapp"><WhatsAppSettings /></TabsContent>
        <TabsContent value="email"><AlertEmailSettings /><EmailDeliverySettings /></TabsContent>
        <TabsContent value="ai"><AiDraftSettings /></TabsContent>
        <TabsContent value="general" className="space-y-6">
        {/* Branding Assets */}
        <BrandingUpload 
          settings={brandingSettings} 
          onUpdate={fetchSettings} 
        />

        {/* Institute Settings */}
        <Card className="shadow-soft">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Building2 className="w-5 h-5" />
              Institute Information
            </CardTitle>
            <CardDescription>Update your institute name and logo</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={instituteForm.handleSubmit(onSubmitInstitute)} className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="instituteName">Institute Name</Label>
                  <Input
                    id="instituteName"
                    {...instituteForm.register("instituteName", { required: "Institute name is required" })}
                    placeholder="Enter institute name"
                  />
                  {instituteForm.formState.errors.instituteName && (
                    <p className="text-sm text-destructive">{instituteForm.formState.errors.instituteName.message}</p>
                  )}
                </div>

                <div className="space-y-2">
                  <Label htmlFor="contactPerson">Contact Person</Label>
                  <Input
                    id="contactPerson"
                    {...instituteForm.register("contactPerson")}
                    placeholder="Enter contact person name"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="phoneNumber">Phone Number</Label>
                  <Input
                    id="phoneNumber"
                    {...instituteForm.register("phoneNumber")}
                    placeholder="Enter phone number"
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="watermarkText">Watermark Text</Label>
                  <Input
                    id="watermarkText"
                    {...instituteForm.register("watermarkText")}
                    placeholder="e.g., CONFIDENTIAL"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="instituteNameColor">Institute Name Color</Label>
                  <Input
                    id="instituteNameColor"
                    type="color"
                    className="w-24 p-1"
                    {...instituteForm.register("instituteNameColor")}
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="contactInfoColor">Contact Info Color</Label>
                  <Input
                    id="contactInfoColor"
                    type="color"
                    className="w-24 p-1"
                    {...instituteForm.register("contactInfoColor")}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="instituteNameSize">Institute Name Size (pt)</Label>
                  <Input
                    id="instituteNameSize"
                    type="number"
                    min={12}
                    max={40}
                    {...instituteForm.register("instituteNameSize", { valueAsNumber: true })}
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="contactInfoSize">Contact Info Size (pt)</Label>
                  <Input
                    id="contactInfoSize"
                    type="number"
                    min={8}
                    max={30}
                    {...instituteForm.register("contactInfoSize", { valueAsNumber: true })}
                  />
                </div>
              </div>

              <div className="flex items-center space-x-3">
                <Checkbox
                  id="useLogoInWatermark"
                  checked={instituteForm.watch("useLogoInWatermark")}
                  onCheckedChange={(checked) =>
                    instituteForm.setValue("useLogoInWatermark", Boolean(checked))
                  }
                />
                <div className="space-y-1 leading-none">
                  <Label htmlFor="useLogoInWatermark">Use logo inside watermark</Label>
                  <p className="text-sm text-muted-foreground">
                    Overlay the institute logo with watermark text for generated PDFs
                  </p>
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="logo">Institute Logo</Label>
                <div className="flex items-start gap-4">
                  <div className="flex-1">
                    <Input
                      id="logo"
                      type="file"
                      accept="image/*"
                      onChange={handleLogoChange}
                    />
                    <p className="text-xs text-muted-foreground mt-1">
                      Recommended: Square image, max 2MB
                    </p>
                  </div>
                  {(logoPreview || currentLogoUrl) && (
                    <div className="w-20 h-20 rounded-lg border bg-muted flex items-center justify-center overflow-hidden">
                      <img
                        src={logoPreview || currentLogoUrl}
                        alt="Logo preview"
                        className="w-full h-full object-cover"
                      />
                    </div>
                  )}
                </div>
              </div>

              <Button type="submit" disabled={isSavingInstitute}>
                {isSavingInstitute ? (
                  <>
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    Saving...
                  </>
                ) : (
                  <>
                    <Upload className="w-4 h-4 mr-2" />
                    Save Institute Settings
                  </>
                )}
              </Button>
            </form>
          </CardContent>
        </Card>

        {/* Password Change */}
        <Card className="shadow-soft">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Lock className="w-5 h-5" />
              Change Password
            </CardTitle>
            <CardDescription>Update your account password</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={passwordForm.handleSubmit(onSubmitPassword)} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="currentPassword">Current Password</Label>
                <Input
                  id="currentPassword"
                  type="password"
                  {...passwordForm.register("currentPassword", { required: "Enter your current password" })}
                  placeholder="Enter current password"
                />
                {passwordForm.formState.errors.currentPassword && (
                  <p role="alert" className="text-sm text-destructive">{passwordForm.formState.errors.currentPassword.message}</p>
                )}
              </div>

              <div className="space-y-2">
                <Label htmlFor="newPassword">New Password</Label>
                <Input
                  id="newPassword"
                  type="password"
                  {...passwordForm.register("newPassword", { 
                    required: "New password is required",
                    minLength: { value: MIN_PASSWORD_LENGTH, message: PASSWORD_LENGTH_MESSAGE }
                  })}
                  placeholder="Enter new password"
                />
                {passwordForm.formState.errors.newPassword && (
                  <p className="text-sm text-destructive">{passwordForm.formState.errors.newPassword.message}</p>
                )}
              </div>

              <div className="space-y-2">
                <Label htmlFor="confirmPassword">Confirm New Password</Label>
                <Input
                  id="confirmPassword"
                  type="password"
                  {...passwordForm.register("confirmPassword", { required: "Please confirm your password" })}
                  placeholder="Confirm new password"
                />
                {passwordForm.formState.errors.confirmPassword && (
                  <p className="text-sm text-destructive">{passwordForm.formState.errors.confirmPassword.message}</p>
                )}
              </div>

              <Button type="submit" disabled={isSavingPassword}>
                {isSavingPassword ? (
                  <>
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    Updating...
                  </>
                ) : (
                  <>
                    <Lock className="w-4 h-4 mr-2" />
                    Update Password
                  </>
                )}
              </Button>
            </form>
          </CardContent>
        </Card>
        </TabsContent>
        </Tabs>
      </div>
    </DashboardLayout>
  );
};

export default Settings;
