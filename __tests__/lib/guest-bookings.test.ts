import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { forgetGuestToken, guestBookingIds, guestToken, newIdempotencyKey, saveGuestToken } from "@/lib/guest-bookings";

function fakeStorage() {
  const m = new Map<string, string>();
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
  };
}

describe("guest booking tokens", () => {
  beforeEach(() => vi.stubGlobal("window", { localStorage: fakeStorage() }));
  afterEach(() => vi.unstubAllGlobals());

  it("keeps one token per booking, newest first, and forgets on request", () => {
    saveGuestToken("b1", "t1", new Date("2027-01-01T00:00:00Z"));
    saveGuestToken("b2", "t2", new Date("2027-01-02T00:00:00Z"));
    expect(guestToken("b1")).toBe("t1");
    expect(guestToken("b3")).toBeNull();
    expect(guestBookingIds()).toEqual(["b2", "b1"]);
    forgetGuestToken("b1");
    expect(guestToken("b1")).toBeNull();
  });

  it("drops tokens older than about four months", () => {
    saveGuestToken("old", "t0", new Date("2026-08-01T00:00:00Z"));
    saveGuestToken("new", "t1", new Date("2027-01-02T00:00:00Z"));
    expect(guestToken("old")).toBeNull();
    expect(guestToken("new")).toBe("t1");
  });

  it("survives a broken store", () => {
    window.localStorage.setItem("ezy_guest_bookings", "{not json");
    expect(guestToken("b1")).toBeNull();
    saveGuestToken("b1", "t1");
    expect(guestToken("b1")).toBe("t1");
  });

  it("makes idempotency keys the server accepts", () => {
    const a = newIdempotencyKey();
    expect(a).toMatch(/^[A-Za-z0-9_-]{16,100}$/);
    expect(newIdempotencyKey()).not.toBe(a);
  });
});
