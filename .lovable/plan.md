

## Plan: Add Promotional Video to Landing & Login Pages with Admin Upload

### Overview
Add the uploaded MP4 promotional video to:
1. The Landing page - above the "Welcome to..." heading
2. The Auth page (login pages) - above the "{Role} Portal" title in the login card
3. Create a new video upload option in the Admin Settings page

The video will be stored in the backend storage and fetched dynamically like other branding assets.

---

### Files to Create/Modify

| File | Action | Purpose |
|------|--------|---------|
| Database Migration | **Create** | Add `promo_video_url` column to settings table |
| `src/hooks/useBrandingSettings.ts` | **Modify** | Add `promoVideoUrl` to the returned branding settings |
| `src/components/admin/settings/BrandingUpload.tsx` | **Modify** | Add video upload section |
| `src/pages/Landing.tsx` | **Modify** | Display video above "Welcome to..." heading |
| `src/pages/Auth.tsx` | **Modify** | Display video above "{Role} Portal" title in login card |
| `public/videos/promo.mp4` | **Copy** | Add default promotional video file |

---

### Visual Layout Changes

#### Landing Page - Current vs New

```text
CURRENT:
┌──────────────────────────────────────────────┐
│ [Header with logo and buttons]               │
├──────────────────────────────────────────────┤
│           Welcome to Locus Learning Centre   │
│           A comprehensive tuition...         │
├──────────────────────────────────────────────┤
│           Choose Your Role                   │
│  ┌────────────┐    ┌────────────┐           │
│  │  Student   │    │  Teacher   │           │
│  └────────────┘    └────────────┘           │
└──────────────────────────────────────────────┘

NEW:
┌──────────────────────────────────────────────┐
│ [Header with logo and buttons]               │
├──────────────────────────────────────────────┤
│         ┌─────────────────────┐              │
│         │    Promo Video      │              │
│         │     (autoplay,      │              │
│         │     muted, loop)    │              │
│         └─────────────────────┘              │
│           Welcome to Locus Learning Centre   │
│           A comprehensive tuition...         │
├──────────────────────────────────────────────┤
│           Choose Your Role                   │
│  ┌────────────┐    ┌────────────┐           │
│  │  Student   │    │  Teacher   │           │
│  └────────────┘    └────────────┘           │
└──────────────────────────────────────────────┘
```

#### Auth/Login Page - Current vs New

```text
CURRENT:
┌────────────────────────────┐
│           [Logo]           │
│      Student Portal        │
│   Sign in to access...     │
│  ┌──────────────────────┐  │
│  │ [Login Form]         │  │
│  └──────────────────────┘  │
└────────────────────────────┘

NEW:
┌────────────────────────────┐
│    ┌────────────────┐      │
│    │  Promo Video   │      │
│    │  (small size)  │      │
│    └────────────────┘      │
│           [Logo]           │
│      Student Portal        │
│   Sign in to access...     │
│  ┌──────────────────────┐  │
│  │ [Login Form]         │  │
│  └──────────────────────┘  │
└────────────────────────────┘
```

---

### Technical Implementation

#### Step 1: Database Migration
Add a new column to the `settings` table for storing the promotional video URL.

```sql
ALTER TABLE public.settings 
ADD COLUMN IF NOT EXISTS promo_video_url TEXT;
```

#### Step 2: Copy Video to Public Folder
Copy the uploaded video file to `public/videos/promo.mp4` as the default fallback.

#### Step 3: Update useBrandingSettings Hook
Add `promoVideoUrl` to the branding settings interface and query.

**Changes to `src/hooks/useBrandingSettings.ts`:**

```typescript
interface BrandingSettings {
  instituteName: string;
  logoLightUrl: string;
  logoDarkUrl: string;
  faviconUrl: string;
  promoVideoUrl: string;  // NEW
}

// In queryFn, add to select:
.select("institute_name, logo_light_url, logo_dark_url, favicon_url, promo_video_url")

// Return:
promoVideoUrl: data?.promo_video_url || "/videos/promo.mp4",
```

#### Step 4: Update BrandingUpload Component
Add a new video upload section similar to the logo uploads.

**Changes to `src/components/admin/settings/BrandingUpload.tsx`:**

- Add new state for video upload: `promoVideo`
- Add file input accepting video formats (mp4, webm)
- Set max file size to 50MB for videos
- Add video preview player
- Update the save function to upload video to storage
- Update database update to include `promo_video_url`

```typescript
// New state
const [promoVideo, setPromoVideo] = useState<UploadState>({
  file: null,
  preview: "",
  isUploading: false,
});

// In the UI - new section
<div className="space-y-3">
  <Label className="flex items-center gap-2">
    <Video className="w-4 h-4" />
    Promotional Video
  </Label>
  <p className="text-xs text-muted-foreground">
    Video shown on landing and login pages. Recommended: MP4 format, max 50MB.
  </p>
  <Input
    type="file"
    accept="video/mp4,video/webm"
    onChange={(e) => handleFileChange(e, setPromoVideo, 50)}
  />
  {/* Video preview */}
  {(promoVideo.preview || settings.promoVideoUrl) && (
    <video 
      src={promoVideo.preview || settings.promoVideoUrl}
      className="w-full max-w-sm rounded-lg"
      controls
      muted
    />
  )}
</div>
```

#### Step 5: Update Landing Page
Add the video component above the "Welcome to..." section.

**Changes to `src/pages/Landing.tsx`:**

```tsx
{/* Hero Section */}
<section className="container mx-auto px-4 py-16 text-center">
  <div className="max-w-3xl mx-auto space-y-6">
    {/* NEW: Promotional Video */}
    {branding?.promoVideoUrl && (
      <div className="mb-8 rounded-xl overflow-hidden shadow-lg max-w-xl mx-auto">
        <video
          src={branding.promoVideoUrl}
          autoPlay
          muted
          loop
          playsInline
          className="w-full"
        />
      </div>
    )}
    
    <h2 className="text-5xl font-bold text-blue-500">
      Welcome to {branding?.instituteName || "Locus Learning Centre"}
    </h2>
    {/* ... rest */}
  </div>
</section>
```

#### Step 6: Update Auth Page (Login Pages)
Add the video above the portal title inside the login card.

**Changes to `src/pages/Auth.tsx`:**

```tsx
<CardHeader className="space-y-1">
  {/* NEW: Promotional Video */}
  {branding?.promoVideoUrl && (
    <div className="mb-4 rounded-lg overflow-hidden">
      <video
        src={branding.promoVideoUrl}
        autoPlay
        muted
        loop
        playsInline
        className="w-full max-h-32 object-cover"
      />
    </div>
  )}
  
  <div className="flex items-center justify-center mb-4">
    <img 
      src={branding?.logoDarkUrl || "/images/logo-dark.jpg"} 
      alt={branding?.instituteName || "Institute"} 
      className="w-12 h-12 rounded-xl object-contain"
    />
  </div>
  <CardTitle className="text-2xl text-center">
    {getRoleTitle()} Portal
  </CardTitle>
  {/* ... */}
</CardHeader>
```

---

### Video Behavior
- **Autoplay**: Videos play automatically when the page loads
- **Muted**: Videos are muted by default (required for autoplay in most browsers)
- **Loop**: Videos loop continuously
- **playsInline**: Prevents fullscreen on mobile devices
- **Responsive**: Videos scale to fit their containers

---

### Settings Interface Update
The video upload will be added to the existing "Branding Assets" card in Settings:

```text
┌─────────────────────────────────────────────────┐
│  Branding Assets                                │
├─────────────────────────────────────────────────┤
│  Light Logo (for dark backgrounds)              │
│  [File input] [Preview on dark bg]              │
│                                                 │
│  Dark Logo (for light backgrounds)              │
│  [File input] [Preview on light bg]             │
│                                                 │
│  Favicon                                        │
│  [File input] [Preview]                         │
│                                                 │
│  Promotional Video  <-- NEW                     │
│  [File input]                                   │
│  [Video player preview]  <-- NEW                │
│                                                 │
│  [Save Branding Assets]                         │
└─────────────────────────────────────────────────┘
```

---

### Data Flow

```text
Admin uploads video in Settings
           │
           ▼
Saved to Supabase Storage (institute-assets bucket)
           │
           ▼
URL stored in settings.promo_video_url
           │
           ▼
useBrandingSettings hook fetches URL
           │
           ├──────────────────┐
           ▼                  ▼
    Landing Page         Auth Page
    (large video)      (compact video)
```

---

### Files Summary

| File | Changes |
|------|---------|
| **Database** | Add `promo_video_url` column |
| `public/videos/promo.mp4` | Copy default video file |
| `src/hooks/useBrandingSettings.ts` | Add `promoVideoUrl` field |
| `src/components/admin/settings/BrandingUpload.tsx` | Add video upload UI + save logic |
| `src/pages/Landing.tsx` | Add video player above welcome text |
| `src/pages/Auth.tsx` | Add compact video player in login card |

