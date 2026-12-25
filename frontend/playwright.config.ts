import { defineConfig } from "@playwright/test";
import { tmpdir } from "node:os";
import { join } from "node:path";
const baseURL = "http://127.0.0.1:8173";
// A throwaway vault and a made-up operator that exist only for these tests.
const vault = join(tmpdir(), "sevaidesk-e2e-" + Date.now());
export default defineConfig({
  testDir: "./tests",
  testMatch: "**/*.spec.ts",
  workers: 1,
  use: { baseURL },
  webServer: [
    {
      command:
        "python -m scripts.provision_operator --username e2e --password-env E2E_PASSWORD && " +
        "python -m uvicorn backend.app.main:app --host 127.0.0.1 --port 8173 --no-access-log",
      cwd: "..",
      url: baseURL + "/api/health",
      env: {
        PERMITTED_ORIGIN: baseURL,
        DEMO_MODE: "true",
        LOCAL_UPLOADS: "true",
        VAULT_ENABLED: "true",
        DATA_DIR: join(vault, "data"),
        VAULT_KEY_FILE: join(vault, "key"),
        E2E_PASSWORD: "synthetic-e2e-password",
        SARVAM_API_KEY: "",
      },
      timeout: 90000,
    },
    {
      command: "python -m scripts.fixture",
      cwd: "..",
      url: "http://127.0.0.1:4174/browser-form.html",
      timeout: 60000,
      reuseExistingServer: !process.env.CI,
    },
  ],
});
