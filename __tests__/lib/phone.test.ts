import { describe, expect, it } from "vitest";
import { formatPhone, guestDisplayName, normaliseCode, normalisePhone } from "@/lib/phone";

describe("normalisePhone", () => {
  it("takes the ways guests type a mobile number", () => {
    expect(normalisePhone("9848012345")).toBe("9848012345");
    expect(normalisePhone("98480 12345")).toBe("9848012345");
    expect(normalisePhone("+91 98480-12345")).toBe("9848012345");
    expect(normalisePhone("09848012345")).toBe("9848012345");
    expect(normalisePhone("919848012345")).toBe("9848012345");
  });

  it("refuses what the server would refuse", () => {
    expect(normalisePhone("")).toBeNull();
    expect(normalisePhone("12345")).toBeNull();
    expect(normalisePhone("5848012345")).toBeNull();
    expect(normalisePhone("98480123456")).toBeNull();
  });
});

describe("formatPhone and codes", () => {
  it("formats a number for reading", () => {
    expect(formatPhone("9848012345")).toBe("+91 98480 12345");
  });

  it("accepts six digits, pasted with spaces too", () => {
    expect(normaliseCode("123456")).toBe("123456");
    expect(normaliseCode("123 456")).toBe("123456");
    expect(normaliseCode("12345")).toBeNull();
  });

  it("names a guest with no name or email by their number", () => {
    expect(guestDisplayName({ name: "Ramesh", email: null })).toBe("Ramesh");
    expect(guestDisplayName({ name: null, email: "ramesh@example.com" })).toBe("ramesh");
    expect(guestDisplayName({ name: " ", email: null, phone: "9848012345" })).toBe("+91 98480 12345");
    expect(guestDisplayName({})).toBe("Guest");
  });
});
