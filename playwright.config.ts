import { defineConfig, devices } from "@playwright/test";

const PORT = 3100;

export default defineConfig({
  testDir: "./tests",
  fullyParallel: true,
  workers: 4,
  forbidOnly: !!process.env.CI,
  reporter: "list",
  // Three browsers share the computer, so conversions can take a while.
  timeout: 60_000,
  expect: { timeout: 15_000 },
  use: {
    baseURL: `http://localhost:${PORT}`,
    // Recording traces slows WebKit down until tests time out. Use --trace=on for a single test.
    trace: "off",
  },
  projects: [
    // The installed Google Chrome. The other two are installed by Playwright; see the README.
    { name: "chrome", use: { ...devices["Desktop Chrome"], channel: "chrome" } },
    { name: "firefox", use: { ...devices["Desktop Firefox"] } },
    // Safari's engine
    { name: "webkit", use: { ...devices["Desktop Safari"] } },
  ],
  webServer: {
    command: `pnpm build && pnpm start -l ${PORT}`,
    url: `http://localhost:${PORT}`,
    timeout: 120_000,
  },
});
