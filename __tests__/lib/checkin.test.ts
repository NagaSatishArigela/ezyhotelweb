import { describe, expect, it } from "vitest";
import {
  checkinSlots, deskPass, isOnHalfHour, istCheckInDate, keepOrFirst, labelMinutes,
  normaliseLabel, slotsFromServer, todayIst,
} from "@/lib/checkin";

describe("check-in times", () => {
  it("offers every half hour from 6 AM to 10 PM on a future day", () => {
    const slots = checkinSlots("2027-01-10", new Date("2027-01-01T00:00:00Z"));
    expect(slots[0]).toBe("06:00 AM");
    expect(slots[1]).toBe("06:30 AM");
    expect(slots.at(-1)).toBe("10:00 PM");
    expect(slots).toHaveLength(33);
    expect(slots.every(isOnHalfHour)).toBe(true);
  });

  it("drops times that have already passed today, by the hotel's IST clock", () => {
    // 10:10 AM IST
    const now = new Date("2027-01-10T04:40:00Z");
    const slots = checkinSlots("2027-01-10", now);
    expect(slots[0]).toBe("10:30 AM");
    expect(slots).not.toContain("10:00 AM");
  });

  it("has nothing left after 10 PM IST", () => {
    expect(checkinSlots("2027-01-10", new Date("2027-01-10T16:31:00Z"))).toEqual([]);
  });

  it("reads the IST day even when the device clock is still on the previous UTC day", () => {
    // 1:00 AM IST on Jan 11 is 7:30 PM UTC on Jan 10.
    expect(todayIst(new Date("2027-01-10T19:30:00Z"))).toBe("2027-01-11");
  });

  it("turns an IST wall-clock time into the right UTC instant", () => {
    expect(istCheckInDate("2027-01-10", "07:30 PM")?.toISOString()).toBe("2027-01-10T14:00:00.000Z");
    expect(istCheckInDate("2027-01-10", "12:00 AM")?.toISOString()).toBe("2027-01-09T18:30:00.000Z");
    expect(istCheckInDate("2027-01-10", "noon")).toBeNull();
    expect(istCheckInDate("10/01/2027", "07:30 PM")).toBeNull();
  });

  it("refuses times off the hour or half hour", () => {
    expect(isOnHalfHour("07:15 PM")).toBe(false);
    expect(isOnHalfHour("7:30 PM")).toBe(true);
    expect(labelMinutes("13:00 PM")).toBeNull();
  });

  it("uses the server's start times where the whole stay still fits", () => {
    const slots = [
      { startAt: "", label: "6:00 PM", maxHours: 12, fromPricePaise: 0 },
      { startAt: "", label: "6:30 PM", maxHours: 3, fromPricePaise: 0 },
      { startAt: "", label: "6:45 PM", maxHours: 12, fromPricePaise: 0 },
      { startAt: "", label: "7:00 PM", maxHours: 6, fromPricePaise: 0 },
    ];
    expect(slotsFromServer(slots, 4)).toEqual(["06:00 PM", "07:00 PM"]);
    expect(normaliseLabel("7:00 PM")).toBe("07:00 PM");
  });

  it("keeps the guest's pick when it is still offered", () => {
    expect(keepOrFirst("07:00 PM", ["06:00 PM", "07:00 PM"])).toBe("07:00 PM");
    expect(keepOrFirst("12:00 PM", ["06:00 PM", "07:00 PM"])).toBe("06:00 PM");
    expect(keepOrFirst("12:00 PM", [])).toBe("");
  });
});

describe("desk pass", () => {
  it("shows the server's one-time QR for a confirmed booking", () => {
    expect(deskPass({ status: "confirmed", qrCode: "a1b2", bookingRef: "EZY-1" })).toEqual({ kind: "qr", value: "a1b2", bookingRef: "EZY-1" });
  });

  it("never makes up a QR the desk would refuse", () => {
    expect(deskPass({ status: "confirmed", qrCode: null, bookingRef: "EZY-1" })).toEqual({ kind: "reference", bookingRef: "EZY-1" });
    expect(deskPass({ status: "confirmed", qrCode: "  ", bookingRef: "EZY-1" }).kind).toBe("reference");
  });

  it("shows no code once checked in, or before the booking is confirmed", () => {
    expect(deskPass({ status: "checked_in", qrCode: null, bookingRef: "EZY-1" })).toEqual({ kind: "checked_in" });
    expect(deskPass({ status: "pending_payment", qrCode: "x", bookingRef: "EZY-1" })).toEqual({ kind: "none" });
    expect(deskPass({ status: "cancelled", qrCode: "x", bookingRef: "EZY-1" })).toEqual({ kind: "none" });
  });
});
