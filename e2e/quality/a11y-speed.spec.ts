import { expect, test, type Page } from "@playwright/test";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

/**
 * Step 9: accessibility and speed on the guest pages, at phone and desktop
 * size. These are the design's own rules checked in the browser (no extra
 * packages): every image has alt text, every field and button has a name,
 * one h1, targets at least 44 px, a visible focus ring, no sideways scroll
 * at 320 px. Speed: largest paint and script size per page, written to
 * e2e-screens/quality-report.json; a page fails over 4 s to largest paint.
 */
const OUT = "e2e-screens";
const STATE_FILE = process.env.LIVE_STATE_FILE ?? "";
test.skip(!STATE_FILE, "LIVE_STATE_FILE is not set: run with the live server");
test.setTimeout(120_000);

const report: Record<string, unknown> = {};

test.afterAll(() => {
  mkdirSync(OUT, { recursive: true });
  let earlier: Record<string, unknown> = {};
  try {
    earlier = JSON.parse(readFileSync(`${OUT}/quality-report.json`, "utf8"));
  } catch {
    // first writer
  }
  writeFileSync(`${OUT}/quality-report.json`, JSON.stringify({ ...earlier, ...report }, null, 2));
});

interface Problems {
  noAlt: string[];
  unnamedFields: string[];
  unnamedButtons: string[];
  h1Count: number;
  smallTargets: string[];
  lang: string;
}

/** The page's rule breaks, as short descriptions. */
async function audit(page: Page): Promise<Problems> {
  return page.evaluate(() => {
    const describe = (el: Element) =>
      `${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ""}${el.getAttribute("data-testid") ? `[${el.getAttribute("data-testid")}]` : ""} "${(el.textContent ?? "").trim().slice(0, 30)}"`;
    const visible = (el: Element) => {
      const r = (el as HTMLElement).getBoundingClientRect();
      const st = getComputedStyle(el);
      return r.width > 0 && r.height > 0 && st.visibility !== "hidden" && st.display !== "none";
    };
    const nameOf = (el: Element) => {
      const aria = el.getAttribute("aria-label") || "";
      const by = (el.getAttribute("aria-labelledby") || "")
        .split(/\s+/)
        .map((id) => document.getElementById(id)?.textContent ?? "")
        .join(" ");
      const labels = (el as HTMLInputElement).labels ? Array.from((el as HTMLInputElement).labels ?? []).map((l) => l.textContent ?? "").join(" ") : "";
      const title = el.getAttribute("title") || "";
      return `${aria} ${by} ${labels} ${title} ${el.tagName === "BUTTON" || el.tagName === "A" ? el.textContent ?? "" : ""}`.trim();
    };

    const noAlt = Array.from(document.querySelectorAll("img")).filter((i) => !i.hasAttribute("alt")).map(describe);
    const unnamedFields = Array.from(document.querySelectorAll("input:not([type=hidden]), select, textarea"))
      .filter(visible)
      .filter((f) => !nameOf(f))
      .map(describe);
    const unnamedButtons = Array.from(document.querySelectorAll("button, a[href]"))
      .filter(visible)
      .filter((b) => !nameOf(b) && !b.querySelector("img[alt]:not([alt=''])") && !b.querySelector("svg[aria-label]"))
      .map(describe);
    const h1Count = Array.from(document.querySelectorAll("h1")).filter(visible).length;
    // Buttons, fields and stand-alone links (not links inside a sentence).
    const smallTargets = Array.from(document.querySelectorAll("button, input:not([type=hidden]):not([type=radio]):not([type=checkbox]), select, a[href]"))
      .filter(visible)
      // The map's own zoom buttons and credits are the map library's.
      .filter((el) => !el.closest(".leaflet-container"))
      .filter((el) => {
        // A stretched link (its ::after covers the card) is as big as the card.
        const after = getComputedStyle(el, "::after");
        if (after.position === "absolute" && after.content !== "none" && after.content !== "normal") return false;
        // A field inside its label cell: the whole cell takes the tap.
        const cell = el.closest("label");
        if (cell && cell.getBoundingClientRect().height >= 43.5) return false;
        if (el.tagName === "A") {
          const parent = el.parentElement;
          const inSentence = parent && ["P", "LI", "DD", "SPAN", "B"].includes(parent.tagName) && (parent.textContent ?? "").trim().length > (el.textContent ?? "").trim().length + 3;
          if (inSentence) return false;
        }
        return (el as HTMLElement).getBoundingClientRect().height < 43.5;
      })
      .map((el) => `${describe(el)} ${Math.round((el as HTMLElement).getBoundingClientRect().height)}px`);
    return { noAlt, unnamedFields, unnamedButtons, h1Count, smallTargets, lang: document.documentElement.lang };
  });
}

async function speed(page: Page) {
  return page.evaluate(
    () =>
      new Promise<{ lcpMs: number | null; scriptKb: number; transferKb: number }>((resolve) => {
        let lcp: number | null = null;
        new PerformanceObserver((list) => {
          const last = list.getEntries().at(-1);
          if (last) lcp = last.startTime;
        }).observe({ type: "largest-contentful-paint", buffered: true });
        setTimeout(() => {
          const res = performance.getEntriesByType("resource") as PerformanceResourceTiming[];
          const nav = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
          const kb = (n: number) => Math.round(n / 1024);
          resolve({
            lcpMs: lcp == null ? null : Math.round(lcp),
            scriptKb: kb(res.filter((r) => r.initiatorType === "script").reduce((a, r) => a + r.transferSize, 0)),
            transferKb: kb(res.reduce((a, r) => a + r.transferSize, 0) + (nav?.transferSize ?? 0)),
          });
        }, 1500);
      }),
  );
}

function pages(): { name: string; path: string; ready: (p: Page) => Promise<void> }[] {
  const { mainPropertyId } = JSON.parse(readFileSync(STATE_FILE, "utf8")) as { mainPropertyId: string };
  const day = new Date(Date.now() + 330 * 60_000 + 3 * 86_400_000).toISOString().slice(0, 10);
  return [
    { name: "home", path: "/", ready: (p) => expect(p.getByRole("heading", { level: 1 })).toBeVisible() },
    { name: "results", path: "/hotels?city=Visakhapatnam", ready: (p) => expect(p.getByRole("heading", { level: 1 })).toBeVisible() },
    {
      name: "hotel",
      path: `/hotels/${mainPropertyId}?day=${day}&at=11:00&hours=3`,
      ready: (p) => expect(p.getByRole("link", { name: /^Book / }).first()).toBeVisible(),
    },
    {
      name: "checkout",
      path: `/hotels/${mainPropertyId}?day=${day}&at=11:00&hours=3`,
      ready: async (p) => {
        await p.getByRole("link", { name: /^Book / }).first().click();
        await expect(p.getByRole("heading", { name: "Confirm and pay" })).toBeVisible();
        await expect(p.getByTestId("checkout-total").filter({ visible: true }).first()).toHaveText(/₹/);
      },
    },
    { name: "login", path: "/login", ready: (p) => expect(p.getByRole("heading", { name: "Log in or sign up" })).toBeVisible() },
    { name: "my-bookings", path: "/my-bookings", ready: (p) => expect(p.getByRole("heading", { name: "My bookings" })).toBeVisible() },
  ];
}

for (const [size, viewport] of [["phone-390", { width: 390, height: 844 }], ["desktop-1280", { width: 1280, height: 900 }]] as const) {
  test(`${size}: accessibility rules and speed on the guest pages`, async ({ page }) => {
    await page.setViewportSize(viewport);
    const problems: string[] = [];
    for (const p of pages()) {
      await page.goto(p.path);
      await p.ready(page);
      const a = await audit(page);
      const s = await speed(page);
      report[`${size} ${p.name}`] = { ...s, problems: a };
      if (a.lang !== "en") problems.push(`${p.name}: html lang is "${a.lang}"`);
      if (a.h1Count !== 1) problems.push(`${p.name}: ${a.h1Count} h1 headings`);
      for (const x of a.noAlt) problems.push(`${p.name}: image with no alt ${x}`);
      for (const x of a.unnamedFields) problems.push(`${p.name}: field with no label ${x}`);
      for (const x of a.unnamedButtons) problems.push(`${p.name}: button or link with no name ${x}`);
      for (const x of a.smallTargets) problems.push(`${p.name}: target under 44 px ${x}`);
      if (s.lcpMs != null && s.lcpMs > 4000) problems.push(`${p.name}: largest paint ${s.lcpMs} ms`);
    }
    expect(problems, problems.join("\n")).toEqual([]);
  });
}

test("keyboard: the focus ring shows, and 320 px has no sideways scroll", async ({ page }) => {
  for (const p of pages().filter((x) => x.name !== "checkout")) {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto(p.path);
    await p.ready(page);
    await page.keyboard.press("Tab");
    const ring = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement | null;
      if (!el || el === document.body) return "nothing focused";
      const st = getComputedStyle(el);
      return st.outlineStyle !== "none" && parseFloat(st.outlineWidth) >= 2 ? "ok" : `no ring on ${el.tagName} (${st.outlineStyle} ${st.outlineWidth})`;
    });
    expect(ring, p.name).toBe("ok");

    await page.setViewportSize({ width: 320, height: 800 });
    await page.goto(p.path);
    await p.ready(page);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow, `${p.name} at 320 px`).toBeLessThanOrEqual(0);
  }
});

test("motion: menus ease open, and nothing moves for a guest who asks for less motion", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const panelAnimation = async () => {
    await page.goto("/");
    await page.getByRole("button", { name: "Cities" }).click();
    return page.locator("#menu-cities").evaluate((el) => getComputedStyle(el).animationName);
  };
  await page.emulateMedia({ reducedMotion: "no-preference" });
  expect(await panelAnimation()).toBe("ez-pop");
  await page.emulateMedia({ reducedMotion: "reduce" });
  expect(await panelAnimation()).toBe("none");
  // Buttons don't shrink on press either.
  const pressed = await page.getByRole("link", { name: "List your property" }).first().evaluate((el) => getComputedStyle(el).transitionProperty);
  expect(pressed).not.toContain("transform");
});
