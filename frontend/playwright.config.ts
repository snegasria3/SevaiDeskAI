import { defineConfig } from "@playwright/test";

const url = process.env.E2E_URL;
const python =
  process.platform === "win32"
    ? ".venv\\Scripts\\python.exe"
    : ".venv/bin/python";

// The test server has no provider key, so these tests can never spend credits.
export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: true,
  workers: 4,
  // Long enough for a computer with little free memory.
  timeout: 90_000,
  reporter: "list",
  use: {
    baseURL: url ?? "http://127.0.0.1:8201",
    channel: process.platform === "win32" ? "msedge" : undefined,
    locale: "en-IN",
    trace: "retain-on-failure",
  },
  projects: [
    { name: "desktop", use: { viewport: { width: 1440, height: 900 } } },
    {
      name: "phone",
      use: { viewport: { width: 390, height: 844 }, hasTouch: true },
      grep: /@phone/,
    },
  ],
  webServer: url
    ? undefined
    : {
        command: `${python} -m scripts.serve 8201`,
        cwd: "..",
        url: "http://127.0.0.1:8201/api/health",
        env: { SARVAM_API_KEY: "", LIVE_SOURCES: "false" },
        reuseExistingServer: false,
      },
});
