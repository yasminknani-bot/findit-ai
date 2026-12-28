import { defineConfig, devices } from "@playwright/test";

// דורש npm run build לפני ההרצה.
export default defineConfig({
  testDir: "tests/e2e",
  workers: 1,
  timeout: 90_000,
  // המסד ב-Neon (מרוחק), ופעולת שרת עושה כמה סבבי רשת; 5 שניות של ברירת המחדל צפופות מדי
  expect: { timeout: 15_000 },
  use: { ...devices["Pixel 7"], baseURL: "http://127.0.0.1:3100", locale: "he-IL", timezoneId: "Asia/Jerusalem" },
  webServer: {
    command: "npx tsx scripts/e2e-server.ts",
    url: "http://127.0.0.1:3100/login",
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
