import { useBrandingSettings } from "@/hooks/useBrandingSettings";
import { cn } from "@/lib/utils";

const DEFAULT_LOGO = "/images/logo-light.webp";

/** The institute logo for dark backgrounds, where every use of this sits. The built-in logo is a ringed medallion, so it is trimmed to its ring; uploaded logos keep their own shape. */
export const BrandMark = ({ className }: { className?: string }) => {
  const { data: branding } = useBrandingSettings();
  const src = branding?.logoLightUrl || DEFAULT_LOGO;
  return (
    <img
      src={src}
      alt=""
      width={480}
      height={480}
      className={cn("shrink-0 object-contain", src === DEFAULT_LOGO ? "rounded-full" : "rounded-md", className)}
    />
  );
};
