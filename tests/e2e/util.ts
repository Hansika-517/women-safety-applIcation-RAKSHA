import type { Page } from "@playwright/test";

const MAIL = process.env.RAKSHA_TEST_MAIL ?? "http://127.0.0.1:54324";

export async function emailCode(email: string): Promise<string> {
  for (let i = 0; i < 30; i++) {
    const s = await (await fetch(`${MAIL}/api/v1/search?query=${encodeURIComponent(`to:${email}`)}`)).json();
    const id = s.messages?.[0]?.ID;
    if (id) {
      const m = await (await fetch(`${MAIL}/api/v1/message/${id}`)).json();
      const code = /\b(\d{6})\b/.exec(`${m.Text ?? ""} ${m.HTML ?? ""}`)?.[1];
      if (code) return code;
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error("no sign-in email received");
}

export async function signIn(page: Page, email: string) {
  await page.goto("/sign-in");
  await page.getByLabel("Email").fill(email);
  await page.getByRole("button", { name: "Send code" }).click();
  await page.getByLabel("6-digit code").fill(await emailCode(email));
  await page.getByRole("button", { name: "Sign in" }).click();
}

/** Collects next-intl missing/format errors and uncaught page errors. */
export function watchErrors(page: Page): string[] {
  const errs: string[] = [];
  page.on("console", (m) => { if (m.type() === "error" && /MISSING_MESSAGE|FORMATTING_ERROR|INVALID_KEY/.test(m.text())) errs.push(m.text().slice(0, 200)); });
  page.on("pageerror", (e) => errs.push(`pageerror: ${e.message.slice(0, 200)}`));
  return errs;
}
