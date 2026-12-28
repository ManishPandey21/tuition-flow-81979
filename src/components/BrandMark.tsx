import { useBrandingSettings } from "@/hooks/useBrandingSettings";
import { cn } from "@/lib/utils";

const DEFAULT_LOGO = "/images/logo-light.webp";
// This pre-redesign asset is still saved in branding settings. Keep the
// approved silver medallion instead, without overriding future custom uploads.
const LEGACY_LOGO_PATH = "/storage/v1/object/public/institute-assets/logo-light-1769762015901.jpg";

/** The institute logo for dark backgrounds, where every use of this sits. The built-in logo is a ringed medallion, so it is trimmed to its ring; uploaded logos keep their own shape. */
export const BrandMark = ({ className }: { className?: string }) => {
  const { data: branding } = useBrandingSettings();
  const savedLogo = branding?.logoLightUrl;
  const src = !savedLogo || savedLogo.split(/[?#]/)[0].endsWith(LEGACY_LOGO_PATH)
    ? DEFAULT_LOGO
    : savedLogo;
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
