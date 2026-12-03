import { defineConfig, devices } from "@playwright/test";

// Two-player room tests: a local API (rooms live in memory, so a dummy database URL is enough) and the Next dev server.
const API_PORT = 4100;
const WEB_PORT = 3100;

export default defineConfig({
  testDir: "e2e",
  timeout: 120_000,
  expect: { timeout: 20_000 },
  retries: process.env.CI ? 1 : 0,
  workers: 1,
  use: { baseURL: `http://localhost:${WEB_PORT}`, ...devices["Pixel 7"] },
  webServer: [
    {
      command: "npx ts-node --transpile-only src/server.ts",
      cwd: "backend",
      // No database here: ads and history lookups fail and log; rooms never touch it.
      stderr: "ignore",
      port: API_PORT,
      reuseExistingServer: false,
      timeout: 60_000,
      env: { PORT: String(API_PORT), CORS_ORIGIN: `http://localhost:${WEB_PORT}`, DATABASE_URL: "postgresql://e2e@127.0.0.1:1/none", JUDGE_MODE: "off" },
    },
    {
      command: `npx next dev -p ${WEB_PORT}`,
      port: WEB_PORT,
      reuseExistingServer: false,
      timeout: 180_000,
      env: { NEXT_PUBLIC_API_URL: `http://localhost:${API_PORT}` },
    },
  ],
});
