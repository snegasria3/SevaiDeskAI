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
export const BUILT = resolve("dist-extension");
export const ID = "dadkfbdigmbakfoohhmgobeomffncnkl";
export const APP = process.env.E2E_URL ?? "http://127.0.0.1:8201";

export const test = base.extend<{ edge: BrowserContext; viaDevTools: boolean }>(
  {
    viaDevTools: [false, { option: true }],
    edge: async ({ viaDevTools }, use) => {
      const profile = await mkdtemp(join(tmpdir(), "sevaidesk-"));
      const context = await chromium.launchPersistentContext(profile, {
        // Playwright's own browser is blocked on some Windows computers. Edge is always there.
        channel: process.platform === "win32" ? "msedge" : "chromium",
        headless: !(process.platform === "linux" && process.env.CI),
        locale: "en-IN",
        viewport: { width: 1200, height: 850 },
        ignoreDefaultArgs: viaDevTools ? ["--disable-extensions"] : undefined,
        args: viaDevTools
          ? ["--enable-unsafe-extension-debugging"]
          : [
              `--disable-extensions-except=${BUILT}`,
              `--load-extension=${BUILT}`,
            ],
      });
      try {
        if (viaDevTools) {
          const devTools = await context.browser()!.newBrowserCDPSession();
          try {
            await devTools.send("Extensions.loadUnpacked", { path: BUILT });
          } finally {
            await devTools.detach();
          }
        }
        context.setDefaultTimeout(12_000);
        await online(context);
        // The tests look at the panel in a tab, and two panels would work against each other.
        await sidePanel(context, false);
        await use(context);
      } finally {
        await context.close();
        await rm(profile, { recursive: true, force: true, maxRetries: 5 });
      }
    },
  },
);
test.skip(!existsSync(BUILT), "Run npm run build first");

/** Allows or forbids the browser's own side panel. */
export async function sidePanel(edge: BrowserContext, enabled: boolean) {
  const page = await edge.newPage();
  await page.goto(`chrome-extension://${ID}/manifest.json`);
  await page.evaluate(
    (on) => chrome.sidePanel.setOptions({ enabled: on, path: "panel.html" }),
    enabled,
  );
  await page.close();
}

/** The panel as a tab of its own, told which portal tab it belongs to. */
export async function beside(edge: BrowserContext, portal: Page) {
  const panel = await edge.newPage();
  panel.on("pageerror", (e) => {
    throw e;
  });
  // The panel opens once, as for a person. Opening it is what starts the filling.
  await panel.goto(`chrome-extension://${ID}/manifest.json`);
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
