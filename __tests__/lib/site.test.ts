import { describe, expect, it } from "vitest";
import { CITIES, CONTACT, PARTNER_LINKS, cityHref, currentSection, loginHref } from "@/lib/site";
import { safeInternalRedirect } from "@/lib/navigation";

describe("site menu data", () => {
  it("lists each city once, in the design's order", () => {
    expect(new Set(CITIES).size).toBe(CITIES.length);
    expect(CITIES[CITIES.length - 1]).toBe("Visakhapatnam");
  });

  it("links a city to the results page", () => {
    expect(cityHref("Visakhapatnam")).toBe("/hotels?city=Visakhapatnam");
  });

  it("gives tel, WhatsApp and mail links for Help", () => {
    expect(CONTACT.phoneHref).toMatch(/^tel:\+91\d{10}$/);
    expect(CONTACT.whatsappHref).toMatch(/^https:\/\/wa\.me\/91\d{10}$/);
    expect(CONTACT.emailHref).toBe(`mailto:${CONTACT.email}`);
  });

  it("opens the partner portal for hotel owners", () => {
    expect(PARTNER_LINKS.listProperty).toMatch(/\/list-property$/);
    expect(PARTNER_LINKS.portalLogin).toMatch(/\/login$/);
  });
});

describe("currentSection", () => {
  it("marks hotel pages as Hotels", () => {
    expect(currentSection("/hotels")).toBe("hotels");
    expect(currentSection("/hotels/abc")).toBe("hotels");
    expect(currentSection("/hotelsx")).toBeNull();
  });

  it("marks My bookings", () => {
    expect(currentSection("/my-bookings")).toBe("my-bookings");
    // A booking's pass and payment are part of My bookings, as in the pass design.
    expect(currentSection("/pass/0b1c")).toBe("my-bookings");
    expect(currentSection("/pay/0b1c")).toBe("my-bookings");
  });

  it("marks nothing elsewhere", () => {
    expect(currentSection("/")).toBeNull();
    expect(currentSection(null)).toBeNull();
  });
});

describe("loginHref", () => {
  it("returns the guest to the page they were on", () => {
    const href = loginHref("/hotels/abc");
    expect(href).toBe("/login?redirect=%2Fhotels%2Fabc");
    const back = new URL(href, "https://ezyhotels.com").searchParams.get("redirect");
    expect(safeInternalRedirect(back)).toBe("/hotels/abc");
  });

  it("adds no redirect from home or the login pages", () => {
    expect(loginHref("/")).toBe("/login");
    expect(loginHref("/login")).toBe("/login");
    expect(loginHref("/register")).toBe("/login");
  });
});
