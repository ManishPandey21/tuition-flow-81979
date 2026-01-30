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
      const { data, error } = await supabase
        .from("settings")
        .select("institute_name, logo_light_url, logo_dark_url, favicon_url, promo_video_url")
        .maybeSingle();
      
      if (error) throw error;
      
      return {
        instituteName: data?.institute_name || "Locus Learning Centre",
        logoLightUrl: data?.logo_light_url || "/images/logo-light.jpg",
        logoDarkUrl: data?.logo_dark_url || "/images/logo-dark.jpg",
        faviconUrl: data?.favicon_url || "/favicon.ico",
        promoVideoUrl: data?.promo_video_url || "/videos/promo.mp4",
      };
    },
    staleTime: 1000 * 60 * 10, // Cache for 10 minutes
  });
}
