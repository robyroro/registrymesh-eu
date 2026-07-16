import { defineConfig, devices } from "@playwright/test";

const python = process.env.PYTHON || "python";
const quote = (value: string) => value.includes(" ") ? `"${value}"` : value;

export default defineConfig({
  testDir: "./e2e",
  timeout: 45_000,
  expect: { timeout: 8_000 },
  fullyParallel: false,
  retries: process.env.CI ? 2 : 0,
  workers: 1,
  reporter: process.env.CI ? [["html", { open: "never" }], ["github"]] : "list",
  use: { baseURL: "http://127.0.0.1:3000", trace: "retain-on-failure", screenshot: "only-on-failure", video: "retain-on-failure" },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: [
    { command: `${quote(python)} ../api/scripts/run_demo.py`, url: "http://127.0.0.1:8123/api/v1/health", env: { ...process.env, REGISTRYMESH_PORT: "8123", REGISTRYMESH_RESET_DEMO: "1" }, timeout: 120_000, reuseExistingServer: !process.env.CI },
    { command: "pnpm build && pnpm start", url: "http://127.0.0.1:3000", env: { ...process.env, NEXT_PUBLIC_API_URL: "http://127.0.0.1:8123" }, timeout: 180_000, reuseExistingServer: !process.env.CI },
  ],
});
