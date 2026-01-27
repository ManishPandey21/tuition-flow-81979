
## Implementation Plan: Auto-Logout and Cache Clearing Between User Sessions

### Problem Statement
When a different user (teacher, student, parent, or admin) logs in, the cached data from the previous user's session may persist, causing:
- Stale data to be displayed
- Potential data leakage between users
- React Query cache showing previous user's data

### Solution Overview
Implement a comprehensive session clearing mechanism that:
1. Signs out any existing user before a new login
2. Clears all application-specific localStorage data
3. Clears React Query cache when user changes
4. Creates a reusable utility for clearing user data

---

### Technical Implementation

#### Step 1: Create a Session Clearing Utility
Create a new utility file to centralize all cache and session clearing logic.

**New File:** `src/lib/auth/clearUserSession.ts`

This utility will:
- Clear application-specific localStorage keys (like `fee-notification-*`)
- Provide a function to clear all user-related cached data
- Be reusable across the application

```typescript
// Keys to preserve (non-user-specific)
const PRESERVED_KEYS = ['theme', 'sidebar-collapsed'];

export function clearUserData() {
  // Get all localStorage keys
  const keys = Object.keys(localStorage);
  
  // Remove user-specific keys (keeping only preserved ones)
  keys.forEach(key => {
    // Keep theme and non-user settings
    if (!PRESERVED_KEYS.includes(key)) {
      // Clear fee notification timestamps
      if (key.startsWith('fee-notification-')) {
        localStorage.removeItem(key);
      }
      // Clear any other app-specific user data
      // (Supabase auth tokens are handled by signOut)
    }
  });
}
```

#### Step 2: Create a Custom Hook for User Change Detection
Create a hook that monitors user changes and clears cache accordingly.

**New File:** `src/hooks/useClearCacheOnUserChange.ts`

This hook will:
- Track the current user ID
- Detect when a different user logs in
- Clear React Query cache when user changes
- Clear localStorage user data

```typescript
import { useEffect, useRef } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { clearUserData } from '@/lib/auth/clearUserSession';

export function useClearCacheOnUserChange() {
  const queryClient = useQueryClient();
  const prevUserId = useRef<string | null>(null);

  useEffect(() => {
    // Listen for auth state changes
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      (event, session) => {
        const currentUserId = session?.user?.id ?? null;
        
        // User changed or signed out
        if (prevUserId.current !== null && 
            currentUserId !== prevUserId.current) {
          // Clear React Query cache
          queryClient.clear();
          // Clear localStorage user data
          clearUserData();
        }
        
        prevUserId.current = currentUserId;
      }
    );

    return () => subscription.unsubscribe();
  }, [queryClient]);
}
```

#### Step 3: Update Auth Page to Clear Previous Session Before Login
Modify the Auth page to sign out any existing user before attempting a new login.

**File:** `src/pages/Auth.tsx`

Changes:
- Import the `clearUserData` utility
- Before calling `signInWithPassword`, sign out any existing session
- Clear localStorage and React Query cache

```typescript
const handleSignIn = async (e: React.FormEvent) => {
  e.preventDefault();
  setIsLoading(true);

  try {
    // Clear any existing session first
    await supabase.auth.signOut();
    clearUserData();
    
    // Now proceed with new login
    const { data: signInData, error } = await supabase.auth.signInWithPassword({
      email: validated.email,
      password: validated.password,
    });
    // ... rest of login logic
  }
};
```

#### Step 4: Update Logout Handler to Clear All User Data
Enhance the logout function in DashboardLayout to properly clear all cached data.

**File:** `src/components/dashboard/DashboardLayout.tsx`

Changes:
- Import `clearUserData` utility
- Import `useQueryClient` from React Query
- Clear React Query cache on logout
- Clear localStorage user data on logout

```typescript
import { useQueryClient } from '@tanstack/react-query';
import { clearUserData } from '@/lib/auth/clearUserSession';

const handleLogout = async () => {
  const queryClient = useQueryClient();
  
  // Clear React Query cache
  queryClient.clear();
  
  // Clear user-specific localStorage
  clearUserData();
  
  // Sign out from Supabase
  await supabase.auth.signOut();
  
  toast({
    title: "Logged out",
    description: "You have been successfully logged out.",
  });
  navigate("/");
};
```

#### Step 5: Add Global User Change Detection in App.tsx
Add the cache clearing hook at the app level to detect user changes globally.

**File:** `src/App.tsx`

Changes:
- Create a wrapper component that uses the `useClearCacheOnUserChange` hook
- This ensures cache is cleared whenever user changes anywhere in the app

```typescript
import { useClearCacheOnUserChange } from '@/hooks/useClearCacheOnUserChange';

const AppContent = () => {
  useClearCacheOnUserChange();
  
  return (
    <BrowserRouter>
      <Routes>
        {/* ... routes ... */}
      </Routes>
    </BrowserRouter>
  );
};

const App = () => {
  const [queryClient] = React.useState(() => new QueryClient());
  
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <Toaster />
        <Sonner />
        <AppContent />
      </TooltipProvider>
    </QueryClientProvider>
  );
};
```

---

### Files to Create/Modify

| File | Action | Purpose |
|------|--------|---------|
| `src/lib/auth/clearUserSession.ts` | **Create** | Utility to clear user-specific localStorage data |
| `src/hooks/useClearCacheOnUserChange.ts` | **Create** | Hook to detect user changes and clear caches |
| `src/pages/Auth.tsx` | **Modify** | Clear previous session before new login |
| `src/components/dashboard/DashboardLayout.tsx` | **Modify** | Enhanced logout with cache clearing |
| `src/App.tsx` | **Modify** | Add global user change detection |

---

### Data Cleared on User Switch

| Data Type | Storage Location | Clearing Method |
|-----------|------------------|-----------------|
| Auth tokens | localStorage (`sb-*-auth-token`) | `supabase.auth.signOut()` |
| Fee notification timestamps | localStorage (`fee-notification-*`) | `clearUserData()` |
| React Query cached data | Memory | `queryClient.clear()` |
| Any future user-specific keys | localStorage | `clearUserData()` pattern matching |

---

### Flow Diagram

```text
┌─────────────────────────────────────────────────────────────┐
│                    User Login Flow                          │
├─────────────────────────────────────────────────────────────┤
│                                                             │
│  1. User clicks "Sign In" button                            │
│              │                                              │
│              ▼                                              │
│  2. Sign out any existing session                           │
│     └── supabase.auth.signOut()                             │
│              │                                              │
│              ▼                                              │
│  3. Clear user-specific localStorage                        │
│     └── clearUserData()                                     │
│              │                                              │
│              ▼                                              │
│  4. Attempt new login                                       │
│     └── signInWithPassword()                                │
│              │                                              │
│              ▼                                              │
│  5. On success, navigate to dashboard                       │
│     └── React Query fetches fresh data for new user         │
│                                                             │
└─────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────┐
│                   User Logout Flow                          │
├─────────────────────────────────────────────────────────────┤
│                                                             │
│  1. User clicks "Logout" button                             │
│              │                                              │
│              ▼                                              │
│  2. Clear React Query cache                                 │
│     └── queryClient.clear()                                 │
│              │                                              │
│              ▼                                              │
│  3. Clear user-specific localStorage                        │
│     └── clearUserData()                                     │
│              │                                              │
│              ▼                                              │
│  4. Sign out from Supabase                                  │
│     └── supabase.auth.signOut()                             │
│              │                                              │
│              ▼                                              │
│  5. Navigate to home page                                   │
│                                                             │
└─────────────────────────────────────────────────────────────┘
```

---

### Benefits

1. **No data leakage** - Previous user's data is completely removed before new user logs in
2. **Fresh data** - React Query cache is cleared, forcing fresh API calls for new user
3. **Centralized logic** - Single utility function makes it easy to add new keys to clear
4. **Backward compatible** - Preserves non-user-specific settings like theme preferences
5. **Global detection** - Works even if user logs in from a different tab or session expires
