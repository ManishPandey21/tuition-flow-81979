/**
 * Utility to clear user-specific data from localStorage
 * while preserving non-user-specific settings like theme preferences.
 */

// Keys to preserve (non-user-specific settings)
const PRESERVED_KEYS = ['theme', 'sidebar-collapsed', 'vite-ui-theme'];

// Patterns that indicate user-specific data to always remove
const USER_DATA_PATTERNS = [
  'fee-notification-',
  'last-viewed-',
  'user-preference-',
  'draft-',
];

/**
 * Deletes private responses that earlier versions of the site kept on the device.
 */
export function deleteStoredResponses(): void {
  if ('caches' in window) void caches.delete('supabase-cache').catch(() => undefined);
}

/**
 * Clears all user-specific data from localStorage.
 * Supabase auth tokens are handled separately by signOut().
 */
export function clearUserData(): void {
  deleteStoredResponses();
  const keys = Object.keys(localStorage);

  keys.forEach((key) => {
    // Skip preserved keys
    if (PRESERVED_KEYS.includes(key)) {
      return;
    }

    // Remove keys matching user-specific patterns
    const isUserData = USER_DATA_PATTERNS.some((pattern) =>
      key.startsWith(pattern)
    );

    if (isUserData) {
      localStorage.removeItem(key);
    }
  });
}

/**
 * Clears all application data including user data.
 * Use this for complete session reset.
 */
export function clearAllAppData(): void {
  const keys = Object.keys(localStorage);

  keys.forEach((key) => {
    // Only preserve theme settings
    if (!PRESERVED_KEYS.includes(key)) {
      localStorage.removeItem(key);
    }
  });
}
