import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { todayIst } from "../../lib/checkin";
import { rupees } from "../../lib/stay-price";

/**
 * Live guest flow against a real ezyhotelserver (see
 * .github/workflows/browser-tests.yml): the hotel page's Arrive list is the
 * server's start times, its price is the server's quote (capped per-hour
 * price with slab GST), then booking, sandbox payment, and the desk QR in
 * place of a guest check-in button.
 */
const API = process.env.LIVE_API_URL ?? "http://localhost:4000";
const STATE_FILE = process.env.LIVE_STATE_FILE ?? "";
const GUEST = { email: "demo.guest@payperhour.test", password: "Guest@12345" };
const IST_MS = 330 * 60_000;

// A browser far from India: times must still be the hotel's IST times.
test.use({ timezoneId: "America/New_York" });
test.setTimeout(90_000);
test.skip(!STATE_FILE, "LIVE_STATE_FILE is not set: run with the live server");

function istDay(plusDays: number): string {
  return todayIst(new Date(Date.now() + plusDays * 24 * 3600_000));
}

/** The room the page picks first: the first one with rooms and a price. */
async function firstRoom(request: APIRequestContext, propertyId: string): Promise<string> {
  const detail = await (await request.get(`${API}/properties/public/${propertyId}`)).json();
  const room = detail.roomTypes.find(
    (r: { count: number; hourlyRatePaise: number | null; fulldayRatePaise: number | null }) =>
      r.count > 0 && (r.hourlyRatePaise != null || r.fulldayRatePaise != null),
  );
  return room.id as string;
}

/** The page's Arrive values ("YYYY-MM-DDTHH:MM", IST) for the server's start times on two days. */
async function serverArrivals(request: APIRequestContext, propertyId: string, roomTypeId: string, day: string, next: string) {
  const values: string[] = [];
  for (const d of [day, next]) {
    const res = await (await request.get(`${API}/public/properties/${propertyId}/availability?roomTypeId=${roomTypeId}&date=${d}`)).json();
    for (const slot of res.slots as { startAt: string }[]) {
      const iso = new Date(Date.parse(slot.startAt) + IST_MS).toISOString();
      values.push(`${iso.slice(0, 10)}T${iso.slice(11, 16)}`);
    }
  }
  return values;
}

/** The seeded demo guest's mobile number (ezyhotelserver prisma/seed-demo-guest.ts). */
const GUEST_PHONE = "9876500001";

/**
 * Signs in with a mobile number and a code, as guests do. The test server
 * returns the code (OTP_EXPOSE_IN_RESPONSE) and the page shows it, so no SMS
 * is needed. A number can ask for a new code every 30 seconds.
 */
async function signInTo(page: Page, path: string, phone = GUEST_PHONE) {
  await page.goto(`/login?redirect=${encodeURIComponent(path)}`);
  for (let attempt = 0; attempt < 2; attempt++) {
    await page.getByLabel("Mobile number").fill(phone);
    await page.getByRole("button", { name: "Send code" }).click();
    const sent = await page
      .getByRole("heading", { name: "Enter the code" })
      .waitFor({ timeout: 10_000 })
      .then(() => true)
      .catch(() => false);
    if (sent) break;
    // A retry within 30 seconds of the last code is refused: wait it out once.
    await page.waitForTimeout(31_000);
  }
  const code = (await page.getByTestId("staging-code").locator("b").textContent())!.trim();
  await page.getByLabel("6-digit code").fill(code);
  await page.getByRole("button", { name: "Continue" }).click();
}

async function landOn(page: Page, path: string) {
  await page.waitForURL((url) => url.pathname === path.split("?")[0], { timeout: 20_000 }).catch(async (error) => {
    console.log("Still on", page.url(), "\n", (await page.locator("body").innerText()).slice(0, 1500));
    throw error;
  });
}

test("guest picks a half-hour arrival, pays the server price and gets a desk QR", async ({ page, request }) => {
  const { mainPropertyId: propertyId } = JSON.parse(readFileSync(STATE_FILE, "utf8")) as { mainPropertyId: string };
  const date = istDay(1);
  const roomTypeId = await firstRoom(request, propertyId);

  const hotelPath = `/hotels/${propertyId}?day=${date}&at=19:30&hours=3`;
  await signInTo(page, hotelPath);
  await landOn(page, hotelPath);

  // Every Arrive choice is a start time the server listed, on the hour or half hour.
  const expected = await serverArrivals(request, propertyId, roomTypeId, date, istDay(2));
  expect(expected.length).toBeGreaterThan(0);
  const arrive = page.getByLabel("Arrive", { exact: true });
  await expect.poll(async () => arrive.locator("option").evaluateAll((os) => os.map((o) => (o as HTMLOptionElement).value))).toEqual(expected);
  for (const value of expected) expect(["00", "30"]).toContain(value.slice(14, 16));
  expect(expected).toContain(`${date}T19:30`);
  await arrive.selectOption(`${date}T19:30`);

  const hours = Number(await page.getByLabel("Stay for", { exact: true }).inputValue());
  expect(hours).toBeGreaterThanOrEqual(1);

  // The total is the server's quote for that arrival, not a local sum.
  const checkInAt = new Date(`${date}T19:30:00+05:30`).toISOString();
  const quote = await (await request.post(`${API}/public/properties/${propertyId}/quote`, { data: { roomTypeId, hours, checkInAt } })).json();
  await expect(page.getByTestId("stay-total")).toHaveText(rupees(quote.totalPaise));

  // A longer stay changes the price to the server's quote for it too.
  await page.getByLabel("Stay longer").click();
  const longer = Number(await page.getByLabel("Stay for", { exact: true }).inputValue());
  const longerQuote = await (await request.post(`${API}/public/properties/${propertyId}/quote`, { data: { roomTypeId, hours: longer, checkInAt } })).json();
  await expect(page.getByTestId("stay-total")).toHaveText(rupees(longerQuote.totalPaise));
  await page.getByLabel("Stay a shorter time").click();
  await expect(page.getByTestId("stay-total")).toHaveText(rupees(quote.totalPaise));

  // Signing in from a link must leave the guest signed in on arrival.
  expect(await page.evaluate(() => localStorage.getItem("pph_auth"))).not.toBeNull();
  await page.getByRole("link", { name: /^Book / }).first().click();
  await page.waitForURL(`**/booking/${propertyId}?**`);
  await expect(page.getByText(rupees(quote.totalPaise)).first())
    .toBeVisible()
    .catch(async (error) => {
      console.log("Booking page", page.url(), "\n", (await page.locator("body").innerText()).slice(0, 2000));
      throw error;
    });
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
  // Guests can pick up to a week ahead.
  const date = istDay(5);
  const roomTypeId = await firstRoom(request, propertyId);

  const ownerLogin = await (await request.post(`${API}/auth/login`, { data: { email: "owner@ezyhotels.com", password: ownerPassword } })).json();
  const owner = { Authorization: `Bearer ${ownerLogin.tokens?.accessToken ?? ownerLogin.accessToken}` };
  const rulesUrl = `${API}/owner/properties/${propertyId}/price-rules`;
  const created = await request.post(rulesUrl, { headers: owner, data: { name: "QA festival", startsOn: date, endsOn: date, mode: "percent", percent: 20 } });
  expect(created.status()).toBe(201);
  const ruleId = (await created.json()).id as string;

  try {
    await page.goto(`/hotels/${propertyId}?day=${date}&at=12:00&hours=3`);
    const hours = Number(await page.getByLabel("Stay for", { exact: true }).inputValue());
    const checkInAt = new Date(`${date}T12:00:00+05:30`).toISOString();
    const quote = await (await request.post(`${API}/public/properties/${propertyId}/quote`, { data: { roomTypeId, hours, checkInAt } })).json();
    expect(quote.festival).toEqual({ name: "QA festival" });
    expect(quote.totalPaise).toBeGreaterThan(quote.normalTotalPaise);

    await expect(page.getByTestId("festival-price")).toHaveText(`QA festival price. Usually ${rupees(quote.normalTotalPaise)}.`);
    await expect(page.getByTestId("stay-total")).toHaveText(rupees(quote.totalPaise));
  } finally {
    await request.delete(`${rulesUrl}/${ruleId}`, { headers: owner });
  }
});

test("a new guest signs up with a mobile number, a code and a name", async ({ page, request }) => {
  // The guest sign-up route is newer than some servers this runs against.
  const probe = await request.post(`${API}/auth/register-guest`, { data: {} });
  test.skip(probe.status() === 404, "this server has no POST /auth/register-guest yet");

  // A number no test has used, so the server treats it as new.
  const phone = `9${String(Date.now()).slice(-9)}`;
  await signInTo(page, "/hotels", phone);
  await expect(page.getByRole("heading", { name: "What's your name?" })).toBeVisible();
  await page.getByLabel("Name on photo ID").fill("New Test Guest");
  await page.getByRole("button", { name: "Finish" }).click();
  await landOn(page, "/hotels");

  // Signed in on arrival, with the name they gave and no email.
  const saved = JSON.parse((await page.evaluate(() => localStorage.getItem("pph_auth")))!);
  expect(saved.user.name).toBe("New Test Guest");
  expect(saved.user.email).toBe("");
  const session = await (await page.request.get("/api/session")).json();
  expect(session.valid).toBe(true);
});
