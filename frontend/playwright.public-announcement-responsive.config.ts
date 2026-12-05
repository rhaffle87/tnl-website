import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./e2e",
  testMatch: "public-announcement-responsive.spec.ts",
  outputDir: "test-results/public-announcement-responsive",
  workers: 2,
  fullyParallel: false,
  timeout: 90_000,
  expect: { timeout: 10_000 },
  reporter: [["list"], ["json", { outputFile: "test-results/public-announcement-responsive.json" }]],
  use: {
    baseURL: "http://127.0.0.1:5248/",
    serviceWorkers: "block",
    reducedMotion: "reduce",
    trace: "retain-on-failure",
  },
  webServer: {
    command: "node e2e/fixture-server.mjs",
    env: { TNL_E2E_PORT: "5248", TNL_E2E_BASE: "/" },
    url: "http://127.0.0.1:5248/",
    reuseExistingServer: false,
  },
  projects: [
    { name: "mobile-320-light", use: { viewport: { width: 320, height: 800 }, isMobile: true, hasTouch: true, colorScheme: "light" } },
    { name: "mobile-390-dark", use: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, colorScheme: "dark" } },
    { name: "landscape-667-light", use: { viewport: { width: 667, height: 375 }, isMobile: true, hasTouch: true, colorScheme: "light" } },
    { name: "tablet-768-light", use: { viewport: { width: 768, height: 1024 }, hasTouch: true, colorScheme: "light" } },
    { name: "tablet-1024-dark", use: { viewport: { width: 1024, height: 768 }, hasTouch: true, colorScheme: "dark" } },
    { name: "desktop-1440-light", use: { viewport: { width: 1440, height: 900 }, colorScheme: "light" } },
  ],
});
