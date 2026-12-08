// Public pages: accessibility (axe, WCAG 2.2 AA rules), Call 112 reachability, honesty labels, offline.
import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { watchErrors } from "./util";

const PAGES = ["/", "/emergency", "/how-it-works", "/about", "/privacy", "/terms", "/learn", "/places", "/sign-in", "/styleguide"];

for (const path of PAGES) {
  test(`${path} has no detectable accessibility violations at 360px`, async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto(path);
    await page.waitForLoadState("load");
    await page.waitForTimeout(1500); // client components render after hydration; maps keep loading tiles
    const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
    const serious = r.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
    expect(serious.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).slice(0, 3).join(" | ")}`)).toEqual([]);
    // Nothing overflows horizontally on a small phone.
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(1);
    expect(errors, "missing translations or page errors").toEqual([]);
  });
}

test("Call 112 is a tel: link on the landing and emergency pages without signing in", async ({ page }) => {
  for (const path of ["/", "/emergency", "/sign-in"]) {
    await page.goto(path);
    const call = page.getByRole("link", { name: /call 112/i }).first();
    await expect(call).toBeVisible();
    await expect(call).toHaveAttribute("href", "tel:112");
  }
});

test("emergency numbers show their source and check date", async ({ page }) => {
  await page.goto("/emergency");
  for (const n of ["112", "181", "1930", "1098"]) await expect(page.locator(`a[href="tel:${n}"]`).first()).toBeVisible();
  await expect(page.getByText(/checked on/i).first()).toBeVisible();
});

test("capability statuses are labelled honestly", async ({ page }) => {
  await page.goto("/how-it-works");
  await expect(page.getByText("Police or NGO dispatch")).toBeVisible();
  await expect(page.getByText(/No authority is contacted by this app/)).toBeVisible();
  await expect(page.getByText("Background tracking")).toBeVisible();
});

test("signed-out visitors are sent to sign-in from app pages", async ({ page }) => {
  await page.goto("/home");
  await expect(page).toHaveURL(/\/sign-in/);
  await expect(page.getByRole("link", { name: /call 112/i }).first()).toBeVisible();
});

test("an invalid tracking link reveals nothing and is not indexable", async ({ page }) => {
  const res = await page.goto("/t/not-a-real-token-aaaaaaaaaaaaaaaaaaaaaaaa");
  expect(res?.headers()["x-robots-tag"]).toContain("noindex");
  expect(res?.headers()["referrer-policy"]).toBe("no-referrer");
  await expect(page.getByText(/link not valid/i)).toBeVisible();
});

test("emergency numbers still open after going offline", async ({ page, context }) => {
  await page.goto("/emergency");
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload(); // now controlled by the service worker, which caches the page
  await page.waitForLoadState("load");
  await context.setOffline(true);
  await page.goto("/emergency");
  await expect(page.locator('a[href="tel:112"]').first()).toBeVisible();
  await context.setOffline(false);
});
