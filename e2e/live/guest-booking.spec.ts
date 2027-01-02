import { expect, test, type APIRequestContext } from "@playwright/test";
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

async function signInTo(page: import("@playwright/test").Page, path: string) {
  await page.goto(`/login?redirect=${encodeURIComponent(path)}`);
  await page.getByPlaceholder("Email address").fill(GUEST.email);
  await page.getByPlaceholder("Password").fill(GUEST.password);
  await page.getByRole("button", { name: "Sign In" }).click();
  await page.waitForURL((url) => url.pathname === path.split("?")[0], { timeout: 20_000 }).catch(async (error) => {
    console.log("Still on", page.url(), "\n", (await page.locator("body").innerText()).slice(0, 1500));
    throw error;
  });
}

test("guest picks a half-hour arrival, pays the server price and gets a desk QR", async ({ page, request }) => {
  const { mainPropertyId: propertyId } = JSON.parse(readFileSync(STATE_FILE, "utf8")) as { mainPropertyId: string };
  const date = istDay(1);
  const roomTypeId = await firstRoom(request, propertyId);

  await signInTo(page, `/hotels/${propertyId}?day=${date}&at=19:30&hours=3`);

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

  const cookiesBefore = (await page.context().cookies()).map((c) => c.name);
  const authBefore = await page.evaluate(() => localStorage.getItem("pph_auth"));
  const navigations: string[] = [];
  page.on("framenavigated", (f) => { if (f === page.mainFrame()) navigations.push(f.url()); });
  page.on("request", (r) => { if (/\/api\/|\/booking\/|\/login/.test(r.url())) navigations.push(`${r.method()} ${r.url()}`); });
  page.on("response", (r) => { if (/\/api\/|\/booking\/|\/login/.test(r.url())) navigations.push(`${r.status()} ${r.url()}`); });
  await page.getByRole("link", { name: /^Book / }).first().click();
  await page.waitForURL(`**/booking/${propertyId}?**`);
  await expect(page.getByText(rupees(quote.totalPaise)).first())
    .toBeVisible()
    .catch(async (error) => {
      console.log("Auth before Book:", authBefore, "after:", await page.evaluate(() => localStorage.getItem("pph_auth")));
      console.log("Requests and navigations:\n" + navigations.join("\n"));
      console.log("Cookies before Book:", cookiesBefore.join(", "), "after:", (await page.context().cookies()).map((c) => c.name).join(", "));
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
