import React from "react";
import { createRoot } from "react-dom/client";
import { HelmetProvider } from "react-helmet-async";
import App from "./App.tsx";
import "./index.css";
import { deleteStoredResponses } from "@/lib/auth/clearUserSession";

deleteStoredResponses();

// After a new release, a tab left open asks for page files that no longer exist.
// Reload once to pick up the new version; the time check prevents a reload loop.
window.addEventListener("vite:preloadError", (event) => {
  const key = "reloaded-for-update";
  if (navigator.onLine && Date.now() - Number(sessionStorage.getItem(key) ?? 0) > 60_000) {
    event.preventDefault();
    sessionStorage.setItem(key, String(Date.now()));
    window.location.reload();
  }
});

createRoot(document.getElementById("root")!).render(
  <HelmetProvider>
    <App />
  </HelmetProvider>
);
