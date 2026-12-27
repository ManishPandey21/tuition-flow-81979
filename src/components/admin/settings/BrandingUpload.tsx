import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { Palette, Upload, Loader2, Image, FileImage, Video } from "lucide-react";

interface BrandingSettings {
  logoLightUrl: string;
  logoDarkUrl: string;
  faviconUrl: string;
  promoVideoUrl: string;
}

interface BrandingUploadProps {
  settings: BrandingSettings;
  onUpdate: () => void;
}

interface UploadState {
  file: File | null;
  preview: string;
  isUploading: boolean;
}

const BrandingUpload = ({ settings, onUpdate }: BrandingUploadProps) => {
  const { toast } = useToast();
  
  const [lightLogo, setLightLogo] = useState<UploadState>({
    file: null,
    preview: "",
    isUploading: false,
  });
  
  const [darkLogo, setDarkLogo] = useState<UploadState>({
    file: null,
    preview: "",
    isUploading: false,
  });
  
  const [favicon, setFavicon] = useState<UploadState>({
    file: null,
    preview: "",
    isUploading: false,
  });
  
  const [promoVideo, setPromoVideo] = useState<UploadState>({
    file: null,
    preview: "",
    isUploading: false,
  });

  const [isSaving, setIsSaving] = useState(false);

  const handleFileChange = (
    e: React.ChangeEvent<HTMLInputElement>,
    setter: React.Dispatch<React.SetStateAction<UploadState>>,
    maxSizeMB: number = 2
  ) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > maxSizeMB * 1024 * 1024) {
        toast({
          title: "Error",
          description: `File size must be less than ${maxSizeMB}MB`,
          variant: "destructive",
        });
        return;
      }
      setter({
        file,
        preview: URL.createObjectURL(file),
        isUploading: false,
      });
    }
  };

  const uploadFile = async (
    file: File | null,
    currentUrl: string,
    prefix: string
  ): Promise<string> => {
    if (!file) return currentUrl;

    try {
      const fileExt = file.name.split('.').pop();
      const fileName = `${prefix}-${Date.now()}.${fileExt}`;

      const { error: uploadError } = await supabase.storage
        .from('institute-assets')
        .upload(fileName, file, { upsert: true });

      if (uploadError) throw uploadError;

      const { data: { publicUrl } } = supabase.storage
        .from('institute-assets')
        .getPublicUrl(fileName);

      return publicUrl;
    } catch (error: any) {
      toast({
        title: "Upload Error",
        description: `Failed to upload ${prefix}: ${error.message}`,
        variant: "destructive",
      });
      return currentUrl;
    }
  };

  const handleSave = async () => {
    setIsSaving(true);
    try {
      // Upload all files in parallel
      const [lightUrl, darkUrl, faviconUrlResult, promoVideoUrlResult] = await Promise.all([
        uploadFile(lightLogo.file, settings.logoLightUrl, 'logo-light'),
        uploadFile(darkLogo.file, settings.logoDarkUrl, 'logo-dark'),
        uploadFile(favicon.file, settings.faviconUrl, 'favicon'),
        uploadFile(promoVideo.file, settings.promoVideoUrl, 'promo-video'),
      ]);

      // Get settings ID
      const { data: settingsData } = await supabase
        .from("settings")
        .select("id")
        .single();

      if (!settingsData?.id) {
        throw new Error("Settings not found");
      }

      // Update settings
      const { error } = await supabase
        .from("settings")
        .update({
          logo_light_url: lightUrl,
          logo_dark_url: darkUrl,
          favicon_url: faviconUrlResult,
          promo_video_url: promoVideoUrlResult,
        })
        .eq("id", settingsData.id);

      if (error) throw error;

      toast({
        title: "Success",
        description: "Branding assets updated successfully",
      });

      // Clear file states
      setLightLogo({ file: null, preview: "", isUploading: false });
      setDarkLogo({ file: null, preview: "", isUploading: false });
      setFavicon({ file: null, preview: "", isUploading: false });
      setPromoVideo({ file: null, preview: "", isUploading: false });

      onUpdate();
    } catch (error: any) {
      toast({
        title: "Error",
        description: error.message || "Failed to update branding",
        variant: "destructive",
      });
    } finally {
      setIsSaving(false);
    }
  };

  const hasChanges = lightLogo.file || darkLogo.file || favicon.file || promoVideo.file;

  return (
    <Card className="shadow-soft">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Palette className="w-5 h-5" />
          Branding Assets
        </CardTitle>
        <CardDescription>
          Upload logos and favicon for your institute. Changes will apply across the application.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        {/* Light Logo - for dark backgrounds (sidebar) */}
        <div className="space-y-3">
          <Label className="flex items-center gap-2">
            <Image className="w-4 h-4" />
            Light Logo (for dark backgrounds)
          </Label>
          <p className="text-xs text-muted-foreground">
            Used in sidebars and dark-themed areas. Recommended: light/silver colored logo.
          </p>
          <div className="flex items-start gap-4">
            <div className="flex-1">
              <Input
                type="file"
                aria-label="Light logo file"
                accept="image/*"
                onChange={(e) => handleFileChange(e, setLightLogo)}
              />
            </div>
            {(lightLogo.preview || settings.logoLightUrl) && (
              <div className="w-20 h-20 rounded-lg border bg-sidebar-primary flex items-center justify-center overflow-hidden">
                <img
                  src={lightLogo.preview || settings.logoLightUrl}
                  alt="Light logo preview"
                  className="w-full h-full object-contain p-1"
                />
              </div>
            )}
          </div>
        </div>

        {/* Dark Logo - for light backgrounds */}
        <div className="space-y-3">
          <Label className="flex items-center gap-2">
            <FileImage className="w-4 h-4" />
            Dark Logo (for light backgrounds)
          </Label>
          <p className="text-xs text-muted-foreground">
            Used in headers and light-themed areas. Recommended: dark/blue colored logo.
          </p>
          <div className="flex items-start gap-4">
            <div className="flex-1">
              <Input
                type="file"
                aria-label="Dark logo file"
                accept="image/*"
                onChange={(e) => handleFileChange(e, setDarkLogo)}
              />
            </div>
            {(darkLogo.preview || settings.logoDarkUrl) && (
              <div className="w-20 h-20 rounded-lg border bg-background flex items-center justify-center overflow-hidden">
                <img
                  src={darkLogo.preview || settings.logoDarkUrl}
                  alt="Dark logo preview"
                  className="w-full h-full object-contain p-1"
                />
              </div>
            )}
          </div>
        </div>

        {/* Favicon */}
        <div className="space-y-3">
          <Label className="flex items-center gap-2">
            <Image className="w-4 h-4" />
            Favicon
          </Label>
          <p className="text-xs text-muted-foreground">
            Browser tab icon. Recommended: square image, .ico or .png format, 32x32 or 64x64 pixels.
          </p>
          <div className="flex items-start gap-4">
            <div className="flex-1">
              <Input
                type="file"
                aria-label="Favicon file"
                accept=".ico,.png,.jpg,.jpeg,.svg"
                onChange={(e) => handleFileChange(e, setFavicon, 1)}
              />
            </div>
            {(favicon.preview || settings.faviconUrl) && (
              <div className="w-16 h-16 rounded-lg border bg-muted flex items-center justify-center overflow-hidden">
                <img
                  src={favicon.preview || settings.faviconUrl}
                  alt="Favicon preview"
                  className="w-8 h-8 object-contain"
                />
              </div>
            )}
          </div>
        </div>

        {/* Promotional Video */}
        <div className="space-y-3">
          <Label className="flex items-center gap-2">
            <Video className="w-4 h-4" />
            Promotional Video
          </Label>
          <p className="text-xs text-muted-foreground">
            Video shown on the landing page. Plays automatically (muted), except for visitors who ask for reduced motion. Recommended: MP4 format, max 50MB.
          </p>
          <div className="flex items-start gap-4">
            <div className="flex-1">
              <Input
                type="file"
                aria-label="Promotional video file"
                accept="video/mp4,video/webm"
                onChange={(e) => handleFileChange(e, setPromoVideo, 50)}
              />
            </div>
          </div>
          {(promoVideo.preview || settings.promoVideoUrl) && (
            <video
              src={promoVideo.preview || settings.promoVideoUrl}
              className="w-full max-w-md rounded-lg border"
              controls
              muted
            />
          )}
        </div>

        <Button
          onClick={handleSave} 
          disabled={!hasChanges || isSaving}
          className="w-full sm:w-auto"
        >
          {isSaving ? (
            <>
              <Loader2 className="w-4 h-4 mr-2 animate-spin" />
              Uploading...
            </>
          ) : (
            <>
              <Upload className="w-4 h-4 mr-2" />
              Save Branding Assets
            </>
          )}
        </Button>
      </CardContent>
    </Card>
  );
};

export default BrandingUpload;
