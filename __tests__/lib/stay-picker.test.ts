import { describe, expect, it } from "vitest";
import {
  bookingTimeParam,
  buildRuler,
  compareLengths,
  leaveAt,
  longestLine,
  nextStartFor,
  refundLine,
  startTimeAt,
  stayLengths,
  whenLabel,
} from "@/lib/stay-picker";

// Fri 1 Jan 2027, 11:00 AM IST
const now = new Date("2027-01-01T05:30:00Z");
const slot = (ist: string, maxHours: number) => ({
  startAt: new Date(`${ist}:00+05:30`).toISOString(),
  label: "",
  maxHours,
});

describe("stayLengths", () => {
  it("offers whole hours up to 12, then days, inside the server's limits", () => {
    expect(stayLengths(3, 168, "both")).toEqual([3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 24, 48, 72, 96, 120, 144, 168]);
    expect(stayLengths(2, 6, "hourly")).toEqual([2, 3, 4, 5, 6]);
    expect(stayLengths(24, 72, "fullday")).toEqual([24, 48, 72]);
    expect(stayLengths(1, 48, "hourly")).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  });
});

describe("times", () => {
  it("works out when the guest leaves and labels it in IST", () => {
    const leave = leaveAt("2027-01-01", "22:30", 3);
    expect(leave.toISOString()).toBe("2027-01-01T20:00:00.000Z");
    expect(whenLabel(leave)).toBe("Sat 1:30 AM");
    expect(whenLabel(leave, "2027-01-02")).toBe("1:30 AM");
  });

  it("writes the booking page's old time format", () => {
    expect(bookingTimeParam("13:30")).toBe("01:30 PM");
    expect(bookingTimeParam("00:00")).toBe("12:00 AM");
    expect(bookingTimeParam("12:00")).toBe("12:00 PM");
  });
});

describe("refundLine", () => {
  it("follows the server's 2-hour rule for short stays", () => {
    expect(refundLine(new Date("2027-01-01T06:30:00Z"), 3, now)).toBe("No refund: this stay starts within 2 hours.");
    expect(refundLine(new Date("2027-01-01T10:30:00Z"), 3, now)).toBe("Free cancellation until Fri 2:00 PM.");
  });

  it("follows the 24-hour rule for a day or more", () => {
    expect(refundLine(new Date("2027-01-01T10:30:00Z"), 24, now)).toBe(
      "Cancel and you get half back: this stay starts within 24 hours.",
    );
    expect(refundLine(new Date("2027-01-03T06:30:00Z"), 48, now)).toBe("Full refund until Sat 12:00 PM, then half back.");
  });
});

describe("start times from the server", () => {
  const slots = [slot("2027-01-01T13:30", 4), slot("2027-01-01T14:00", 3), slot("2027-01-01T21:30", 12)];

  it("finds the slot for a chosen time", () => {
    expect(startTimeAt(slots, "2027-01-01", "13:30")?.maxHours).toBe(4);
    expect(startTimeAt(slots, "2027-01-01", "15:00")).toBeNull();
  });

  it("suggests the next time the stay fits", () => {
    expect(nextStartFor(slots, new Date("2027-01-01T13:30:00+05:30"), 6)).toEqual({ date: "2027-01-01", time: "21:30" });
    expect(nextStartFor(slots, new Date("2027-01-01T13:30:00+05:30"), 24)).toBeNull();
  });

  it("says the longest stay", () => {
    expect(longestLine(slots[0])).toBe("The longest stay from 1:30 PM is 4 hours.");
    expect(longestLine(null)).toBeNull();
  });
});

describe("buildRuler", () => {
  it("lays out a day from 2 hours before arrival in half hours", () => {
    const slots = [slot("2027-01-01T13:30", 4), slot("2027-01-01T14:00", 3)];
    const r = buildRuler(slots, "2027-01-01", "13:30", 3, now, new Date("2027-01-02T00:00:00+05:30"));
    expect(r.cells).toHaveLength(48);
    // 11:30 AM to 1:30 PM: the first cell (11:30) has not passed at 11:00.
    expect(r.cells[0]).toBe("closed");
    expect(r.cells[4]).toBe("free");
    expect(r.cells[5]).toBe("free");
    expect(r.cells[6]).toBe("closed");
    // After midnight nothing was loaded.
    expect(r.cells[47]).toBe("unknown");
    expect(r.pick).toEqual({ left: 8.3, width: 12.5 });
    expect(r.ticks[0]).toEqual({ left: 0, label: "11:30 AM" });
  });

  it("marks times already past", () => {
    const r = buildRuler([], "2027-01-01", "12:00", 3, now);
    expect(r.cells[0]).toBe("past");
    expect(r.cells[1]).toBe("past");
    expect(r.cells[2]).toBe("closed");
  });
});

describe("compareLengths", () => {
  it("shows the usual lengths the hotel offers, plus the chosen one", () => {
    expect(compareLengths([3, 4, 5, 6, 12, 24], 4)).toEqual([3, 4, 6, 12, 24]);
    expect(compareLengths([1, 2, 3, 4], 2)).toEqual([2, 3]);
    expect(compareLengths([24, 48], 48)).toEqual([24, 48]);
  });
});
