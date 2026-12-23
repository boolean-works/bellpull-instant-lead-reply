import { defineConfig, devices } from "@playwright/test"

const live = process.env.BASE_URL
const baseURL = live ?? "http://127.0.0.1:3995"

export default defineConfig({
  testDir: "tests",
  timeout: 45_000,
  fullyParallel: true,
  retries: 0,
  reporter: [["list"]],
  use: { baseURL, trace: "retain-on-failure" },
  webServer: live ? undefined : { command: "pnpm exec next start -p 3995 -H 127.0.0.1", url: baseURL, reuseExistingServer: true, timeout: 60_000 },
  projects: [
    { name: "desktop", testMatch: /site\.spec\.ts/, use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } } },
    { name: "mobile", testMatch: /(site|mobile)\.spec\.ts/, use: { ...devices["Pixel 7"] } },
  ],
})
