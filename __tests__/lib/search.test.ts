import { describe, expect, it } from "vitest";
import {
  checkInInstant,
  dayLabel,
  istDate,
  nextHalfHour,
  parseSearch,
  searchQuery,
  stayLabel,
  timeLabel,
  timeOptions,
} from "@/lib/search";

// 2027-01-02 08:10 UTC is 1:40 PM IST on Saturday.
const NOW = new Date("2027-01-02T08:10:00.000Z");

describe("times in India", () => {
  it("rounds up to the next half hour in IST", () => {
    expect(nextHalfHour(NOW)).toEqual({ date: "2027-01-02", time: "14:00" });
    expect(nextHalfHour(new Date("2027-01-02T18:20:00.000Z"))).toEqual({ date: "2027-01-03", time: "00:00" });
  });

  it("turns an IST date and time into the right instant", () => {
    expect(checkInInstant("2027-01-02", "13:30").toISOString()).toBe("2027-01-02T08:00:00.000Z");
  });

  it("labels days, times and stays", () => {
    expect(dayLabel("2027-01-02", NOW)).toBe("Today");
    expect(dayLabel("2027-01-03", NOW)).toBe("Tomorrow");
    expect(dayLabel("2027-01-04", NOW)).toBe("Mon 4 Jan");
    expect(timeLabel("00:30")).toBe("12:30 AM");
    expect(timeLabel("13:30")).toBe("1:30 PM");
    expect(stayLabel(1)).toBe("1 hour");
    expect(stayLabel(3)).toBe("3 hours");
    expect(stayLabel(24)).toBe("Full day");
    expect(stayLabel(48)).toBe("2 days");
  });

  it("starts today's arrival list at the next half hour", () => {
    const today = timeOptions("2027-01-02", NOW);
    expect(today[0]).toEqual({ value: "14:00", label: "2:00 PM" });
    expect(timeOptions("2027-01-03", NOW)).toHaveLength(48);
  });

  it("gives the IST date, which is ahead of UTC late in the evening", () => {
    expect(istDate(new Date("2027-01-02T19:00:00.000Z"))).toBe("2027-01-03");
  });
});

describe("parseSearch", () => {
  it("fills in Visakhapatnam, the next half hour and 3 hours", () => {
    expect(parseSearch({}, NOW)).toEqual({
      city: "Visakhapatnam",
      q: null,
      date: "2027-01-02",
      time: "14:00",
      hours: 3,
      mode: "hour",
      freeOnly: false,
      couplesOnly: false,
      sort: "free",
    });
  });

  it("reads a known city from the Where box, and anything else as an area or name", () => {
    expect(parseSearch({ where: "hyderabad" }, NOW).city).toBe("Hyderabad");
    const area = parseSearch({ where: "RK Beach" }, NOW);
    expect(area.q).toBe("RK Beach");
    expect(area.city).toBeNull();
  });

  it("moves a past time to the next half hour and ignores times off the half hour", () => {
    expect(parseSearch({ day: "2027-01-02", at: "09:00" }, NOW).time).toBe("14:00");
    expect(parseSearch({ day: "2027-01-03", at: "09:15" }, NOW).time).toBe("12:00");
    expect(parseSearch({ day: "2027-01-03", at: "09:30" }, NOW).time).toBe("09:30");
  });

  it("accepts only the listed stay lengths for each mode", () => {
    expect(parseSearch({ hours: "7" }, NOW).hours).toBe(3);
    expect(parseSearch({ hours: "12" }, NOW).hours).toBe(12);
    expect(parseSearch({ mode: "day", hours: "48" }, NOW)).toEqual(expect.objectContaining({ mode: "day", hours: 48 }));
    expect(parseSearch({ mode: "day", hours: "3" }, NOW).hours).toBe(24);
  });

  it("keeps a day inside the next week", () => {
    expect(parseSearch({ day: "2027-02-01" }, NOW).date).toBe("2027-01-02");
  });

  it("round-trips through the page address", () => {
    const s = parseSearch({ city: "Pune", day: "2027-01-03", at: "10:00", hours: "6", free: "1", sort: "price_asc" }, NOW);
    const again = parseSearch(Object.fromEntries(new URLSearchParams(searchQuery(s))), NOW);
    expect(again).toEqual(s);
  });
});
