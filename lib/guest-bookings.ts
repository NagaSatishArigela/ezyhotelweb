/**
 * Private booking tokens for guests who book with no account. The server
 * returns a token once, when the booking is made; it is kept in this browser
 * only, one per booking, and sent as a header (never in a link). Whoever holds
 * it can open and pay for that one booking, so it is never logged or shown.
 */

const STORE_KEY = "ezy_guest_bookings";

interface StoredBooking {
  token: string;
  /** When it was saved, so old entries can be dropped. */
  savedAt: string;
}

type Store = Record<string, StoredBooking>;

/** Kept about four months: longer than the 90 days ahead a stay can be booked. */
const KEEP_DAYS = 120;

function read(): Store {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(STORE_KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : {};
    return parsed && typeof parsed === "object" ? (parsed as Store) : {};
  } catch {
    return {};
  }
}

function write(store: Store): void {
  try {
    window.localStorage.setItem(STORE_KEY, JSON.stringify(store));
  } catch {
    // Private mode or a full store: the booking still works on this page.
  }
}

export function saveGuestToken(bookingId: string, token: string, now: Date = new Date()): void {
  const store = read();
  const cutoff = now.getTime() - KEEP_DAYS * 86_400_000;
  for (const [id, entry] of Object.entries(store)) {
    if (!entry?.savedAt || new Date(entry.savedAt).getTime() < cutoff) delete store[id];
  }
  store[bookingId] = { token, savedAt: now.toISOString() };
  write(store);
}

export function guestToken(bookingId: string): string | null {
  const entry = read()[bookingId];
  return typeof entry?.token === "string" && entry.token ? entry.token : null;
}

/** Booking ids this browser holds a token for, newest first. */
export function guestBookingIds(): string[] {
  return Object.entries(read())
    .sort(([, a], [, b]) => (b.savedAt ?? "").localeCompare(a.savedAt ?? ""))
    .map(([id]) => id);
}

export function forgetGuestToken(bookingId: string): void {
  const store = read();
  delete store[bookingId];
  write(store);
}

/** A new key for one checkout, so a double-tapped Pay books once. */
export function newIdempotencyKey(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return Array.from({ length: 32 }, () => Math.floor(Math.random() * 16).toString(16)).join("");
}
