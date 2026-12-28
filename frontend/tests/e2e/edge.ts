import {
  chromium,
  test as base,
  type BrowserContext,
  type Page,
} from "@playwright/test";
import { existsSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { online } from "./account";

/** The real extension in a real browser. */
const BUILT = resolve("dist-extension");
export const ID = "dadkfbdigmbakfoohhmgobeomffncnkl";
export const APP = process.env.E2E_URL ?? "http://127.0.0.1:8201";

export const test = base.extend<{ edge: BrowserContext }>({
  // eslint-disable-next-line no-empty-pattern
  edge: async ({}, use) => {
    const profile = await mkdtemp(join(tmpdir(), "sevaidesk-"));
    const context = await chromium.launchPersistentContext(profile, {
      // Playwright's own browser is blocked on some Windows computers. Edge is always there.
      channel: process.platform === "win32" ? "msedge" : "chromium",
      headless: true,
      locale: "en-IN",
      viewport: { width: 1200, height: 850 },
      args: [
        `--disable-extensions-except=${BUILT}`,
        `--load-extension=${BUILT}`,
      ],
    });
    context.setDefaultTimeout(12_000);
    await online(context);
    await use(context);
    await context.close();
    await rm(profile, { recursive: true, force: true, maxRetries: 5 });
  },
});
test.skip(!existsSync(BUILT), "Run npm run build first");

/** The panel as a tab of its own, told which portal tab it belongs to. */
export async function beside(edge: BrowserContext, portal: Page) {
  const panel = await edge.newPage();
  panel.on("pageerror", (e) => {
    throw e;
  });
  await panel.goto(`chrome-extension://${ID}/panel.html`);
  const tab = await panel.evaluate(async (url) => {
    const [t] = await chrome.tabs.query({ url: url + "*" });
    return t.id;
  }, portal.url());
  await panel.setViewportSize({ width: 380, height: 850 });
  await panel.goto(`chrome-extension://${ID}/panel.html?tab=${tab}`);
  return panel;
}
export const captcha = async (portal: Page) =>
  portal
    .locator("[name=captcha]")
    .fill((await portal.locator("canvas").getAttribute("data-code"))!);
