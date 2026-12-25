import { defineConfig } from "@playwright/test";
const baseURL = "http://127.0.0.1:8173";
export default defineConfig({
  testDir: "./tests",
  testMatch: "**/*.spec.ts",
  workers: 1,
  use: { baseURL },
  webServer: [{
    command:
      "python -m uvicorn backend.app.main:app --host 127.0.0.1 --port 8173 --no-access-log",
    cwd: "..",
    url: baseURL + "/api/health",
    env: { PERMITTED_ORIGIN: baseURL, DEMO_MODE: "true", LOCAL_UPLOADS: "true", SARVAM_API_KEY: "" },
    timeout: 90000,
  },{
    command: "python -m scripts.fixture",
    cwd: "..",
    url: "http://127.0.0.1:4174/browser-form.html",
    timeout: 60000,
    reuseExistingServer: !process.env.CI,
  }],
});
