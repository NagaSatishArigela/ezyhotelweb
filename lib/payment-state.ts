import { ApiError, type Booking } from "@/lib/api";

/**
 * What the payment page shows. Four states are problems the guest can act on
 * (design: pay-waiting, pay-failed, pay-expired, pay-unsure).
 * - waiting: the order is made; the guest approves it in their UPI app or bank.
 * - failed: the bank declined it; the room is still held.
 * - expired: the hold ended before payment; nothing was charged.
 * - unsure: we couldn't hear back; money may have left, so don't pay again.
 */
export type PayState = "waiting" | "failed" | "expired" | "unsure" | "paid" | "cancelled";

const PAID = new Set(["confirmed", "checked_in", "completed"]);

/** The state a booking itself shows, read fresh from the server. */
export function stateOfBooking(b: Pick<Booking, "status" | "cancelReason" | "holdUntil">, now: Date = new Date()): PayState {
  if (PAID.has(b.status)) return "paid";
  if (b.status === "pending_payment") {
    return b.holdUntil && new Date(b.holdUntil).getTime() <= now.getTime() ? "expired" : "waiting";
  }
  if (b.status === "cancelled" && b.cancelReason === "payment_timeout") return "expired";
  return "cancelled";
}

/**
 * What a failed payment call means. A refusal from the server (400: the
 * bank's answer didn't check out) is a decline. No answer at all, or a server
 * error, means we don't know, so the guest must not pay twice.
 */
export function stateAfterPayError(err: unknown): "failed" | "unsure" {
  if (err instanceof ApiError && err.status >= 400 && err.status < 500) return "failed";
  return "unsure";
}

/** Minutes and seconds left on the hold, as "9:41", or null once it has ended. */
export function holdLeft(holdUntil: string | null | undefined, now: Date): string | null {
  if (!holdUntil) return null;
  const ms = new Date(holdUntil).getTime() - now.getTime();
  if (ms <= 0) return null;
  const s = Math.ceil(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/** What cancelling gives back, from the server's cancel preview. */
export function refundSentence(p: { refundAmountPaise: number; totalAmountPaise: number }, rupees: (paise: number) => string): string {
  if (p.refundAmountPaise <= 0) return "You won't get any money back: this stay starts too soon for a refund.";
  if (p.refundAmountPaise < p.totalAmountPaise) return `You get ${rupees(p.refundAmountPaise)} back, half of what you paid.`;
  return `You get all ${rupees(p.refundAmountPaise)} back.`;
}
