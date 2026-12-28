import { Loader2 } from "lucide-react";

/** Shown while a page's code downloads. */
export const PageLoading = () => (
  <main className="min-h-screen flex items-center justify-center bg-background">
    <p role="status" className="flex items-center gap-2 text-muted-foreground">
      <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" /> Loading…
    </p>
  </main>
);
