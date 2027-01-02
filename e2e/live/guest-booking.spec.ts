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
  await page.waitForURL(`**/checkout/${propertyId}?**`);
  await expect(page.getByTestId("checkout-total").filter({ visible: true }).first())
    .toHaveText(rupees(quote.totalPaise))
    .catch(async (error) => {
      console.log("Checkout page", page.url(), "\n", (await page.locator("body").innerText()).slice(0, 2000));
      throw error;
    });
  await expect(page.getByText("You're logged in, so this booking goes in My bookings.")).toBeVisible();
  await page.getByLabel("Name on photo ID").fill("Demo Guest");
  await page.getByLabel("Mobile number").fill("9876543210");
  await page.getByTestId("pay-button").filter({ visible: true }).first().click();

  await page.waitForURL("**/pay/*");
  const bookingId = new URL(page.url()).pathname.split("/").pop()!;
  await page.getByRole("button", { name: "Approve test payment" }).click();
  await page.waitForURL(`**/pass/${bookingId}`);

  // Check-in is done by the hotel scanning this QR; the guest has no check-in button.
  await expect(page.getByRole("heading", { name: "Your room is booked" })).toBeVisible();
  await expect(page.getByTestId("pass-card").locator("svg")).toBeVisible();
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

test("a guest with no account books, gets declined, loses touch with the bank, then pays once", async ({ page, request }) => {
  const probe = await request.post(`${API}/guest/bookings`, { data: {} });
  test.skip(probe.status() === 404, "this server has no POST /guest/bookings yet");
  const { mainPropertyId: propertyId } = JSON.parse(readFileSync(STATE_FILE, "utf8")) as { mainPropertyId: string };
  const date = istDay(2);

  await page.goto(`/hotels/${propertyId}?day=${date}&at=12:00&hours=3`);
  await page.getByRole("link", { name: /^Book / }).first().click();
  await page.waitForURL(`**/checkout/${propertyId}?**`);
  await expect(page.getByText("No account needed.")).toBeVisible();
  const total = (await page.getByTestId("checkout-total").filter({ visible: true }).first().textContent())!.trim();

  // The form says what's missing and keeps the guest on the page.
  await page.getByTestId("pay-button").filter({ visible: true }).first().click();
  await expect(page.getByText("Enter the name on your photo ID.")).toBeVisible();

  await page.getByLabel("Name on photo ID").fill("Walk Up Guest");
  await page.getByLabel("Mobile number").fill("98480 12345");

  // A double tap books once.
  const created: string[] = [];
  page.on("response", async (res) => {
    if (res.url().endsWith("/guest/bookings") && res.request().method() === "POST" && res.ok()) {
      created.push(((await res.json()) as { booking: { id: string } }).booking.id);
    }
  });
  await page.getByTestId("pay-button").filter({ visible: true }).first().dblclick();
  await page.waitForURL("**/pay/*");
  const bookingId = new URL(page.url()).pathname.split("/").pop()!;
  expect(new Set(created)).toEqual(new Set([bookingId]));

  // Waiting: the amount, and when the hold ends.
  await expect(page.getByRole("heading", { name: `Approve ${total} in your UPI app` })).toBeVisible();
  await expect(page.getByText(/^Held until /)).toBeVisible();

  // Declined by the bank: the room is still held and they can try again.
  await page.getByRole("button", { name: "Decline it" }).click();
  await expect(page.getByRole("heading", { name: "Your payment didn't go through" })).toBeVisible();
  await page.getByRole("button", { name: "Try UPI again" }).click();
  await expect(page.getByRole("heading", { name: `Approve ${total} in your UPI app` })).toBeVisible();

  // No answer from the bank: don't pay again, check instead.
  await page.route("**/payment/verify", (route) => route.abort("connectionreset"));
  await page.getByRole("button", { name: "Approve test payment" }).click();
  await expect(page.getByRole("heading", { name: "We're checking with your bank" })).toBeVisible();
  await page.unroute("**/payment/verify");
  await page.getByRole("button", { name: "Check again" }).click();
  await expect(page.getByRole("heading", { name: `Approve ${total} in your UPI app` })).toBeVisible();

  await page.getByRole("button", { name: "Approve test payment" }).click();
  await page.waitForURL(`**/pass/${bookingId}`);
  await expect(page.getByRole("heading", { name: "Your room is booked" })).toBeVisible();
  await expect(page.getByTestId("pass-card").locator("svg")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Booking again?" })).toBeVisible();

  // The server: paid, no account, the 10-digit number; the token opens only this booking.
  const token = await page.evaluate((id) => JSON.parse(localStorage.getItem("ezy_guest_bookings")!)[id].token as string, bookingId);
  const booking = await (await request.get(`${API}/guest/bookings/${bookingId}`, { headers: { "X-Booking-Token": token } })).json();
  expect(booking).toMatchObject({ status: "confirmed", guestId: null, guestName: "Walk Up Guest", guestPhone: "9848012345" });
  expect(rupees(booking.totalAmountPaise)).toBe(total);
  expect((await request.get(`${API}/guest/bookings/${bookingId}`, { headers: { "X-Booking-Token": "x".repeat(43) } })).status()).toBe(404);
  expect((await request.get(`${API}/guest/bookings/${bookingId}`)).status()).toBe(404);

  // The same Idempotency-Key twice books once on the server too.
  const body = {
    propertyId,
    roomTypeId: booking.roomTypeId,
    checkInAt: new Date(`${istDay(3)}T12:00:00+05:30`).toISOString(),
    durationHours: booking.durationHours,
    guestCount: 1,
    guestName: "Retry Guest",
    guestPhone: "9848012346",
  };
  const key = `e2e-${Date.now()}-retry-key`;
  const first = await (await request.post(`${API}/guest/bookings`, { data: body, headers: { "Idempotency-Key": key } })).json();
  const second = await (await request.post(`${API}/guest/bookings`, { data: body, headers: { "Idempotency-Key": key } })).json();
  expect(second.booking.id).toBe(first.booking.id);
});

test("a guest with no account adds an hour, cancels for the server's refund, and finds it after logging in", async ({ page, request, browser, baseURL }) => {
  // With the route, an unknown booking is "Booking not found"; without it, the route itself is missing.
  const probe = await request.get(`${API}/guest/bookings/00000000-0000-4000-8000-000000000000/cancel-preview`);
  test.skip(!(await probe.text()).includes("Booking not found"), "this server has no guest cancel yet");
  const { mainPropertyId: propertyId } = JSON.parse(readFileSync(STATE_FILE, "utf8")) as { mainPropertyId: string };
  // A number no test has used: logging in with it later makes a new account.
  const phone = `6${String(Date.now()).slice(-9)}`;
  const date = istDay(4);

  await page.goto(`/hotels/${propertyId}?day=${date}&at=08:00&hours=3`);
  await page.getByRole("link", { name: /^Book / }).first().click();
  await page.getByLabel("Name on photo ID").fill("Linked Guest");
  await page.getByLabel("Mobile number").fill(phone);
  await page.getByTestId("pay-button").filter({ visible: true }).first().click();
  await page.waitForURL("**/pay/*");
  const bookingId = new URL(page.url()).pathname.split("/").pop()!;
  await page.getByRole("button", { name: "Approve test payment" }).click();
  await page.waitForURL(`**/pass/${bookingId}`);
  const token = await page.evaluate((id) => JSON.parse(localStorage.getItem("ezy_guest_bookings")!)[id].token as string, bookingId);
  const headers = { "X-Booking-Token": token };

  // One more hour, at the server's price.
  const quote = await (await request.post(`${API}/guest/bookings/${bookingId}/extend/quote`, { headers, data: { hours: 1 } })).json();
  expect(quote).not.toHaveProperty("commissionPaise");
  const before = await (await request.get(`${API}/guest/bookings/${bookingId}`, { headers })).json();
  const addLabel = quote.totalPaise === 0 ? "Add 1 hour free" : `Add 1 hour for ${rupees(quote.totalPaise)}`;
  await page.getByRole("button", { name: addLabel }).click();
  if (quote.totalPaise > 0) await page.getByTestId("sandbox-extend").getByRole("button", { name: "Approve test payment" }).click();
  await expect(page.getByText(/^Added\. You now leave by /)).toBeVisible();
  const after = await (await request.get(`${API}/guest/bookings/${bookingId}`, { headers })).json();
  expect(Date.parse(after.checkOutAt) - Date.parse(before.checkOutAt)).toBe(3600_000);
  expect(after.totalAmountPaise).toBe(before.totalAmountPaise + quote.totalPaise);

  // Cancel: the page says the server's refund, and the server refunds that.
  const preview = await (await request.get(`${API}/guest/bookings/${bookingId}/cancel-preview`, { headers })).json();
  expect(preview.canCancel).toBe(true);
  await page.getByRole("button", { name: "Cancel booking" }).first().click();
  const sentence =
    preview.refundAmountPaise === preview.totalAmountPaise
      ? `You get all ${rupees(preview.refundAmountPaise)} back.`
      : preview.refundAmountPaise > 0
        ? `You get ${rupees(preview.refundAmountPaise)} back, half of what you paid.`
        : /^You won't get any money back/;
  await expect(page.getByTestId("cancel-refund")).toHaveText(sentence);
  await page.getByRole("group").getByRole("button", { name: "Cancel booking" }).click();
  await expect(page.getByRole("heading", { name: "This booking was cancelled" })).toBeVisible();
  const cancelled = await (await request.get(`${API}/guest/bookings/${bookingId}`, { headers })).json();
  expect(cancelled.status).toBe("cancelled");
  expect(cancelled.refundAmountPaise).toBe(preview.refundAmountPaise);

  // The hotel's portal sees the booking, the extra hour and the cancellation.
  const ownerPassword = process.env.SEED_OWNER_PASSWORD ?? "";
  if (ownerPassword) {
    const ownerLogin = await (await request.post(`${API}/auth/login`, { data: { email: "owner@ezyhotels.com", password: ownerPassword } })).json();
    const owner = { Authorization: `Bearer ${ownerLogin.tokens?.accessToken ?? ownerLogin.accessToken}` };
    const seen = await request.get(`${API}/owner/properties/${propertyId}/bookings/${bookingId}`, { headers: owner });
    expect(seen.status()).toBe(200);
    expect(JSON.stringify(await seen.json())).toContain("Linked Guest");
  }

  // My bookings shows it in this browser with no account…
  await page.goto("/my-bookings");
  await expect(page.getByText(cancelled.bookingRef)).toBeVisible();

  // …and on any phone once the number is confirmed by code: the booking joins the account.
  const other = await browser.newContext({ baseURL, timezoneId: "America/New_York" });
  const fresh = await other.newPage();
  await signInTo(fresh, "/my-bookings", phone);
  await expect(fresh.getByRole("heading", { name: "What's your name?" })).toBeVisible();
  await fresh.getByLabel("Name on photo ID").fill("Linked Guest");
  await fresh.getByRole("button", { name: "Finish" }).click();
  await landOn(fresh, "/my-bookings");
  await expect(fresh.getByText(cancelled.bookingRef)).toBeVisible({ timeout: 15_000 });
  await other.close();
});

test("the pass opens in flight mode after one visit", async ({ page, context }) => {
  const probe = await page.request.post(`${API}/guest/bookings`, { data: {} });
  test.skip(probe.status() === 404, "this server has no POST /guest/bookings yet");
  const { mainPropertyId: propertyId } = JSON.parse(readFileSync(STATE_FILE, "utf8")) as { mainPropertyId: string };

  await page.goto(`/hotels/${propertyId}?day=${istDay(6)}&at=09:00&hours=3`);
  await page.getByRole("link", { name: /^Book / }).first().click();
  await page.getByLabel("Name on photo ID").fill("Offline Guest");
  await page.getByLabel("Mobile number").fill(`6${String(Date.now()).slice(-9)}`);
  await page.getByTestId("pay-button").filter({ visible: true }).first().click();
  await page.waitForURL("**/pay/*");
  const bookingId = new URL(page.url()).pathname.split("/").pop()!;
  await page.getByRole("button", { name: "Approve test payment" }).click();
  await page.waitForURL(`**/pass/${bookingId}`);
  const ref = (await page.getByTestId("pass-ref").textContent())!.trim();
  await expect(page.getByText("Saved on this device.")).toBeVisible();

  // The service worker takes over, then the pass is opened once more while online.
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.reload();
  await expect(page.getByTestId("pass-ref")).toHaveText(ref);
  expect(await page.evaluate(() => navigator.serviceWorker.controller != null)).toBe(true);

  // Flight mode: the pass, its code and the booking reference still open.
  await context.setOffline(true);
  try {
    await page.reload();
    await expect(page.getByText("You're offline.")).toBeVisible();
    await expect(page.getByTestId("pass-ref")).toHaveText(ref);
    await expect(page.getByTestId("pass-card").locator("svg")).toBeVisible();
    await expect(page.getByText("Connect to the internet to add time or cancel.")).toBeVisible();

    // The offline page lists the saved pass (the service worker shows it for pages it hasn't kept).
    await page.goto("/offline");
    await expect(page.getByRole("heading", { name: "You're offline" })).toBeVisible();
    await expect(page.getByText(ref)).toBeVisible();
  } finally {
    await context.setOffline(false);
  }

  // The app can be installed: a manifest with icons.
  const manifest = await (await page.request.get("/manifest.webmanifest")).json();
  expect(manifest.display).toBe("standalone");
  expect(manifest.icons.some((i: { sizes: string }) => i.sizes === "512x512")).toBe(true);
});

test("website to portal to check-in: a guest books and pays, the desk scans the pass and checks them in", async ({ page, request }) => {
  test.setTimeout(10 * 60_000);
  const probe = await request.post(`${API}/guest/bookings`, { data: {} });
  test.skip(probe.status() === 404, "this server has no POST /guest/bookings yet");
  const ownerPassword = process.env.SEED_OWNER_PASSWORD ?? "";
  test.skip(!ownerPassword, "SEED_OWNER_PASSWORD is not set");
  const { mainPropertyId: propertyId } = JSON.parse(readFileSync(STATE_FILE, "utf8")) as { mainPropertyId: string };
  const roomTypeId = await firstRoom(request, propertyId);

  // The desk can check a guest in from 15 minutes before arrival, and a booking
  // may start up to 10 minutes ago. Wait for a half hour that fits both.
  const HALF = 30 * 60_000;
  let checkInAt: Date | null = null;
  for (;;) {
    const now = Date.now();
    const floor = Math.floor(now / HALF) * HALF;
    if (now - floor <= 8 * 60_000) checkInAt = new Date(floor);
    else if (floor + HALF - now <= 14 * 60_000) checkInAt = new Date(floor + HALF);
    if (checkInAt) break;
    await page.waitForTimeout(30_000);
  }

  const phone = `9${String(Date.now()).slice(-9)}`;
  const created = await request.post(`${API}/guest/bookings`, {
    headers: { "Idempotency-Key": `e2e-checkin-${Date.now()}` },
    data: { propertyId, roomTypeId, checkInAt: checkInAt.toISOString(), durationHours: 3, guestCount: 1, guestName: "Desk Guest", guestPhone: phone },
  });
  expect(created.status(), await created.text()).toBe(201);
  const { accessToken, booking } = await created.json();

  // The guest pays on the website with the booking's private token.
  await page.goto("/");
  await page.evaluate(([id, token]) => {
    localStorage.setItem("ezy_guest_bookings", JSON.stringify({ [id]: { token, savedAt: new Date().toISOString() } }));
  }, [booking.id, accessToken] as const);
  await page.goto(`/pay/${booking.id}`);
  await page.getByRole("button", { name: "Approve test payment" }).click();
  await page.waitForURL(`**/pass/${booking.id}`);
  await expect(page.getByRole("heading", { name: "Your room is booked" })).toBeVisible();
  const paid = await (await request.get(`${API}/guest/bookings/${booking.id}`, { headers: { "X-Booking-Token": accessToken } })).json();
  expect(paid.qrCode).toBeTruthy();

  // The hotel's desk (the partner portal's API) sees the guest and scans the pass's code.
  const ownerLogin = await (await request.post(`${API}/auth/login`, { data: { email: "owner@ezyhotels.com", password: ownerPassword } })).json();
  const owner = { Authorization: `Bearer ${ownerLogin.tokens?.accessToken ?? ownerLogin.accessToken}` };
  const scan = await request.post(`${API}/owner/properties/${propertyId}/desk/scan`, { headers: owner, data: { qrCode: paid.qrCode } });
  expect(scan.status(), await scan.text()).toBe(200);
  expect(JSON.stringify(await scan.json())).toContain("Desk Guest");

  const checkIn = await request.post(`${API}/owner/properties/${propertyId}/bookings/${booking.id}/check-in`, {
    headers: owner,
    data: { qrCode: paid.qrCode, roomNumber: `Q${String(Date.now()).slice(-4)}`, nationality: "Indian", guestCount: 1, guestIdType: "aadhaar", guestIdLast4: "1234", idSeen: true },
  });
  expect(checkIn.status(), await checkIn.text()).toBeLessThan(300);

  // The guest's pass now says they're in, with no code left to show.
  await page.reload();
  await expect(page.getByRole("heading", { name: "You're checked in" })).toBeVisible();
  await expect(page.getByTestId("pass-card").locator("svg")).toHaveCount(0);
});
