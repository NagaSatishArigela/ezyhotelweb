import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Booking } from "@/lib/api";
import { savePass, savedPass, savedPasses } from "@/lib/saved-passes";

function storage() {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
}

const base = {
  id: "b1",
  bookingRef: "EZY-B-1",
  propertyId: "p1",
  status: "confirmed",
  qrCode: "qr-1",
  checkInAt: "2027-01-05T08:00:00.000Z",
  checkOutAt: "2027-01-05T11:00:00.000Z",
  durationHours: 3,
  totalAmountPaise: 89900,
  refundAmountPaise: null,
  paymentStatus: "paid",
  guestPhone: "9848012345",
} as unknown as Booking;

describe("saved passes", () => {
  beforeEach(() => vi.stubGlobal("window", { localStorage: storage() }));
  afterEach(() => vi.unstubAllGlobals());

  it("keeps what the desk needs, and not the guest's number", () => {
    savePass(base, { name: "Tidewater Rooms", address: "RK Beach" }, new Date("2027-01-04T00:00:00Z"));
    const p = savedPass("b1")!;
    expect(p.booking).toMatchObject({ bookingRef: "EZY-B-1", qrCode: "qr-1" });
    expect(p.booking).not.toHaveProperty("guestPhone");
    expect(p.hotel?.name).toBe("Tidewater Rooms");
  });

  it("keeps the hotel when a later save had none, and lists only stays still to come", () => {
    savePass(base, { name: "Tidewater Rooms", address: "" }, new Date("2027-01-04T00:00:00Z"));
    savePass({ ...base, status: "checked_in" } as Booking, null, new Date("2027-01-05T09:00:00Z"));
    expect(savedPass("b1")!.hotel?.name).toBe("Tidewater Rooms");
    expect(savedPasses(new Date("2027-01-05T09:00:00Z"))).toHaveLength(1);
    expect(savedPasses(new Date("2027-01-05T12:00:00Z"))).toHaveLength(0);
  });

  it("drops passes a week after the stay", () => {
    savePass(base, null, new Date("2027-01-04T00:00:00Z"));
    savePass({ ...base, id: "b2" } as Booking, null, new Date("2027-01-20T00:00:00Z"));
    expect(savedPass("b1")).toBeNull();
    expect(savedPass("b2")).not.toBeNull();
  });
});
