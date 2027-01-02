import { describe, expect, it } from "vitest";
import { ApiError } from "@/lib/api";
import { holdLeft, refundSentence, stateAfterPayError, stateOfBooking } from "@/lib/payment-state";
import { rupees } from "@/lib/stay-price";

const now = new Date("2027-01-03T10:05:00.000Z");

describe("payment state", () => {
  it("reads a paid booking as paid", () => {
    expect(stateOfBooking({ status: "confirmed", cancelReason: null }, now)).toBe("paid");
    expect(stateOfBooking({ status: "checked_in", cancelReason: null }, now)).toBe("paid");
  });

  it("waits while the hold runs, and reads an ended hold as expired", () => {
    expect(stateOfBooking({ status: "pending_payment", cancelReason: null, holdUntil: "2027-01-03T10:10:00.000Z" }, now)).toBe("waiting");
    expect(stateOfBooking({ status: "pending_payment", cancelReason: null, holdUntil: "2027-01-03T10:00:00.000Z" }, now)).toBe("expired");
    expect(stateOfBooking({ status: "cancelled", cancelReason: "payment_timeout" }, now)).toBe("expired");
    expect(stateOfBooking({ status: "cancelled", cancelReason: "guest_cancelled" }, now)).toBe("cancelled");
  });

  it("a refusal is a decline; no answer or a server error is unsure, so the guest doesn't pay twice", () => {
    expect(stateAfterPayError(new ApiError(400, "Payment verification failed."))).toBe("failed");
    expect(stateAfterPayError(new ApiError(502, "Bad gateway"))).toBe("unsure");
    expect(stateAfterPayError(new TypeError("Failed to fetch"))).toBe("unsure");
    expect(stateAfterPayError(new DOMException("timed out", "TimeoutError"))).toBe("unsure");
  });

  it("shows the time left on the hold", () => {
    expect(holdLeft("2027-01-03T10:09:41.000Z", now)).toBe("4:41");
    expect(holdLeft("2027-01-03T10:05:00.000Z", now)).toBeNull();
    expect(holdLeft(null, now)).toBeNull();
  });

  it("says the server's refund in words", () => {
    expect(refundSentence({ refundAmountPaise: 89900, totalAmountPaise: 89900 }, rupees)).toBe("You get all ₹899 back.");
    expect(refundSentence({ refundAmountPaise: 112000, totalAmountPaise: 224000 }, rupees)).toBe("You get ₹1,120 back, half of what you paid.");
    expect(refundSentence({ refundAmountPaise: 0, totalAmountPaise: 89900 }, rupees)).toMatch(/^You won't get any money back/);
  });
});
