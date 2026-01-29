import { useEffect } from "react";
import { useBrandingSettings } from "@/hooks/useBrandingSettings";

export function BrandingHead() {
  const { data: branding } = useBrandingSettings();
  
  useEffect(() => {
    if (branding?.faviconUrl) {
      // Find or create favicon link element
      let link = document.querySelector("link[rel~='icon']") as HTMLLinkElement;
      if (!link) {
        link = document.createElement('link');
        link.rel = 'icon';
        document.head.appendChild(link);
      }
      link.href = branding.faviconUrl;
    }
  }, [branding?.faviconUrl]);
  
  return null; // This component doesn't render anything
}
