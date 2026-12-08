// Every signed-in screen: renders without missing translations or crashes, passes axe, fits 360px,
// and keeps an SOS control in reach.
import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import pg from "pg";
import { signIn, watchErrors } from "./util";

const DB = process.env.RAKSHA_TEST_DB ?? "postgresql://postgres:postgres@127.0.0.1:54322/postgres";
const PAGES = ["/home", "/contacts", "/journey", "/share", "/messages", "/readiness", "/history", "/settings", "/settings/card",
  "/nearby", "/more", "/places/suggest", "/places/issue", "/partner/apply", "/partner/places", "/campus", "/moderate", "/admin"];

test("all app pages render cleanly for a signed-in user (admin and moderator roles)", async ({ page }) => {
  test.setTimeout(240_000);
  const db = new pg.Pool({ connectionString: DB, max: 1 });
  try { await db.query("select 1"); } catch { test.skip(true, "local Supabase is not running"); }
  const email = `pages-${Date.now()}@test.raksha.invalid`;
  const errors = watchErrors(page);
  await signIn(page, email);
  await page.waitForURL(/\/(onboarding|home)/);
  // Mark onboarded and give staff roles so role-gated pages render their real content.
  await db.query(`update public.profiles set onboarded_at = now(), display_name = 'Test', age_confirmed_18 = true
                  where user_id = (select id from auth.users where email = $1)`, [email]);
  await db.query(`insert into public.user_roles(user_id, role, reason) select id, r::public.app_role, 'e2e' from auth.users, unnest(array['admin','moderator','partner']) r where email = $1`, [email]);
  for (const path of PAGES) {
    await page.goto(path);
    await page.waitForLoadState("load");
    await page.waitForTimeout(1200);
    await expect(page.locator("main, body").first(), path).not.toContainText(/\b[a-z]+[A-Z]\w*\.[a-z]\w*\b(?!\.)/);
    const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
    const serious = r.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
    expect(serious.map((v) => `${path} ${v.id}: ${v.nodes.map((n) => n.target.join(" ")).slice(0, 2).join(" | ")}`), path).toEqual([]);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow, `${path} overflows`).toBeLessThanOrEqual(1);
    if (path !== "/home") await expect(page.getByRole("button", { name: /^SOS/ }).first(), `${path} SOS`).toBeVisible();
  }
  expect(errors).toEqual([]);
  await db.end();
});
