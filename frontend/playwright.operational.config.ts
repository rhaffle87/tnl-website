import { defineConfig } from "@playwright/test";
export default defineConfig({
    testDir: "./e2e", testMatch: "operational-hardening.spec.ts",
    outputDir: "test-results/operational", workers: 1, timeout: 45_000,
    reporter: [["list"], ["json", { outputFile: "test-results/operational-results.json" }]],
    use: { baseURL: "http://127.0.0.1:5295/", serviceWorkers: "block", reducedMotion: "reduce", trace: "retain-on-failure" },
    webServer: { command: "node e2e/fixture-server.mjs", env: { TNL_E2E_PORT: "5295" },
        url: "http://127.0.0.1:5295/", reuseExistingServer: false },
    projects: [
        { name: "chromium-desktop", use: { browserName: "chromium", viewport: { width: 1440, height: 900 } } },
        { name: "firefox-tablet", use: { browserName: "firefox", viewport: { width: 820, height: 1180 }, hasTouch: true } },
        { name: "webkit-mobile", use: { browserName: "webkit", viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } },
    ],
});
