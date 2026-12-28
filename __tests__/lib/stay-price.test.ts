import { describe, expect, it } from "vitest";
import { estimateQuote, festivalLine, gstNote, quoteTimeForDate, rupees } from "@/lib/stay-price";

describe("local price estimate (used only when the server quote is unavailable)", () => {
  it("charges per hour below the cap, with 5% GST for a day price up to Rs 7,500", () => {
    const q = estimateQuote(300_00, 2_000_00, 3)!;
    expect(q.basePaise).toBe(900_00);
    expect(q.capApplied).toBe(false);
    expect(q.gstRatePct).toBe(5);
    expect(q.totalPaise).toBe(945_00);
    expect(q.capFromHours).toBe(7);
  });

  it("never charges more than the full-day price for a stay under a day", () => {
    const q = estimateQuote(300_00, 2_000_00, 10)!;
    expect(q.basePaise).toBe(2_000_00);
    expect(q.capApplied).toBe(true);
  });

  it("charges whole days plus capped extra hours for longer stays", () => {
    const q = estimateQuote(300_00, 2_000_00, 26)!;
    expect(q.fullDays).toBe(1);
    expect(q.extraHours).toBe(2);
    expect(q.basePaise).toBe(2_600_00);
    expect(q.label).toBe("fullday");
  });

  it("tests the Rs 7,500 limit on the price charged: a short stay in an Rs 8,000 room is 5%, a full day 18%", () => {
    expect(estimateQuote(1_000_00, 8_000_00, 3)!.gstRatePct).toBe(5);
    expect(estimateQuote(1_000_00, 8_000_00, 24)!.gstRatePct).toBe(18);
    expect(estimateQuote(2_000_00, 8_000_00, 6)!.gstRatePct).toBe(18);
  });

  it("sells a day-only room in whole days only", () => {
    expect(estimateQuote(null, 2_000_00, 24)!.basePaise).toBe(2_000_00);
    expect(estimateQuote(null, 2_000_00, 5)).toBeNull();
  });

  it("formats rupees", () => {
    expect(rupees(123_456_00)).toBe("₹1,23,456");
  });
});

describe("festival prices", () => {
  it("names the festival and the usual price from the server's quote", () => {
    expect(festivalLine({ festival: { name: "Diwali 2027" }, normalTotalPaise: 105_000, totalPaise: 126_000 })).toBe("Diwali 2027 price. Usually ₹1,050.");
    expect(festivalLine({ festival: { name: "Diwali 2027" }, normalTotalPaise: null, totalPaise: 126_000 })).toBe("Diwali 2027 price.");
  });

  it("says nothing without a festival", () => {
    expect(festivalLine({ festival: null, normalTotalPaise: null, totalPaise: 63_000 })).toBeNull();
    expect(festivalLine(null)).toBeNull();
  });

  it("asks for the quote at noon IST on the chosen date", () => {
    expect(quoteTimeForDate("2027-10-29")).toBe("2027-10-29T06:30:00.000Z");
    expect(quoteTimeForDate("")).toBeUndefined();
  });
});

describe("gstNote", () => {
  it("says who charges the GST", () => {
    expect(gstNote({ gstAmountPaise: 30_00, gstPaidBy: "hotel" })).toBe("Includes ₹30 GST charged by the hotel");
    expect(gstNote({ gstAmountPaise: 30_00, gstPaidBy: "ezyhotels" })).toBe("Includes ₹30 GST, paid by EzyHotels for the hotel");
    expect(gstNote({ gstAmountPaise: 30_00 })).toBeNull();
  });
});
