import { useEffect, useRef } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { clearUserData } from '@/lib/auth/clearUserSession';

/**
 * Hook that monitors auth state changes and clears caches when user changes.
 * This prevents data leakage between different user sessions.
 */
export function useClearCacheOnUserChange(): void {
  const queryClient = useQueryClient();
  const prevUserId = useRef<string | null>(null);
  const initialized = useRef(false);

  useEffect(() => {
    // Get initial session to set the baseline user ID
    supabase.auth.getSession().then(({ data: { session } }) => {
      prevUserId.current = session?.user?.id ?? null;
      initialized.current = true;
    });

    // Listen for auth state changes
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      const currentUserId = session?.user?.id ?? null;

      // Only trigger cache clear after initialization and when user actually changes
      if (
        initialized.current &&
        prevUserId.current !== null &&
        currentUserId !== prevUserId.current
      ) {
        // Clear React Query cache to prevent stale data
        queryClient.clear();

        // Clear user-specific localStorage data
        clearUserData();

        console.log('User session changed - caches cleared');
      }

      // Update the tracked user ID
      prevUserId.current = currentUserId;
    });

    return () => {
      subscription.unsubscribe();
    };
  }, [queryClient]);
}
