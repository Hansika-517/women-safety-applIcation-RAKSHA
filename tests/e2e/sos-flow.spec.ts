// The core journey end to end, in a real browser against local Supabase:
// sign in with an email code -> onboarding -> add a contact -> the contact accepts the invitation ->
// SOS with countdown -> honest status -> the contact opens the tracking link and responds -> owner sees "Seen"
// -> owner marks herself safe with the PIN.
// Needs: `npx supabase start`, demo_mode on (simulated channel) and a production build (`npm run build`).
import { test, expect, type Page } from "@playwright/test";
import pg from "pg";
import { signIn } from "./util";

const DB = process.env.RAKSHA_TEST_DB ?? "postgresql://postgres:postgres@127.0.0.1:54322/postgres";
const db = new pg.Pool({ connectionString: DB, max: 2 });

// SCREENSHOTS=1 saves the key screens to docs/screenshots for the project report.
const shot = async (p: Page, name: string) => { if (process.env.SCREENSHOTS) await p.screenshot({ path: `docs/screenshots/${name}.png` }); };

let ok = true;
test.beforeAll(async () => {
  try {
    await db.query("update public.app_config set value = 'true' where key = 'demo_mode'");
    await db.query("delete from public.rate_limits where key like 'sos:%'").catch(() => undefined);
  } catch { ok = false; }
});
test.afterAll(async () => { await db.end(); });

test("sign in, onboard, add a contact, send an SOS, contact responds, owner ends it", async ({ page, browser }) => {
  test.skip(!ok, "local Supabase is not running");
  test.setTimeout(180_000);
  const email = `e2e-${Date.now()}@test.raksha.invalid`;

  // Sign in and onboard.
  await signIn(page, email);
  await expect(page).toHaveURL(/\/onboarding/, { timeout: 20000 });
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByLabel("I am 18 or older").check();
  await page.getByLabel("I agree to the terms and the privacy notice").check();
  await page.getByLabel(/Share my location with my chosen contacts/).check();
  await page.getByRole("button", { name: "Agree and continue" }).click();
  await page.getByLabel("Your name").fill("Priya");
  await page.getByRole("button", { name: "Continue" }).click();
  // PIN step
  await page.getByLabel("New PIN").fill("4821");
  await page.getByLabel("Repeat PIN").fill("4821");
  await page.getByRole("button", { name: "Save PIN" }).click();
  await expect(page.getByText("Add a trusted contact")).toBeVisible();
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("button", { name: "Go to home" }).click();
  await expect(page).toHaveURL(/\/home/);
  await page.waitForTimeout(1000);
  await shot(page, "02-home");

  // Add a contact and copy the invitation link shown on screen.
  await page.goto("/contacts");
  await page.getByRole("button", { name: "Add contact" }).first().click();
  await page.getByLabel("Name").fill("Asha");
  await page.getByLabel("Mobile number").fill("9000000001");
  await page.getByRole("button", { name: "Create invitation" }).click();
  const invite = (await page.getByText(/\/invite\//).first().textContent())!.trim();
  expect(invite).toMatch(/\/invite\/[\w-]{20,}/);

  // The contact accepts in a separate browser without an account.
  const contactCtx = await browser.newContext({ viewport: { width: 360, height: 740 } });
  const contact = await contactCtx.newPage();
  await contact.goto(invite);
  await expect(contact.getByText("Priya wants you as a trusted contact")).toBeVisible();
  await contact.getByRole("button", { name: "Accept" }).click();
  await expect(contact.getByText("You accepted")).toBeVisible();

  // SOS: countdown, then the alert screen with Call 112 and honest status.
  await page.goto("/home");
  await page.getByRole("button", { name: /^SOS Tap to alert/ }).click();
  await expect(page.getByRole("alertdialog").getByText("Sending alert")).toBeVisible();
  await expect(page.getByRole("button", { name: "Cancel" })).toBeVisible();
  await shot(page, "03-countdown");
  await expect(page).toHaveURL(/\/sos\/[0-9a-f-]{36}/, { timeout: 20000 });
  const incidentId = page.url().split("/sos/")[1];
  await expect(page.getByRole("link", { name: /call 112/i }).first()).toHaveAttribute("href", "tel:112");
  await expect(page.getByText(/No police or emergency service is contacted by RAKSHA/)).toBeVisible();
  await expect(page.getByText("Asha").first()).toBeVisible();
  await expect(page.getByText(/^Seen by Asha$/)).toHaveCount(0);
  await page.waitForTimeout(1500);
  await shot(page, "04-alert-active");

  // The contact opens the live link (the dispatcher would deliver it; here we compute it like the dispatcher does).
  const { rows } = await db.query(
    `select private.link_token(st.id) t from public.share_tokens st join public.incidents i on i.share_session_id = st.session_id
     where i.id = $1 limit 1`, [incidentId]);
  await contact.goto(`/t/${rows[0].t}`);
  await expect(contact.getByText("Priya has sent an SOS")).toBeVisible();
  await expect(contact.getByText(/RAKSHA has not contacted the police/)).toBeVisible();
  await contact.waitForTimeout(1500);
  await shot(contact, "05-contact-tracking");
  await contact.getByRole("button", { name: "I've seen this" }).click();
  await expect(contact.getByText("They have been told")).toBeVisible();

  // The owner sees the acknowledgement (polling), then ends the alert with her PIN.
  await expect(page.getByText("Seen by Asha")).toBeVisible({ timeout: 15000 });
  await shot(page, "06-alert-seen");
  await page.getByRole("button", { name: "I'm safe" }).click();
  await page.getByLabel("PIN").fill("4821");
  await page.getByRole("button", { name: "Confirm" }).click();
  await expect(page.getByText(/You marked yourself safe|Alert ended/).first()).toBeVisible();

  // The contact's page now shows she is safe.
  await contact.reload();
  await expect(contact.getByText("Priya marked themselves safe")).toBeVisible();
  await contactCtx.close();
});
