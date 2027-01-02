import { describe, expect, it } from "vitest";
import type { PublicCard, PublicPropertySummary } from "@/lib/api";
import { sortCards, toHotelCard } from "@/lib/hotel-card";
import { parseSearch } from "@/lib/search";

const NOW = new Date("2027-01-02T08:10:00.000Z");
// 2:00 PM IST today, 3 hours.
const search = parseSearch({}, NOW);

const summary = (id: string, over: Partial<PublicPropertySummary> = {}): PublicPropertySummary => ({
  id,
  name: `Hotel ${id}`,
  city: "Visakhapatnam",
  area: "RK Beach",
  description: null,
  propertyType: "hotel",
  category: "mid",
  bookingPolicy: "both",
  amenities: [],
  minBookingHours: 2,
  primaryImageUrl: null,
  startingHourlyRatePaise: 25000,
  startingFulldayRatePaise: 150000,
  ...over,
});

const card = (id: string, over: Partial<PublicCard["stay"]> = {}, rest: Partial<PublicCard> = {}): PublicCard => ({
  propertyId: id,
  couplesWelcome: true,
  localIdAccepted: false,
  minStayHours: 2,
  rating: { average: null, count: 0 },
  stay: { roomTypeId: "r", free: true, totalPaise: 78750, problem: null, nextFreeAt: null, ...over },
  // Strip from 12:00 PM to 12:00 PM next day IST.
  strip: { from: "2027-01-02T06:30:00.000Z", to: "2027-01-03T06:30:00.000Z", full: [] },
  ...rest,
});

const href = (id: string) => `/hotels/${id}`;

describe("toHotelCard", () => {
  it("names the price with its hours and says the room is free", () => {
    const v = toHotelCard(summary("a"), card("a"), search, href);
    expect(v.priceText).toBe("₹788 for 3 hours");
    expect(v.status).toBe("Free for your 3 hours.");
    expect(v.place).toBe("RK Beach, Visakhapatnam");
    expect(v.strip.pick).toEqual({ left: 8.3, width: 12.5 });
  });

  it("gives the next free time when the room is booked", () => {
    const v = toHotelCard(
      summary("a"),
      card("a", { free: false, nextFreeAt: "2027-01-02T10:30:00.000Z" }, {
        strip: { from: "2027-01-02T06:30:00.000Z", to: "2027-01-03T06:30:00.000Z", full: [{ start: "2027-01-02T08:00:00.000Z", end: "2027-01-02T10:30:00.000Z" }] },
      }),
      search,
      href,
    );
    expect(v.status).toBe("Booked. Next free at 4:00 PM.");
    expect(v.nextFree).toEqual({ label: "4:00 PM", date: "2027-01-02", time: "16:00" });
    expect(v.strip.segments).toEqual([{ left: 6.3, width: 10.4 }]);
  });

  it("shows the couples policy and hides a rating with too few reviews", () => {
    const v = toHotelCard(summary("a"), card("a", {}, { couplesWelcome: false, rating: { average: null, count: 3 } }), search, href);
    expect(v.couplesWelcome).toBe(false);
    expect(v.rating).toBeNull();
  });

  it("still lists the hotel when its card data couldn't be read", () => {
    const v = toHotelCard(summary("a"), undefined, search, href);
    expect(v.priceText).toBeNull();
    expect(v.status).toMatch(/couldn't check/);
  });
});

describe("sortCards", () => {
  const views = [
    toHotelCard(summary("a"), card("a", { free: false, totalPaise: 50000 }), search, href),
    toHotelCard(summary("b"), card("b", { totalPaise: 90000 }), search, href),
    toHotelCard(summary("c"), card("c", { totalPaise: 60000 }, { rating: { average: 4.8, count: 20 } }), search, href),
  ];

  it("puts free hotels first, then the cheapest", () => {
    expect(sortCards(views, "free").map((v) => v.id)).toEqual(["c", "b", "a"]);
  });

  it("sorts by price or rating", () => {
    expect(sortCards(views, "price_asc").map((v) => v.id)).toEqual(["a", "c", "b"]);
    expect(sortCards(views, "price_desc").map((v) => v.id)).toEqual(["b", "c", "a"]);
    expect(sortCards(views, "rating")[0].id).toBe("c");
  });
});
