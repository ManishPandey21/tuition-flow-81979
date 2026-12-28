import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

interface BrandingSettings {
  instituteName: string;
  logoLightUrl: string;  // For dark backgrounds (sidebar)
  logoDarkUrl: string;   // For light backgrounds (headers)
  faviconUrl: string;
  promoVideoUrl: string; // Promotional video for landing/login pages
}

export function useBrandingSettings() {
  return useQuery({
    queryKey: ["branding-settings"],
    queryFn: async (): Promise<BrandingSettings> => {
      const { data: result, error } = await supabase.rpc("get_branding_settings");
      const data = result as Record<string, string> | null;
      
      if (error) throw error;
      
      return {
        instituteName: data?.institute_name || "Locus Learning Centre",
        logoLightUrl: data?.logo_light_url || "/images/logo-light.webp",
        logoDarkUrl: data?.logo_dark_url || "/images/logo-dark.webp",
        faviconUrl: data?.favicon_url || "/favicon.ico",
        promoVideoUrl: data?.promo_video_url || "/videos/promo.mp4",
      };
    },
    staleTime: 1000 * 60 * 10, // Cache for 10 minutes
  });
}
