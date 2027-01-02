"use client";

import { useMemo, useSyncExternalStore } from "react";
import type { SavedPass } from "@/lib/saved-passes";

const KEY = "ezy_saved_passes";

function subscribe(onChange: () => void): () => void {
  window.addEventListener("storage", onChange);
  return () => window.removeEventListener("storage", onChange);
}

/** This device's saved copy of a pass, or null (always null on the server). */
export function useSavedPass(bookingId: string): SavedPass | null {
  // The raw text is the snapshot, so React sees a stable value between reads.
  const raw = useSyncExternalStore(
    subscribe,
    () => {
      try {
        const all = JSON.parse(window.localStorage.getItem(KEY) ?? "{}") as Record<string, unknown>;
        return all[bookingId] ? JSON.stringify(all[bookingId]) : "";
      } catch {
        return "";
      }
    },
    () => "",
  );
  return useMemo(() => (raw ? (JSON.parse(raw) as SavedPass) : null), [raw]);
}
