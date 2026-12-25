import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import { labelMinutes, slotsFromServer, todayIst } from "../../lib/checkin";
import { rupees } from "../../lib/stay-price";

/**
 * Live guest flow against a real ezyhotelserver (see
 * .github/workflows/browser-tests.yml): half-hour check-in times from the
 * server, the server's capped price with GST, booking, sandbox payment, and
 * the desk QR in place of a guest check-in button.
 */
const API = process.env.LIVE_API_URL ?? "http://localhost:4000";
const STATE_FILE = process.env.LIVE_STATE_FILE ?? "";
const GUEST = { email: "demo.guest@payperhour.test", password: "Guest@12345" };

// A browser far from India: times must still be the hotel's IST times.
test.use({ timezoneId: "America/New_York" });
test.setTimeout(90_000);
test.skip(!STATE_FILE, "LIVE_STATE_FILE is not set: run with the live server");

function tomorrowIst(): string {
  return todayIst(new Date(Date.now() + 24 * 3600_000));
}

test("guest picks a half-hour check-in, pays the server price and gets a desk QR", async ({ page, request }) => {
  const { mainPropertyId: propertyId } = JSON.parse(readFileSync(STATE_FILE, "utf8")) as { mainPropertyId: string };
  const date = tomorrowIst();

  await page.goto(`/login?redirect=${encodeURIComponent(`/hotels/${propertyId}`)}`);
  await page.getByPlaceholder("Email address").fill(GUEST.email);
  await page.getByPlaceholder("Password").fill(GUEST.password);
  await page.getByRole("button", { name: "Sign In" }).click();
  await page.waitForURL(`**/hotels/${propertyId}`, { timeout: 20_000 }).catch(async (error) => {
    console.log("Still on", page.url(), "\n", (await page.locator("body").innerText()).slice(0, 1500));
    throw error;
  });

  await page.locator('input[type="date"]').first().fill(date);
  const roomTypeId = await page.locator("select").first().inputValue();
  const hours = Number(await page.getByTestId("stay-hours").textContent());
  expect(hours).toBeGreaterThanOrEqual(1);

  // The time list is the server's (the seeded hotel has a night desk, so any
  // hour): every time on the hour or half hour.
  const timeSelect = page.getByLabel("Check-in time");
  const server = await (await request.get(`${API}/public/properties/${propertyId}/availability?roomTypeId=${roomTypeId}&date=${date}`)).json();
  const expected = slotsFromServer(server.slots, hours);
  await expect.poll(async () => timeSelect.locator("option").allTextContents()).toEqual(expected);
  expect(expected.length).toBeGreaterThan(0);
  for (const label of expected) expect(labelMinutes(label)! % 30).toBe(0);
  expect(expected).toContain("07:30 PM");
  await timeSelect.selectOption("07:30 PM");

  // The total is the server's quote (capped per-hour price plus slab GST), not a flat 18%.
  const quote = await (await request.post(`${API}/public/properties/${propertyId}/quote`, { data: { roomTypeId, hours } })).json();
  await expect(page.getByText(`GST (${quote.gstRatePct}%)`).first()).toBeVisible();
  await expect(page.getByText(rupees(quote.totalPaise)).first()).toBeVisible();

  await page.getByRole("button", { name: "Reserve" }).first().click();
  await page.waitForURL(`**/booking/${propertyId}?**`);
  await expect(page.getByText(rupees(quote.totalPaise)).first()).toBeVisible();
  await page.getByPlaceholder("As per ID proof").fill("Demo Guest");
  await page.getByPlaceholder("+91 XXXXX XXXXX").fill("9876543210");
  await page.getByRole("button", { name: "Proceed to Pay" }).click();

  await page.waitForURL("**/payment?bookingId=*");
  const bookingId = new URL(page.url()).searchParams.get("bookingId")!;
  await page.getByRole("button", { name: /^Pay ₹/ }).click();
  await page.waitForURL(`**/booking-confirm/${bookingId}`);

  // Check-in is done by the hotel scanning this QR; the guest has no check-in button.
  await expect(page.getByTestId("desk-qr")).toBeVisible();
  await expect(page.getByTestId("desk-qr").locator("svg")).toBeVisible();
  await expect(page.getByRole("button", { name: /check.?in/i })).toHaveCount(0);

  // The booking starts at 7:30 PM IST on the chosen day, whatever the browser's time zone.
  const login = await (await request.post(`${API}/auth/login`, { data: GUEST })).json();
  const token = login.tokens?.accessToken ?? login.accessToken;
  const booking = await (await request.get(`${API}/bookings/${bookingId}`, { headers: { Authorization: `Bearer ${token}` } })).json();
  expect(booking.status).toBe("confirmed");
  expect(booking.qrCode).toBeTruthy();
  expect(booking.checkInAt).toBe(new Date(`${date}T14:00:00.000Z`).toISOString());
  expect(booking.totalAmountPaise).toBe(quote.totalPaise);
});

test("guest sees the hotel's festival price for the chosen date", async ({ page, request }) => {
  const { mainPropertyId: propertyId } = JSON.parse(readFileSync(STATE_FILE, "utf8")) as { mainPropertyId: string };
  const ownerPassword = process.env.SEED_OWNER_PASSWORD ?? "";
  test.skip(!ownerPassword, "SEED_OWNER_PASSWORD is not set");
  const date = todayIst(new Date(Date.now() + 12 * 24 * 3600_000));

  const ownerLogin = await (await request.post(`${API}/auth/login`, { data: { email: "owner@ezyhotels.com", password: ownerPassword } })).json();
  const owner = { Authorization: `Bearer ${ownerLogin.tokens?.accessToken ?? ownerLogin.accessToken}` };
  const rulesUrl = `${API}/owner/properties/${propertyId}/price-rules`;
  const created = await request.post(rulesUrl, { headers: owner, data: { name: "QA festival", startsOn: date, endsOn: date, mode: "percent", percent: 20 } });
  expect(created.status()).toBe(201);
  const ruleId = (await created.json()).id as string;

  try {
    await page.goto(`/login?redirect=${encodeURIComponent(`/hotels/${propertyId}`)}`);
    await page.getByPlaceholder("Email address").fill(GUEST.email);
    await page.getByPlaceholder("Password").fill(GUEST.password);
    await page.getByRole("button", { name: "Sign In" }).click();
    await page.waitForURL(`**/hotels/${propertyId}`, { timeout: 20_000 });

    await page.locator('input[type="date"]').first().fill(date);
    const roomTypeId = await page.locator("select").first().inputValue();
    const hours = Number(await page.getByTestId("stay-hours").textContent());
    const checkInAt = new Date(`${date}T12:00:00+05:30`).toISOString();
    const quote = await (await request.post(`${API}/public/properties/${propertyId}/quote`, { data: { roomTypeId, hours, checkInAt } })).json();
    expect(quote.festival).toEqual({ name: "QA festival" });
    expect(quote.totalPaise).toBeGreaterThan(quote.normalTotalPaise);

    await expect(page.getByTestId("festival-price").first()).toHaveText(`QA festival price. Usually ${rupees(quote.normalTotalPaise)}.`);
    await expect(page.getByText(rupees(quote.totalPaise)).first()).toBeVisible();
  } finally {
    await request.delete(`${rulesUrl}/${ruleId}`, { headers: owner });
  }
});
