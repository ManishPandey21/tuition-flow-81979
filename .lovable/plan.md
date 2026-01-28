
## Plan: Add Locus Learning Centre Logo to Top Bars and Sidebars

### Overview
Replace the current GraduationCap icon with the official Locus Learning Centre logo across all login pages, dashboards, and navigation areas. Two versions of the logo will be used based on the background color.

### Logo Assets to Add
The two uploaded logo images will be copied to the project:

1. **Logo for Light Backgrounds** (grey/silver version)
   - Source: `user-uploads://ffd99cf8-4d8b-4659-a395-a693d720d83d.jpg`
   - Destination: `public/images/logo-light.jpg`
   - Used on: Auth page top bar, Landing page header, login card headers

2. **Logo for Dark Backgrounds** (blue version)  
   - Source: `user-uploads://23d92d23-d162-45a4-9467-741acd03afe5.jpg`
   - Destination: `public/images/logo-dark.jpg`
   - Used on: Dashboard sidebar (has blue background), mobile header

### Files to Modify

| File | Location | Logo Version |
|------|----------|--------------|
| `src/pages/Auth.tsx` | Top bar header | Light logo |
| `src/pages/Auth.tsx` | Login card icon | Light logo |
| `src/pages/Landing.tsx` | Header | Light logo |
| `src/components/dashboard/DashboardLayout.tsx` | Desktop sidebar | Dark logo |
| `src/components/dashboard/DashboardLayout.tsx` | Mobile header | Dark logo |
| `src/pages/student/StudentSignup.tsx` | Header | Light logo |

### Implementation Details

#### Step 1: Copy Logo Files to Public Directory
Copy both logo images to `public/images/` so they can be referenced directly in the application.

#### Step 2: Update Auth Page (`src/pages/Auth.tsx`)
- **Top Bar**: Replace the `GraduationCap` icon inside the gradient div with an `<img>` tag showing the light logo
- **Card Header**: Replace the icon with the same light logo

```text
Before:
┌─────────────────────────────────────────────┐
│ [Icon] Locus Learning Centre    Back to Home│
└─────────────────────────────────────────────┘

After:
┌─────────────────────────────────────────────┐
│ [Logo] Locus Learning Centre    Back to Home│
└─────────────────────────────────────────────┘
```

#### Step 3: Update Landing Page (`src/pages/Landing.tsx`)
- Replace the header icon with the light logo image
- Keep the text alongside it

#### Step 4: Update Dashboard Layout (`src/components/dashboard/DashboardLayout.tsx`)
- **Desktop Sidebar**: Replace `GraduationCap` icon with the dark logo (blue background)
- **Mobile Header**: Replace `GraduationCap` icon with the dark logo

The sidebar currently uses a blue (`bg-sidebar-primary`) background, so the dark/blue logo variant will match well.

#### Step 5: Update Student Signup Page (`src/pages/student/StudentSignup.tsx`)
- Add consistent branding header with the light logo
- Match the style of the Auth page header

### Visual Change Summary

```text
Light Background Areas (use grey/silver logo):
├── Landing Page Header
├── Auth Page Top Bar  
├── Auth Page Card Header
└── Student Signup Header

Dark Background Areas (use blue logo):
├── Dashboard Sidebar (Desktop)
└── Dashboard Mobile Header
```

### Technical Notes

1. **Image Sizing**: Logos will be displayed at 40x40px (top bars) or 32x32px (mobile) with `object-contain` to maintain aspect ratio
2. **Rounded Styling**: Apply `rounded-lg` class to match current icon styling
3. **No Icon Fallback Needed**: Static images will always load; no loading state required
4. **Performance**: Using `public/` directory allows direct URL references without build-time processing
