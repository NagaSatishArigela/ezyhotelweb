import { expect, test, type Page } from "@playwright/test";

/**
 * Step 1 screenshots and menu checks: header, Cities and Help menus, the
 * phone menu sheet and the footer, at the handoff's 390 and 1280 px widths.
 * Pictures go to e2e-screens/ for comparison with the handoff's screens/.
 */
const OUT = "e2e-screens";
// Screenshots show each screen at rest, not halfway through easing in.
test.use({ contextOptions: { reducedMotion: "reduce" } });

async function shot(page: Page, name: string, fullPage = false) {
  await page.screenshot({ path: `${OUT}/${name}.png`, fullPage });
}

test.describe("site shell, desktop 1280", () => {
  test.use({ viewport: { width: 1280, height: 1000 } });

  test("menus open on click and close on Escape", async ({ page }) => {
    await page.goto("/");
    const nav = page.getByRole("navigation", { name: "Main" }).first();
    const cities = nav.getByRole("button", { name: "Cities" });
    await expect(cities).toHaveAttribute("aria-expanded", "false");
    await shot(page, "desktop-1280-header");

    await cities.click();
    await expect(cities).toHaveAttribute("aria-expanded", "true");
    await expect(page.getByRole("link", { name: "Visakhapatnam" }).first()).toBeVisible();
    await shot(page, "desktop-1280-menu-cities");
    await page.keyboard.press("Escape");
    await expect(cities).toHaveAttribute("aria-expanded", "false");
    await expect(cities).toBeFocused();

    const help = nav.getByRole("button", { name: "Help" });
    await help.click();
    await expect(page.getByRole("link", { name: /Call us/ }).first()).toBeVisible();
    await shot(page, "desktop-1280-menu-help");
    await page.mouse.click(1200, 900);
    await expect(help).toHaveAttribute("aria-expanded", "false");

    await page.goto("/hotels");
    await expect(nav.getByRole("link", { name: "Hotels" })).toHaveAttribute("aria-current", "page");
    await shot(page, "desktop-1280-results-header");

    await page.goto("/terms");
    await page.getByRole("contentinfo").scrollIntoViewIfNeeded();
    await page.getByRole("contentinfo").screenshot({ path: `${OUT}/desktop-1280-footer.png` });
  });
});

test.describe("site shell, phone 390", () => {
  test.use({ viewport: { width: 390, height: 1000 }, isMobile: true, hasTouch: true });

  test("one menu button holds everything", async ({ page }) => {
    await page.goto("/");
    await shot(page, "phone-390-header");
    const menu = page.getByRole("button", { name: "Menu" });
    await menu.click();
    await expect(menu).toHaveAttribute("aria-expanded", "true");
    const sheet = page.locator("#menu-main");
    await expect(sheet.getByRole("link", { name: "Log in" })).toBeVisible();
    await expect(sheet.getByRole("link", { name: /List your property/ })).toBeVisible();
    await shot(page, "phone-390-menu");
    await page.keyboard.press("Escape");
    await expect(menu).toHaveAttribute("aria-expanded", "false");

    await page.goto("/terms");
    await page.getByRole("contentinfo").scrollIntoViewIfNeeded();
    await page.getByRole("contentinfo").screenshot({ path: `${OUT}/phone-390-footer.png` });
  });

  test("works at 320 px without sideways scrolling", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 800 });
    await page.goto("/terms");
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
    await shot(page, "phone-320-header");
  });
});

test.describe("home and results (step 2)", () => {
  for (const [name, viewport] of [["desktop-1280", { width: 1280, height: 1000 }], ["phone-390", { width: 390, height: 1000 }]] as const) {
    test(`${name}: home and results render real hotels`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await page.goto("/");
      await expect(page.getByRole("heading", { name: "A good room, for just the hours you need" })).toBeVisible();
      await expect(page.getByRole("search")).toBeVisible();
      await page.screenshot({ path: `${OUT}/${name}-home.png`, fullPage: true });

      await page.getByRole("button", { name: "Find rooms" }).click();
      await expect(page).toHaveURL(/\/hotels\?/);
      await expect(page.getByRole("heading", { level: 1 })).toContainText("Hotels");
      await page.screenshot({ path: `${OUT}/${name}-results.png`, fullPage: true });

      const couples = page.getByRole("button", { name: "Couples welcome" });
      await couples.click();
      await expect(page).toHaveURL(/couples=1/);
      await expect(page.getByRole("button", { name: "Couples welcome" })).toHaveAttribute("aria-pressed", "true");
    });
  }
});

test.describe("wide screens", () => {
  for (const width of [1440, 1920, 2560]) {
    test(`wide-${width}: home, results and hotel page fill the screen`, async ({ page }) => {
      await page.setViewportSize({ width, height: 1100 });
      await page.goto("/");
      await expect(page.getByRole("heading", { name: "A good room, for just the hours you need" })).toBeVisible();
      // The hero photo runs edge to edge.
      const hero = await page.locator("section[aria-labelledby=home-title] > div").first().boundingBox();
      expect(hero?.width).toBeGreaterThanOrEqual(width - 20);
      // The page grid grows with the screen instead of staying a laptop-width column.
      const search = await page.getByRole("search").boundingBox();
      expect(search!.width).toBeGreaterThan(width >= 1536 ? 1250 : 1000);
      await page.screenshot({ path: `${OUT}/wide-${width}-home.png`, fullPage: true });
      await page.getByRole("button", { name: "Find rooms" }).click();
      await expect(page).toHaveURL(/\/hotels\?/);
      await expect(page.getByRole("heading", { level: 1 })).toContainText("Hotels");
      await page.screenshot({ path: `${OUT}/wide-${width}-results.png`, fullPage: true });
      const card = page.locator("main article h3 a").first();
      if (await card.count()) {
        await card.click();
        await expect(page.getByRole("heading", { name: "When are you staying?" })).toBeVisible();
        await page.screenshot({ path: `${OUT}/wide-${width}-hotel.png`, fullPage: true });
      }
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow).toBeLessThanOrEqual(0);
    });
  }
});

test.describe("hotel page (step 3)", () => {
  const stateFile = process.env.LIVE_STATE_FILE ?? "";
  test.skip(!stateFile, "LIVE_STATE_FILE is not set: run with the live server");
  for (const [name, viewport] of [["desktop-1280", { width: 1280, height: 1000 }], ["phone-390", { width: 390, height: 1000 }]] as const) {
    test(`${name}: hotel page shows server times and price`, async ({ page }) => {
      const { readFileSync } = await import("node:fs");
      const { mainPropertyId } = JSON.parse(readFileSync(stateFile, "utf8")) as { mainPropertyId: string };
      await page.setViewportSize(viewport);
      await page.goto(`/hotels/${mainPropertyId}?hours=3`);
      await expect(page.getByRole("heading", { name: "When are you staying?" })).toBeVisible();
      await expect(page.getByLabel("Arrive", { exact: true }).locator("option").first()).not.toHaveText("Checking…");
      await expect(page.getByRole("link", { name: /^Book / }).first()).toBeVisible();
      await page.screenshot({ path: `${OUT}/${name}-hotel.png`, fullPage: true });
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow).toBeLessThanOrEqual(0);
    });
  }
});

test.describe("sign-in (step 4)", () => {
  test.skip(!process.env.LIVE_STATE_FILE, "LIVE_STATE_FILE is not set: run with the live server");
  for (const [name, viewport] of [["desktop-1280", { width: 1280, height: 1000 }], ["phone-390", { width: 390, height: 1000 }]] as const) {
    test(`${name}: mobile number, then the code`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await page.goto("/login");
      await expect(page.getByRole("heading", { name: "Log in or sign up" })).toBeVisible();
      await page.screenshot({ path: `${OUT}/${name}-login.png`, fullPage: true });

      await page.getByRole("button", { name: "Send code" }).click();
      await expect(page.getByText("Enter a 10-digit Indian mobile number")).toBeVisible();

      // A number no other test uses, so its 30-second resend wait is free.
      await page.getByLabel("Mobile number").fill(`8${String(Date.now()).slice(-9)}`);
      await page.getByRole("button", { name: "Send code" }).click();
      await expect(page.getByRole("heading", { name: "Enter the code" })).toBeVisible();
      await expect(page.getByRole("button", { name: /Send a new code in \d+s/ })).toHaveAttribute("aria-disabled", "true");
      await page.screenshot({ path: `${OUT}/${name}-login-code.png`, fullPage: true });
    });
  }
});

test.describe("checkout and payment (step 5)", () => {
  const stateFile = process.env.LIVE_STATE_FILE ?? "";
  test.skip(!stateFile, "LIVE_STATE_FILE is not set: run with the live server");
  for (const [name, viewport, day] of [
    ["desktop-1280", { width: 1280, height: 1000 }, 4],
    ["phone-390", { width: 390, height: 1000 }, 5],
  ] as const) {
    test(`${name}: checkout, waiting, declined and the pass`, async ({ page, request }) => {
      const api = process.env.LIVE_API_URL ?? "http://localhost:4000";
      test.skip((await request.post(`${api}/guest/bookings`, { data: {} })).status() === 404, "no guest checkout on this server");
      const { readFileSync } = await import("node:fs");
      const { mainPropertyId } = JSON.parse(readFileSync(stateFile, "utf8")) as { mainPropertyId: string };
      // The IST date `day` days from now.
      const date = new Date(Date.now() + 330 * 60_000 + day * 24 * 3600_000).toISOString().slice(0, 10);
      await page.setViewportSize(viewport);
      await page.goto(`/hotels/${mainPropertyId}?day=${date}&at=10:00&hours=3`);
      await page.getByRole("link", { name: /^Book / }).first().click();
      await expect(page.getByRole("heading", { name: "Confirm and pay" })).toBeVisible();
      await expect(page.getByTestId("checkout-total").filter({ visible: true }).first()).toHaveText(/₹/);
      await page.screenshot({ path: `${OUT}/${name}-checkout.png`, fullPage: true });
      let overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow).toBeLessThanOrEqual(0);

      await page.getByLabel("Name on photo ID").fill("Screen Guest");
      await page.getByLabel("Mobile number").fill(`7${String(Date.now()).slice(-9)}`);
      await page.getByTestId("pay-button").filter({ visible: true }).first().click();
      await expect(page.getByRole("heading", { name: /^Approve ₹/ })).toBeVisible();
      await page.screenshot({ path: `${OUT}/${name}-pay-waiting.png`, fullPage: true });
      await page.getByRole("button", { name: "Decline it" }).click();
      await expect(page.getByRole("heading", { name: "Your payment didn't go through" })).toBeVisible();
      await page.screenshot({ path: `${OUT}/${name}-pay-failed.png`, fullPage: true });
      await page.getByRole("button", { name: "Try UPI again" }).click();
      await page.getByRole("button", { name: "Approve test payment" }).click();
      await expect(page.getByRole("heading", { name: "Your room is booked" })).toBeVisible();
      await expect(page.getByTestId("pass-card").locator("svg")).toBeVisible();
      await page.screenshot({ path: `${OUT}/${name}-pass.png`, fullPage: true });
      overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow).toBeLessThanOrEqual(0);

      // Step 6: My bookings lists the stay booked here with no account.
      await page.goto("/my-bookings");
      await expect(page.getByRole("heading", { name: "Coming up" })).toBeVisible();
      await page.screenshot({ path: `${OUT}/${name}-my-bookings.png`, fullPage: true });
    });
  }
});

test.describe("profile (step 7)", () => {
  test.skip(!process.env.LIVE_STATE_FILE, "LIVE_STATE_FILE is not set: run with the live server");
  for (const [name, viewport] of [["desktop-1280", { width: 1280, height: 1000 }], ["phone-390", { width: 390, height: 1000 }]] as const) {
    test(`${name}: a new guest's profile, name and email saved`, async ({ page }) => {
      await page.setViewportSize(viewport);
      // A new number signs up with a code, as guests do.
      const phone = `${name.startsWith("phone") ? 7 : 8}${String(Date.now()).slice(-9)}`;
      await page.goto(`/login?redirect=${encodeURIComponent("/profile")}`);
      await page.getByLabel("Mobile number").fill(phone);
      await page.getByRole("button", { name: "Send code" }).click();
      const code = (await page.getByTestId("staging-code").locator("b").textContent())!.trim();
      await page.getByLabel("6-digit code").fill(code);
      await page.getByRole("button", { name: "Continue" }).click();
      await page.getByLabel("Name on photo ID").fill("Profile Guest");
      await page.getByRole("button", { name: "Finish" }).click();

      await expect(page.getByRole("heading", { name: "Your profile" })).toBeVisible();
      await expect(page.getByTestId("profile-phone")).toHaveText(`+91 ${phone.slice(0, 5)} ${phone.slice(5)}`);
      await expect(page.getByLabel("Name on photo ID")).toHaveValue("Profile Guest");
      await page.screenshot({ path: `${OUT}/${name}-profile.png`, fullPage: true });

      await page.getByLabel("Name on photo ID").fill("Profile Guest Two");
      await page.getByRole("button", { name: "Save name" }).click();
      await expect(page.getByText("Name saved.")).toBeVisible();
      await page.getByLabel("Email", { exact: true }).fill(`guest${phone}@example.com`);
      await page.getByRole("button", { name: "Add email" }).click();
      await expect(page.getByText("Email saved. Your GST invoices go here.")).toBeVisible();
      await page.reload();
      await expect(page.getByLabel("Name on photo ID")).toHaveValue("Profile Guest Two");
      await expect(page.getByLabel("Email", { exact: true })).toHaveValue(`guest${phone}@example.com`);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow).toBeLessThanOrEqual(0);

      await page.getByRole("button", { name: "Log out" }).click();
      await page.waitForURL(/\/login(\?|$)/);
    });
  }
});
