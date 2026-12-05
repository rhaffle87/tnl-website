import { defineConfig } from "@playwright/test";

// Explicit opt-in prevents this read-only live suite from running accidentally in CI.
if (process.env.TNL_PUBLIC_LIVE_SMOKE !== "1") {
  throw new Error("Set TNL_PUBLIC_LIVE_SMOKE=1 to opt into the read-only public live smoke suite.");
}
const target = new URL(process.env.TNL_PUBLIC_BASE_URL || "https://labtnl.site/");
if (!["https:", "http:"].includes(target.protocol) || target.username || target.password || target.search || target.hash) {
  throw new Error("TNL_PUBLIC_BASE_URL must be a public HTTP(S) base URL without credentials, query, or fragment.");
}
if (!target.pathname.endsWith("/")) target.pathname += "/";

export default defineConfig({
  testDir: "./e2e",
  testMatch: "public-live-responsive.spec.ts",
  outputDir: "test-results/public-live-responsive",
  workers: 2,
  fullyParallel: false,
  retries: 0,
  timeout: 420_000,
  expect: { timeout: 15_000 },
  reporter: [["list"], ["json", { outputFile: "test-results/public-live-responsive.json" }]],
  use: {
    baseURL: target.href,
    serviceWorkers: "block",
    reducedMotion: "reduce",
    trace: "retain-on-failure",
  },
  // No fixture server: this suite intentionally reads the configured public site.
  projects: [
    { name: "mobile-320-light", use: { viewport: { width: 320, height: 800 }, isMobile: true, hasTouch: true, colorScheme: "light" } },
    { name: "mobile-390-dark", use: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, colorScheme: "dark" } },
    { name: "tablet-768-light", use: { viewport: { width: 768, height: 1024 }, hasTouch: true, colorScheme: "light" } },
    { name: "tablet-1024-dark", use: { viewport: { width: 1024, height: 768 }, hasTouch: true, colorScheme: "dark" } },
    { name: "desktop-1280-dark", use: { viewport: { width: 1280, height: 720 }, colorScheme: "dark" } },
    { name: "desktop-1440-light", use: { viewport: { width: 1440, height: 900 }, colorScheme: "light" } },
  ],
});
