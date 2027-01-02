"use client";

import { useSyncExternalStore } from "react";
import { guestToken } from "@/lib/guest-bookings";
import type { BookingAccess } from "@/lib/booking-access";
import { useAppSelector } from "@/store/hooks";
import { selectAccessToken, selectUser } from "@/store/selectors/authSelectors";

const NOT_READ = "\u0000not-read";

function subscribe(onChange: () => void): () => void {
  window.addEventListener("storage", onChange);
  return () => window.removeEventListener("storage", onChange);
}

/**
 * How this browser can open a booking: the private token saved when a guest
 * with no account booked it here, else the signed-in session. "checking"
 * until the browser's storage has been read; "none" when neither is here.
 */
export function useBookingAccess(bookingId: string): BookingAccess | "checking" | "none" {
  const user = useAppSelector(selectUser);
  const accessToken = useAppSelector(selectAccessToken);
  const token = useSyncExternalStore(
    subscribe,
    () => guestToken(bookingId),
    () => NOT_READ,
  );

  if (token === NOT_READ) return "checking";
  if (token) return { kind: "guest", token };
  if (accessToken) return { kind: "account", accessToken };
  // Signed in, but the session is still being restored after a reload.
  if (user) return "checking";
  return "none";
}
