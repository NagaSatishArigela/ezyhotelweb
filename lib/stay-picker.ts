import type { PublicBookingPolicy } from "@/lib/api";
import { checkInInstant, instantTimeLabel, istDate, stayLabel } from "@/lib/search";

/**
 * Pure helpers for the hotel page's time picker. Every number here comes
 * from the server (its availability and quote); these only lay them out.
 */

const HOUR_MS = 3_600_000;
const HALF_HOUR_MS = 1_800_000;
const IST_OFFSET_MS = 330 * 60_000;
/** Under 24 hours, a stay can be refunded only if cancelled this long before arrival (server rule). */
export const FREE_CANCEL_HOURS = 2;
/** 24 hours or more: full refund this long before arrival, then half (server rule). */
export const LONG_STAY_FULL_REFUND_HOURS = 24;
/** The ruler shows a day, from 2 hours before arrival. */
const RULER_HOURS = 24;
const RULER_BEFORE_HOURS = 2;

export interface ServerStartTime {
  startAt: string;
  label: string;
  maxHours: number;
}

/**
 * Stay lengths a guest may pick: whole hours from the hotel's minimum up to
 * 12, then full days, inside the server's limits for this room type.
 */
export function stayLengths(minHours: number, maxHours: number, policy: PublicBookingPolicy | null): number[] {
  const out: number[] = [];
  const hourly = policy !== "fullday" && minHours < 24;
  if (hourly) for (let h = Math.max(1, minHours); h <= Math.min(12, maxHours); h++) out.push(h);
  if (policy !== "hourly") for (let h = 24; h <= Math.min(maxHours, 168); h += 24) out.push(h);
  return out;
}

/** Up to five lengths to compare: 3, 6, 12 hours and a day where offered, plus the chosen one. */
export function compareLengths(lengths: number[], stay: number): number[] {
  const picks = [3, 6, 12, 24].filter((h) => lengths.includes(h));
  if (lengths.includes(stay)) picks.push(stay);
  return [...new Set(picks)].sort((a, b) => a - b).slice(0, 5);
}

/** The instant a stay ends. */
export function leaveAt(date: string, time: string, hours: number): Date {
  return new Date(checkInInstant(date, time).getTime() + hours * HOUR_MS);
}

/**
 * "Fri 4:30 PM", or "4:30 PM" when it is the same day as `sameDayAs`.
 * Stays are booked at most a week ahead, so the weekday is enough.
 */
export function whenLabel(at: Date, sameDayAs?: string): string {
  const date = istDate(at);
  const time = instantTimeLabel(at);
  if (sameDayAs && date === sameDayAs) return time;
  const day = new Intl.DateTimeFormat("en-IN", { weekday: "short", timeZone: "UTC" }).format(new Date(`${date}T00:00:00Z`));
  return `${day} ${time}`;
}

/** What cancelling would give back, said before payment. */
export function refundLine(checkIn: Date, hours: number, now: Date): string {
  const lead = checkIn.getTime() - now.getTime();
  if (hours < 24) {
    if (lead < FREE_CANCEL_HOURS * HOUR_MS) return "No refund: this stay starts within 2 hours.";
    return `Free cancellation until ${whenLabel(new Date(checkIn.getTime() - FREE_CANCEL_HOURS * HOUR_MS))}.`;
  }
  if (lead < LONG_STAY_FULL_REFUND_HOURS * HOUR_MS) return "Cancel and you get half back: this stay starts within 24 hours.";
  return `Full refund until ${whenLabel(new Date(checkIn.getTime() - LONG_STAY_FULL_REFUND_HOURS * HOUR_MS))}, then half back.`;
}

/** The server's start time for an IST date and time, if a stay can start then. */
export function startTimeAt(slots: ServerStartTime[], date: string, time: string): ServerStartTime | null {
  const at = checkInInstant(date, time).getTime();
  return slots.find((s) => new Date(s.startAt).getTime() === at) ?? null;
}

/** The first start time from `after` at which `hours` fit, as IST date and time. */
export function nextStartFor(slots: ServerStartTime[], after: Date, hours: number): { date: string; time: string } | null {
  const s = slots
    .filter((x) => new Date(x.startAt).getTime() >= after.getTime() && x.maxHours >= hours)
    .sort((a, b) => Date.parse(a.startAt) - Date.parse(b.startAt))[0];
  if (!s) return null;
  const iso = new Date(Date.parse(s.startAt) + IST_OFFSET_MS).toISOString();
  return { date: iso.slice(0, 10), time: iso.slice(11, 16) };
}

export type RulerCell = "past" | "free" | "closed" | "unknown";

export interface Ruler {
  from: Date;
  cells: RulerCell[];
  /** The chosen stay as a share of the ruler, in percent. */
  pick: { left: number; width: number };
  ticks: { left: number; label: string }[];
}

/**
 * A day around the chosen arrival, in half hours: past, a time a stay can
 * start (the server listed it), or not (booked, or the desk is closed).
 */
export function buildRuler(slots: ServerStartTime[], date: string, time: string, hours: number, now: Date, loadedUntil?: Date): Ruler {
  const arrive = checkInInstant(date, time).getTime();
  const from = new Date(arrive - RULER_BEFORE_HOURS * HOUR_MS);
  const starts = new Set(slots.map((s) => Date.parse(s.startAt)));
  const cells: RulerCell[] = [];
  for (let t = from.getTime(); t < from.getTime() + RULER_HOURS * HOUR_MS; t += HALF_HOUR_MS) {
    const unloaded = loadedUntil != null && t >= loadedUntil.getTime();
    cells.push(t + HALF_HOUR_MS <= now.getTime() ? "past" : starts.has(t) ? "free" : unloaded ? "unknown" : "closed");
  }
  const span = RULER_HOURS * HOUR_MS;
  const pct = (ms: number) => Math.round((ms / span) * 1000) / 10;
  const left = pct(arrive - from.getTime());
  const width = Math.min(pct(hours * HOUR_MS), 100 - left);
  const ticks: Ruler["ticks"] = [];
  for (let h = 0; h <= RULER_HOURS; h += 6) {
    const at = new Date(from.getTime() + h * HOUR_MS);
    ticks.push({ left: pct(h * HOUR_MS), label: instantTimeLabel(at).replace(":00", "") });
  }
  return { from, cells, pick: { left, width }, ticks };
}

/** "The longest stay from 1:30 PM is 4 hours." */
export function longestLine(slot: ServerStartTime | null): string | null {
  if (!slot) return null;
  return `The longest stay from ${instantTimeLabel(slot.startAt)} is ${stayLabel(slot.maxHours).toLowerCase()}.`;
}

/** The booking page still reads the time as "hh:mm AM/PM". */
export function bookingTimeParam(time: string): string {
  const [h, m] = time.split(":").map(Number);
  return `${String(h % 12 || 12).padStart(2, "0")}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}
