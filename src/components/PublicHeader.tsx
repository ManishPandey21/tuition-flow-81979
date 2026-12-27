import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { BrandMark } from "@/components/BrandMark";
import { useBrandingSettings } from "@/hooks/useBrandingSettings";

/** Navy bar with the logo and name, shared by the pages people see before signing in. */
export const PublicHeader = ({ children, below }: { children?: ReactNode; below?: ReactNode }) => {
  const { data: branding } = useBrandingSettings();
  return (
    <header className="brand-navy brand-header">
      <div className="landing-container flex items-center justify-between gap-4">
        <Link to="/" className="flex min-w-0 items-center gap-3 rounded-sm">
          <BrandMark className="h-11 w-11" />
          <span className="landing-brand">{branding?.instituteName || "Locus Learning Centre"}<span className="sr-only"> home page</span></span>
        </Link>
        {children}
      </div>
      {below}
    </header>
  );
};
