

## Plan: Implement Dynamic Branding Assets Across All Pages

### Overview
Replace hardcoded logo paths and institute names with dynamically fetched branding assets from the `settings` table. This includes:
- Using `logo_light_url` and `logo_dark_url` from settings (uploaded via admin settings page)
- Dynamically setting the favicon from `favicon_url`
- Fetching `institute_name` from settings for all display locations

### Files to Create/Modify

| File | Action | Purpose |
|------|--------|---------|
| `src/hooks/useBrandingSettings.ts` | **Create** | Custom hook to fetch and cache branding settings |
| `src/components/BrandingHead.tsx` | **Create** | Component to dynamically update favicon in document head |
| `src/pages/Landing.tsx` | **Modify** | Use dynamic branding from settings |
| `src/pages/Auth.tsx` | **Modify** | Use dynamic branding from settings |
| `src/pages/student/StudentSignup.tsx` | **Modify** | Use dynamic branding from settings |
| `src/components/dashboard/DashboardLayout.tsx` | **Modify** | Use dynamic branding from settings |
| `src/components/student/PerformanceReportCard.tsx` | **Modify** | Use dynamic institute name |
| `src/App.tsx` | **Modify** | Add BrandingHead component for favicon |

---

### Technical Implementation

#### Step 1: Create Branding Settings Hook
Create a reusable React Query hook to fetch branding settings from the database.

**New File:** `src/hooks/useBrandingSettings.ts`

```typescript
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

interface BrandingSettings {
  instituteName: string;
  logoLightUrl: string;  // For dark backgrounds (sidebar)
  logoDarkUrl: string;   // For light backgrounds (headers)
  faviconUrl: string;
}

export function useBrandingSettings() {
  return useQuery({
    queryKey: ["branding-settings"],
    queryFn: async (): Promise<BrandingSettings> => {
      const { data, error } = await supabase
        .from("settings")
        .select("institute_name, logo_light_url, logo_dark_url, favicon_url")
        .single();
      
      if (error) throw error;
      
      return {
        instituteName: data?.institute_name || "Locus Learning Centre",
        logoLightUrl: data?.logo_light_url || "/images/logo-light.jpg",
        logoDarkUrl: data?.logo_dark_url || "/images/logo-dark.jpg",
        faviconUrl: data?.favicon_url || "/favicon.ico",
      };
    },
    staleTime: 1000 * 60 * 10, // Cache for 10 minutes
  });
}
```

This hook:
- Fetches branding from `settings` table
- Provides fallback values (static logo files) if settings are not configured
- Uses React Query caching to minimize database requests

#### Step 2: Create Dynamic Favicon Component
Create a component that updates the browser's favicon dynamically.

**New File:** `src/components/BrandingHead.tsx`

```typescript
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
```

#### Step 3: Update App.tsx to Include BrandingHead
Add the BrandingHead component at the app level.

**File:** `src/App.tsx`

Changes:
- Import and render `BrandingHead` inside `AppContent`

```typescript
import { BrandingHead } from "@/components/BrandingHead";

const AppContent = () => {
  useClearCacheOnUserChange();
  
  return (
    <>
      <BrandingHead />
      <BrowserRouter>
        {/* ... routes ... */}
      </BrowserRouter>
    </>
  );
};
```

#### Step 4: Update Landing Page
Replace hardcoded values with dynamic branding.

**File:** `src/pages/Landing.tsx`

Changes:
- Import and use `useBrandingSettings` hook
- Replace static logo path with `branding.logoDarkUrl` (light background)
- Replace "Locus Learning Centre" text with `branding.instituteName`

```typescript
const { data: branding } = useBrandingSettings();

// In header:
<img 
  src={branding?.logoDarkUrl || "/images/logo-dark.jpg"} 
  alt={branding?.instituteName || "Institute"} 
  className="w-10 h-10 rounded-lg object-contain"
/>
<h1 className="text-xl font-bold">{branding?.instituteName}</h1>

// In hero section:
<h2>Welcome to {branding?.instituteName}</h2>

// In footer:
<p>&copy; 2025 {branding?.instituteName}. All rights reserved.</p>
```

#### Step 5: Update Auth Page
Replace hardcoded values with dynamic branding.

**File:** `src/pages/Auth.tsx`

Changes:
- Import and use `useBrandingSettings` hook
- Update top bar logo and name
- Update card header logo

```typescript
const { data: branding } = useBrandingSettings();

// Top bar:
<img 
  src={branding?.logoDarkUrl || "/images/logo-dark.jpg"} 
  alt={branding?.instituteName || "Institute"} 
  className="w-10 h-10 rounded-xl object-contain"
/>
<h1>{branding?.instituteName}</h1>

// Card header:
<img 
  src={branding?.logoDarkUrl || "/images/logo-dark.jpg"} 
  alt={branding?.instituteName || "Institute"} 
  className="w-12 h-12 rounded-xl object-contain"
/>
```

#### Step 6: Update Student Signup Page
Replace hardcoded values with dynamic branding.

**File:** `src/pages/student/StudentSignup.tsx`

Changes:
- Import and use `useBrandingSettings` hook
- Update header logo

```typescript
const { data: branding } = useBrandingSettings();

<img 
  src={branding?.logoDarkUrl || "/images/logo-dark.jpg"} 
  alt={branding?.instituteName || "Institute"} 
  className="w-10 h-10 rounded-lg object-contain"
/>
```

#### Step 7: Update Dashboard Layout
Replace hardcoded values with dynamic branding.

**File:** `src/components/dashboard/DashboardLayout.tsx`

Changes:
- Import and use `useBrandingSettings` hook
- Remove the local `useState` for `instituteName` and `fetchSettings` call
- Update sidebar logo (uses `logoLightUrl` for dark sidebar background)
- Update mobile header logo
- Update institute name display

```typescript
const { data: branding } = useBrandingSettings();

// In sidebar and mobile header - use light logo (for dark background):
<img 
  src={branding?.logoLightUrl || "/images/logo-light.jpg"} 
  alt={branding?.instituteName || "Institute"} 
  className="w-10 h-10 rounded-lg object-contain"
/>
<h1>{branding?.instituteName}</h1>
```

#### Step 8: Update Performance Report Card
Update the hardcoded institute name.

**File:** `src/components/student/PerformanceReportCard.tsx`

Changes:
- Import and use `useBrandingSettings` hook
- Replace hardcoded "Locus Learning Centre" with dynamic name

```typescript
const { data: branding } = useBrandingSettings();

<h1 className="text-3xl font-bold">
  {branding?.instituteName || "Locus Learning Centre"}
</h1>
```

---

### Data Flow Diagram

```text
┌─────────────────────────────────────────────────────────────┐
│              Admin Settings Page                            │
│  ┌─────────────────────────────────────────────────────┐   │
│  │  Upload Light Logo  │  Upload Dark Logo  │  Favicon │   │
│  └─────────────────────────────────────────────────────┘   │
│                          │                                  │
│                          ▼                                  │
│              Supabase Storage (institute-assets bucket)     │
│                          │                                  │
│                          ▼                                  │
│              public.settings table                          │
│              - logo_light_url                               │
│              - logo_dark_url                                │
│              - favicon_url                                  │
│              - institute_name                               │
└─────────────────────────────────────────────────────────────┘
                           │
                           ▼
┌─────────────────────────────────────────────────────────────┐
│              useBrandingSettings Hook                       │
│              (React Query - cached 10 mins)                 │
└─────────────────────────────────────────────────────────────┘
                           │
           ┌───────────────┼───────────────┐
           ▼               ▼               ▼
┌──────────────┐  ┌──────────────┐  ┌──────────────┐
│ Landing Page │  │  Auth Page   │  │  Dashboard   │
│ (dark logo)  │  │ (dark logo)  │  │ (light logo) │
└──────────────┘  └──────────────┘  └──────────────┘
           │
           ▼
┌──────────────────────────────────────────────────┐
│              BrandingHead Component              │
│              (Updates favicon dynamically)       │
└──────────────────────────────────────────────────┘
```

---

### Logo Usage Summary

| Location | Background | Logo Used | Fallback |
|----------|------------|-----------|----------|
| Landing page header | Light | `logo_dark_url` | `/images/logo-dark.jpg` |
| Auth page top bar | Light | `logo_dark_url` | `/images/logo-dark.jpg` |
| Auth page card | Light | `logo_dark_url` | `/images/logo-dark.jpg` |
| Student signup header | Light | `logo_dark_url` | `/images/logo-dark.jpg` |
| Dashboard sidebar (all roles) | Dark/Blue | `logo_light_url` | `/images/logo-light.jpg` |
| Dashboard mobile header | Dark/Blue | `logo_light_url` | `/images/logo-light.jpg` |

---

### Benefits

1. **Centralized branding** - Update logos once in admin settings, applied everywhere
2. **No code changes needed** - Admins can update branding without developer help
3. **Graceful fallbacks** - Static files still work if database settings are missing
4. **Optimized performance** - React Query caching prevents redundant API calls
5. **Dynamic favicon** - Browser tab icon updates based on admin settings
6. **Consistent naming** - Institute name pulled from single source of truth

