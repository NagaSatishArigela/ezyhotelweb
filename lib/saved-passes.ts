import type { Booking } from "@/lib/api";

/**
 * Passes saved on this device so they open without internet (handoff step
 * 8). Only what the front desk needs is kept: the reference, the check-in
 * code, times, status, price and the hotel's name and address.
 */
const STORE_KEY = "ezy_saved_passes";
/** A pass is dropped a week after the stay ends. */
const KEEP_AFTER_MS = 7 * 86_400_000;

export interface SavedPass {
  booking: Pick<
    Booking,
    | "id"
    | "bookingRef"
    | "propertyId"
    | "status"
    | "qrCode"
    | "checkInAt"
    | "checkOutAt"
    | "durationHours"
    | "totalAmountPaise"
    | "refundAmountPaise"
    | "paymentStatus"
  >;
  hotel: { name: string; address: string } | null;
  savedAt: string;
}

type Store = Record<string, SavedPass>;

function read(): Store {
  if (typeof window === "undefined") return {};
  try {
    const parsed = JSON.parse(window.localStorage.getItem(STORE_KEY) ?? "{}") as unknown;
    return parsed && typeof parsed === "object" ? (parsed as Store) : {};
  } catch {
    return {};
  }
}

export function savePass(booking: Booking, hotel: SavedPass["hotel"], now: Date = new Date()): void {
  const store = read();
  for (const [id, p] of Object.entries(store)) {
    if (!p?.booking?.checkOutAt || new Date(p.booking.checkOutAt).getTime() + KEEP_AFTER_MS < now.getTime()) delete store[id];
  }
  const keepHotel = hotel ?? store[booking.id]?.hotel ?? null;
  store[booking.id] = {
    booking: {
      id: booking.id,
      bookingRef: booking.bookingRef,
      propertyId: booking.propertyId,
      status: booking.status,
      qrCode: booking.qrCode ?? null,
      checkInAt: booking.checkInAt,
      checkOutAt: booking.checkOutAt,
      durationHours: booking.durationHours,
      totalAmountPaise: booking.totalAmountPaise,
      refundAmountPaise: booking.refundAmountPaise ?? null,
      paymentStatus: booking.paymentStatus,
    },
    hotel: keepHotel,
    savedAt: now.toISOString(),
  };
  try {
    window.localStorage.setItem(STORE_KEY, JSON.stringify(store));
  } catch {
    // A full or blocked store: the pass still works while online.
  }
}

export function savedPass(bookingId: string): SavedPass | null {
  return read()[bookingId] ?? null;
}

/** Saved passes for stays that haven't ended, soonest first. */
export function savedPasses(now: Date = new Date()): SavedPass[] {
  return Object.values(read())
    .filter((p) => p?.booking && new Date(p.booking.checkOutAt).getTime() > now.getTime() && ["confirmed", "checked_in"].includes(p.booking.status))
    .sort((a, b) => a.booking.checkInAt.localeCompare(b.booking.checkInAt));
}
