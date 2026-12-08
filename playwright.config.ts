import { defineConfig, devices } from "@playwright/test";
import { existsSync } from "node:fs";

// The project pins its own Playwright; when its bundled browser is absent (e.g. CI images with a system
// Chromium), set CHROMIUM_PATH or rely on /opt/pw-browsers/chromium.
const systemChromium = process.env.CHROMIUM_PATH ?? "/opt/pw-browsers/chromium";
const launchOptions = existsSync(systemChromium) ? { executablePath: systemChromium } : {};

export default defineConfig({
  testDir: "tests/e2e",
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 1,
  reporter: [["list"]],
  use: {
    baseURL: process.env.E2E_BASE_URL ?? "http://localhost:3000",
    trace: "off",
    // Small Android phone: the brief's minimum width.
    viewport: { width: 360, height: 740 },
    isMobile: true,
    hasTouch: true,
    locale: "en-IN",
    timezoneId: "Asia/Kolkata",
    geolocation: { latitude: 12.9274, longitude: 77.5155, accuracy: 25 },
    permissions: ["geolocation"],
    launchOptions,
  },
  projects: [{ name: "mobile-360", use: { ...devices["Desktop Chrome"], viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true, launchOptions } }],
  webServer: process.env.E2E_BASE_URL ? undefined : {
    command: "npm run start",
    url: "http://localhost:3000/emergency",
    reuseExistingServer: true,
    timeout: 120_000,
  },
});
