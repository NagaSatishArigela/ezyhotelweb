import type { StayQuote } from "./api";

/**
 * Local price estimate, used only when the server's quote endpoint can't be
 * reached (for example an older server). It follows the server's default
 * rules: per-hour price capped at the full-day price, whole days for longer
 * stays, and GST by the government's slab on the value actually charged
 * per room per day (5% up to Rs 7,500, otherwise 18%; a stay under a day is
 * tested on its own price). The server's quote is what the guest pays.
 */
const HOURS_PER_DAY = 24;
const GST_THRESHOLD_PAISE = 7_500_00;
const GST_LOW_PCT = 5;
const GST_HIGH_PCT = 18;

export function estimateQuote(hourlyRatePaise: number | null, fulldayRatePaise: number | null, hours: number): StayQuote | null {
  if (!Number.isInteger(hours) || hours < 1) return null;
  const fullDays = Math.floor(hours / HOURS_PER_DAY);
  const extraHours = hours % HOURS_PER_DAY;
  let basePaise: number;
  let capApplied = false;
  if (hourlyRatePaise == null) {
    if (fulldayRatePaise == null || extraHours !== 0) return null;
    basePaise = fullDays * fulldayRatePaise;
  } else if (fulldayRatePaise == null) {
    basePaise = hours * hourlyRatePaise;
  } else {
    const extra = extraHours * hourlyRatePaise;
    capApplied = extra > fulldayRatePaise;
    basePaise = fullDays * fulldayRatePaise + Math.min(extra, fulldayRatePaise);
  }
  const perDayPaise = fullDays > 0 ? (fulldayRatePaise ?? basePaise / fullDays) : basePaise;
  const gstRatePct = perDayPaise <= GST_THRESHOLD_PAISE ? GST_LOW_PCT : GST_HIGH_PCT;
  const gstPaise = Math.round((basePaise * gstRatePct) / 100);
  const capFromHours =
    hourlyRatePaise && fulldayRatePaise && Math.ceil(fulldayRatePaise / hourlyRatePaise) < HOURS_PER_DAY
      ? Math.ceil(fulldayRatePaise / hourlyRatePaise)
      : null;
  return {
    hours, fullDays, extraHours, basePaise, capApplied,
    label: hours >= HOURS_PER_DAY ? "fullday" : "hourly",
    gstRatePct, gstPaise, totalPaise: basePaise + gstPaise, capFromHours,
  };
}

/** "₹1,234" from paise, rounded to whole rupees. */
export function rupees(paise: number): string {
  return `₹${Math.round(paise / 100).toLocaleString("en-IN")}`;
}

/**
 * The festival line under a price: "Diwali price. Usually ₹1,050." Only from
 * the server's quote (the local estimate never knows festival dates).
 */
export function festivalLine(quote: Pick<StayQuote, "festival" | "normalTotalPaise" | "totalPaise"> | null | undefined): string | null {
  if (!quote?.festival?.name) return null;
  const usual = quote.normalTotalPaise != null && quote.normalTotalPaise !== quote.totalPaise ? ` Usually ${rupees(quote.normalTotalPaise)}.` : "";
  return `${quote.festival.name} price.${usual}`;
}

/** Noon IST on a date: any time that day prices the same, so the quote can follow the date. */
export function quoteTimeForDate(date: string): string | undefined {
  return /^\d{4}-\d{2}-\d{2}$/.test(date) ? new Date(`${date}T12:00:00+05:30`).toISOString() : undefined;
}

/**
 * One line on who charges the booking's GST, for the guest's receipt: the
 * hotel itself, or EzyHotels on the hotel's behalf (GST section 9(5), when
 * the hotel isn't registered).
 */
export function gstNote(b: { gstAmountPaise: number; gstPaidBy?: "hotel" | "ezyhotels" | null }): string | null {
  const gst = rupees(b.gstAmountPaise);
  if (b.gstPaidBy === "hotel") return `Includes ${gst} GST charged by the hotel`;
  if (b.gstPaidBy === "ezyhotels") return `Includes ${gst} GST, paid by EzyHotels for the hotel`;
  return null;
}
