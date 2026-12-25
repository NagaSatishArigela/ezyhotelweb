/**
 * Check-in times and the desk QR for guests.
 *
 * Hotels are in India, so every check-in time is an IST wall-clock time,
 * whatever time zone the guest's device is in. The server only accepts
 * check-ins on the hour or half hour, inside the hotel's check-in window
 * (6 AM to 10 PM unless the hotel has a night desk).
 */

const IST_OFFSET_MINUTES = 330;
const MINUTE_MS = 60_000;

export const SLOT_STEP_MINUTES = 30;
/** Default check-in window when the server does not send one. */
export const DEFAULT_CHECKIN_FROM = "06:00";
export const DEFAULT_CHECKIN_TO = "22:00";

/** "YYYY-MM-DD" for the IST calendar day of `now`. */
export function todayIst(now: Date = new Date()): string {
  return new Date(now.getTime() + IST_OFFSET_MINUTES * MINUTE_MS).toISOString().slice(0, 10);
}

/** "hh:mm AM/PM" label for minutes after midnight. */
export function slotLabel(minutesOfDay: number): string {
  const h24 = Math.floor(minutesOfDay / 60);
  const m = minutesOfDay % 60;
  const period = h24 >= 12 ? "PM" : "AM";
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${String(h12).padStart(2, "0")}:${String(m).padStart(2, "0")} ${period}`;
}

/** Minutes after midnight for an "hh:mm AM/PM" or "h:mm AM/PM" label, or null. */
export function labelMinutes(label: string): number | null {
  const match = /^(\d{1,2}):(\d{2})\s*(AM|PM)$/i.exec(label.trim());
  if (!match) return null;
  let h = Number(match[1]);
  const m = Number(match[2]);
  if (h < 1 || h > 12 || m > 59) return null;
  const pm = match[3].toUpperCase() === "PM";
  if (pm && h !== 12) h += 12;
  if (!pm && h === 12) h = 0;
  return h * 60 + m;
}

/** Normalises a server label such as "7:30 PM" to the panel's "07:30 PM". */
export function normaliseLabel(label: string): string | null {
  const minutes = labelMinutes(label);
  return minutes == null ? null : slotLabel(minutes);
}

/** True when the label starts on the hour or half hour. */
export function isOnHalfHour(label: string): boolean {
  const minutes = labelMinutes(label);
  return minutes != null && minutes % SLOT_STEP_MINUTES === 0;
}

function hhmmMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
}

/** UTC instant of an IST wall-clock check-in, or null for a bad date or label. */
export function istCheckInDate(date: string, label: string): Date | null {
  const minutes = labelMinutes(label);
  if (minutes == null || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  const midnightUtc = Date.parse(`${date}T00:00:00Z`);
  if (Number.isNaN(midnightUtc)) return null;
  return new Date(midnightUtc + (minutes - IST_OFFSET_MINUTES) * MINUTE_MS);
}

/**
 * Half-hour check-in times for an IST date inside the window, skipping times
 * that have already passed. `to` is the last allowed start time.
 */
export function checkinSlots(
  date: string,
  now: Date = new Date(),
  from: string = DEFAULT_CHECKIN_FROM,
  to: string = DEFAULT_CHECKIN_TO,
): string[] {
  const start = hhmmMinutes(from);
  const end = hhmmMinutes(to);
  const out: string[] = [];
  for (let m = Math.ceil(start / SLOT_STEP_MINUTES) * SLOT_STEP_MINUTES; m <= end; m += SLOT_STEP_MINUTES) {
    const label = slotLabel(m);
    const at = istCheckInDate(date, label);
    if (at && at.getTime() > now.getTime()) out.push(label);
  }
  return out;
}

/** One start time from GET /public/properties/:id/availability. */
export interface ServerSlot {
  startAt: string;
  label: string;
  maxHours: number;
  fromPricePaise: number;
}

/**
 * Start times the guest can pick for a stay of `hours`: the server's slots
 * where that stay still fits, on the half hour, in the panel's label format.
 */
export function slotsFromServer(slots: ServerSlot[], hours: number): string[] {
  const out: string[] = [];
  for (const slot of slots) {
    if (slot.maxHours < hours) continue;
    const label = normaliseLabel(slot.label);
    if (label && isOnHalfHour(label) && !out.includes(label)) out.push(label);
  }
  return out;
}

/** Keeps the current pick when it is still offered, otherwise the first time. */
export function keepOrFirst(current: string, options: string[]): string {
  return options.includes(current) ? current : options[0] ?? "";
}

export type DeskPass =
  | { kind: "qr"; value: string; bookingRef: string }
  | { kind: "reference"; bookingRef: string }
  | { kind: "checked_in" }
  | { kind: "none" };

/**
 * What the guest shows at the desk. Guests never check themselves in: the
 * hotel scans the booking QR. The QR is the server's one-time code; it is
 * cleared once used, so a checked-in booking shows no code. When the code is
 * missing the guest gives the booking reference instead (never a made-up QR,
 * which the desk scanner would refuse).
 */
export function deskPass(booking: { status: string; qrCode?: string | null; bookingRef: string }): DeskPass {
  if (booking.status === "checked_in") return { kind: "checked_in" };
  if (booking.status !== "confirmed") return { kind: "none" };
  const code = booking.qrCode?.trim();
  return code ? { kind: "qr", value: code, bookingRef: booking.bookingRef } : { kind: "reference", bookingRef: booking.bookingRef };
}

/** True once `at` is no longer in the future (checked when the guest books). */
export function hasStarted(at: Date, now: Date = new Date()): boolean {
  return !Number.isFinite(at.getTime()) || at.getTime() <= now.getTime();
}
