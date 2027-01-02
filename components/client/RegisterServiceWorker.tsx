"use client";

import { useEffect } from "react";

/**
 * Registers /sw.js so booking passes open without internet after one visit
 * (handoff step 8). Only in production builds: in development the cache
 * would keep old code.
 */
export function RegisterServiceWorker() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {
      // No offline pass on this browser; everything else works as usual.
    });
  }, []);
  return null;
}
