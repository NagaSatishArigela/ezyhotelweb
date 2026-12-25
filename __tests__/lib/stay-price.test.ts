import { describe, expect, it } from "vitest";
import { estimateQuote, rupees } from "@/lib/stay-price";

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

  it("uses 18% GST above Rs 7,500 a day", () => {
    expect(estimateQuote(1_000_00, 8_000_00, 3)!.gstRatePct).toBe(18);
  });

  it("sells a day-only room in whole days only", () => {
    expect(estimateQuote(null, 2_000_00, 24)!.basePaise).toBe(2_000_00);
    expect(estimateQuote(null, 2_000_00, 5)).toBeNull();
  });

  it("formats rupees", () => {
    expect(rupees(123_456_00)).toBe("₹1,23,456");
  });
});
