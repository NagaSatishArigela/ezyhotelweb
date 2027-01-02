import { CITIES } from "@/lib/site";

/**
 * The guest's search, kept in the page address so Back and shared links keep
 * it: where, day, arrival time, stay length, filters and sort. All times are
 * India time (IST, UTC+5:30), which the server also uses for check-in rules.
 */

export const DEFAULT_CITY = "Visakhapatnam";
export const DEFAULT_HOURS = 3;
/** Hour choices on the Stay list; each hotel's own minimum stay still applies. */
export const HOUR_CHOICES = [1, 2, 3, 4, 5, 6, 8, 10, 12] as const;
/** Full-day choices: the server allows up to 7 days by default. */
export const DAY_CHOICES = [24, 48, 72, 96, 120, 144, 168] as const;
export const SEARCH_DAYS_AHEAD = 7;

const IST_OFFSET_MS = 330 * 60_000;
const HALF_HOUR_MS = 30 * 60_000;

export type StayMode = "hour" | "day";
export type SortChoice = "free" | "price_asc" | "price_desc" | "rating";

export interface Search {
  /** A known city, or null when the guest typed an area or hotel name. */
  city: string | null;
  /** Free text for an area or hotel name. */
  q: string | null;
  /** IST date, YYYY-MM-DD. */
  date: string;
  /** IST time on the hour or half hour, HH:MM (24-hour). */
  time: string;
  hours: number;
  mode: StayMode;
  freeOnly: boolean;
  couplesOnly: boolean;
  sort: SortChoice;
}

type Raw = Record<string, string | string[] | undefined>;

function first(raw: Raw, key: string): string | undefined {
  const v = raw[key];
  const s = Array.isArray(v) ? v[0] : v;
  return s?.trim() || undefined;
}

/** IST calendar date (YYYY-MM-DD) of an instant, plus whole days. */
export function istDate(at: Date, plusDays = 0): string {
  return new Date(at.getTime() + IST_OFFSET_MS + plusDays * 86_400_000).toISOString().slice(0, 10);
}

/** The next half hour from now, in IST. */
export function nextHalfHour(now: Date): { date: string; time: string } {
  const next = new Date(Math.ceil(now.getTime() / HALF_HOUR_MS) * HALF_HOUR_MS);
  const ist = new Date(next.getTime() + IST_OFFSET_MS).toISOString();
  return { date: ist.slice(0, 10), time: ist.slice(11, 16) };
}

/** The instant for an IST date and time. */
export function checkInInstant(date: string, time: string): Date {
  return new Date(`${date}T${time}:00+05:30`);
}

/** "1:30 PM" from "13:30". */
export function timeLabel(time: string): string {
  const [h, m] = time.split(":").map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}

/** "1:30 PM" for an instant, in IST. */
export function instantTimeLabel(at: Date | string): string {
  const iso = new Date(new Date(at).getTime() + IST_OFFSET_MS).toISOString();
  return timeLabel(iso.slice(11, 16));
}

/** "3 hours", "1 hour", "Full day", "2 days". */
export function stayLabel(hours: number): string {
  if (hours % 24 === 0 && hours >= 24) return hours === 24 ? "Full day" : `${hours / 24} days`;
  return hours === 1 ? "1 hour" : `${hours} hours`;
}

/** "for 3 hours", "for a full day", "for 2 days": words after a price. */
export function forStay(hours: number): string {
  if (hours === 24) return "for a full day";
  return `for ${stayLabel(hours)}`;
}

/** "Today", "Tomorrow" or "Mon 5 Jan" for an IST date. */
export function dayLabel(date: string, now: Date): string {
  if (date === istDate(now)) return "Today";
  if (date === istDate(now, 1)) return "Tomorrow";
  return new Intl.DateTimeFormat("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" })
    .format(new Date(`${date}T00:00:00Z`))
    .replace(",", "");
}

export function dayOptions(now: Date): { value: string; label: string }[] {
  return Array.from({ length: SEARCH_DAYS_AHEAD }, (_, i) => {
    const value = istDate(now, i);
    return { value, label: dayLabel(value, now) };
  });
}

/** Half-hour arrival times for a day; today starts at the next half hour. */
export function timeOptions(date: string, now: Date): { value: string; label: string }[] {
  const start = date === istDate(now) ? nextHalfHour(now) : null;
  const out: { value: string; label: string }[] = [];
  for (let m = 0; m < 24 * 60; m += 30) {
    const value = `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
    if (start && start.date === date && value < start.time) continue;
    if (start && start.date !== date) continue; // today has no times left
    out.push({ value, label: timeLabel(value) });
  }
  return out;
}

export function stayChoices(mode: StayMode): readonly number[] {
  return mode === "day" ? DAY_CHOICES : HOUR_CHOICES;
}

function knownCity(value: string): string | null {
  return CITIES.find((c) => c.toLowerCase() === value.toLowerCase()) ?? null;
}

/** Read a search from the page address, filling gaps with "next half hour, 3 hours, Visakhapatnam". */
export function parseSearch(raw: Raw, now: Date): Search {
  const where = first(raw, "where");
  let city = first(raw, "city") ?? null;
  let q = first(raw, "q") ?? null;
  if (where) {
    const known = knownCity(where);
    if (known) city = known;
    else q = where;
  }
  if (city) city = knownCity(city) ?? city;
  if (!city && !q) city = DEFAULT_CITY;

  const soonest = nextHalfHour(now);
  const lastDay = istDate(now, SEARCH_DAYS_AHEAD - 1);
  let date = first(raw, "day") ?? soonest.date;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date < soonest.date || date > lastDay) date = soonest.date;
  let time = first(raw, "at") ?? "";
  if (!/^([01]\d|2[0-3]):(00|30)$/.test(time)) time = date === soonest.date ? soonest.time : "12:00";
  if (checkInInstant(date, time).getTime() < checkInInstant(soonest.date, soonest.time).getTime()) {
    date = soonest.date;
    time = soonest.time;
  }

  const mode: StayMode = first(raw, "mode") === "day" ? "day" : "hour";
  const asked = Number(first(raw, "hours"));
  const choices = stayChoices(mode);
  const hours = (choices as readonly number[]).includes(asked) ? asked : mode === "day" ? 24 : DEFAULT_HOURS;

  const sortRaw = first(raw, "sort");
  const sort: SortChoice =
    sortRaw === "price_asc" || sortRaw === "price_desc" || sortRaw === "rating" ? sortRaw : "free";

  return {
    city,
    q,
    date,
    time,
    hours,
    mode,
    freeOnly: first(raw, "free") === "1",
    couplesOnly: first(raw, "couples") === "1",
    sort,
  };
}

/** Page address query for a search, leaving out defaults so links stay short. */
export function searchQuery(s: Search, change: Partial<Search> = {}): string {
  const next = { ...s, ...change };
  const p = new URLSearchParams();
  if (next.q) p.set("q", next.q);
  else if (next.city) p.set("city", next.city);
  p.set("day", next.date);
  p.set("at", next.time);
  if (next.mode === "day") p.set("mode", "day");
  p.set("hours", String(next.hours));
  if (next.freeOnly) p.set("free", "1");
  if (next.couplesOnly) p.set("couples", "1");
  if (next.sort !== "free") p.set("sort", next.sort);
  return p.toString();
}

export function searchPlace(s: Search): string {
  return s.q ?? s.city ?? DEFAULT_CITY;
}
