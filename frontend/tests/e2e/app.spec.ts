import { expect, test, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { unzipSync } from "fflate";
import { PDFDocument, StandardFonts } from "pdf-lib";

test.beforeEach(({ page }) => {
  page.on("pageerror", (error) => {
    throw error;
  });
});

const step = (page: Page, n: number) =>
  page
    .locator(".steps button")
    .nth(n - 1)
    .click();
const slot = (page: Page, name: string) =>
  page.locator(".slot").filter({ hasText: name }).first();

async function english(page: Page, path = "/") {
  await page.goto(path);
  await page.getByRole("button", { name: "English" }).click();
}
async function open(page: Page, name: string) {
  await english(page, "/services");
  await page.getByRole("searchbox").fill(name);
  await page.locator(".service").first().click();
  await expect(page.locator(".steps, .notice.warn").first()).toBeVisible();
}
async function answer(page: Page, question: RegExp, choice: string) {
  await page
    .getByRole("group", { name: question })
    .getByLabel(choice, { exact: true })
    .check();
}
async function samples(page: Page) {
  await step(page, 2);
  await page.getByRole("button", { name: "Try with sample papers" }).click();
}
async function saved(page: Page, button: string) {
  const wait = page.waitForEvent("download");
  await page.getByRole("button", { name: button }).click();
  return readFile(await (await wait).path());
}
async function pdf(...pages: string[]) {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (const text of pages)
    doc.addPage([300, 200]).drawText(text, { x: 20, y: 120, size: 14, font });
  return {
    name: "practice.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from(await doc.save()),
  };
}
/** Draws a noisy picture in the page, so its size is realistic. */
async function picture(page: Page, width: number, height: number) {
  const url = await page.evaluate(
    ([w, h]) => {
      const c = Object.assign(document.createElement("canvas"), {
        width: w,
        height: h,
      });
      const x = c.getContext("2d")!;
      const d = x.createImageData(w, h);
      let s = 7;
      for (let i = 0; i < d.data.length; i++)
        d.data[i] =
          i % 4 === 3 ? 255 : 90 + ((s = (s * 16807) % 2147483647) % 90);
      x.putImageData(d, 0, 0);
      return c.toDataURL("image/jpeg", 0.95);
    },
    [width, height],
  );
  return {
    name: "picture.jpg",
    mimeType: "image/jpeg",
    buffer: Buffer.from(url.split(",")[1], "base64"),
  };
}

test("income certificate from Tamil search to ZIP @phone", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("lang", "ta");
  const box = page.getByRole("textbox").first();
  await box.fill("வருமான சான்றிதழ் வேண்டும்");
  await box.press("Enter");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "வருமானச் சான்றிதழ்",
  );
  await page.getByRole("button", { name: "English" }).click();
  await answer(page, /salary/i, "Yes");
  await answer(page, /land/i, "No");
  await answer(page, /business/i, "No");
  await page.getByLabel("I checked the portal for this").check();

  await samples(page);
  await expect(page.locator(".progress")).toHaveText("6 of 6 ready", {
    timeout: 30_000,
  });

  // The practice papers disagree on the date of birth on purpose.
  await step(page, 4);
  await expect(page.getByText("Not complete yet.")).toBeVisible();
  await step(page, 3);
  const conflict = page.locator(".conflicts li");
  await expect(conflict).toHaveCount(1);
  await expect(conflict).toContainText("12/04/1998");
  await expect(conflict).toContainText("21/04/1998");
  await page.locator('input[value="21/04/1998"]').fill("12/04/1998");
  await expect(conflict).toHaveCount(0);

  await step(page, 4);
  await expect(
    page.getByText("Everything on the list is prepared."),
  ).toBeVisible();
  const files = unzipSync(await saved(page, "Download all (ZIP)"));
  const names = Object.keys(files);
  expect(names).toHaveLength(7);
  expect(files["01-photo.jpg"].length).toBeLessThanOrEqual(50_000);
  for (const n of names.filter((n) => /^0[2-9]/.test(n)))
    expect(files[n].length).toBeLessThanOrEqual(200_000);
  const report = new TextDecoder().decode(files["readiness-report.html"]);
  expect(report).not.toContain("Meena");
  const manifest = JSON.parse(new TextDecoder().decode(files["manifest.json"]));
  expect(manifest.state).toBe("ready");
  for (const item of manifest.items)
    if (item.file) expect(files[item.file.name].length).toBe(item.file.bytes);
});

test("closed exam gives exact photo and signature but never says ready", async ({
  page,
}) => {
  await open(page, "TNPSC");
  await expect(
    page.getByText(/Applications closed on 2026-11-08/),
  ).toBeVisible();
  for (const q of await page.locator("fieldset").all())
    await q.getByLabel("No", { exact: true }).check();
  await page.getByLabel("Done").check();
  await samples(page);
  const photo = slot(page, "photo");
  await expect(photo.locator(".result")).toContainText("130×170 px", {
    timeout: 30_000,
  });
  await photo.getByRole("button", { name: "Adjust" }).click();
  await page.getByLabel("Name printed under the photo").fill("MEENA R");
  await page.getByLabel("Real date the photo was taken").fill("20/10/2026");
  await page.getByRole("button", { name: "Use this" }).click();
  await expect(page.locator(".progress")).toHaveText("3 of 3 ready", {
    timeout: 30_000,
  });
  await step(page, 4);
  await expect(
    page.getByText("Prepared for practice. This application is closed."),
  ).toBeVisible();
  const files = unzipSync(await saved(page, "Download all (ZIP)"));
  const jpg = files["01-photo.jpg"];
  expect(jpg.length).toBeGreaterThanOrEqual(20_480);
  expect(jpg.length).toBeLessThanOrEqual(50_000);
  expect([jpg[13], jpg[14] * 256 + jpg[15]]).toEqual([1, 200]);
  expect(files["02-signature.jpg"].length).toBeGreaterThanOrEqual(10_240);
  expect(files["02-signature.jpg"].length).toBeLessThanOrEqual(20_000);
});

test("lost and damaged mark sheets ask for different papers", async ({
  page,
}) => {
  await open(page, "Duplicate SSLC");
  await page.locator("fieldset input").nth(0).check();
  const needed = page.locator(".req.missing strong");
  await expect(needed.filter({ hasText: /police/i })).toHaveCount(1);
  await page.locator("fieldset input").nth(2).check();
  await expect(needed).toHaveCount(1);
  await expect(needed).toContainText(/damaged/i);
});

test("service without a verified list invents nothing", async ({ page }) => {
  await english(page, "/services");
  await page
    .locator(".service", { hasText: "Official link only" })
    .first()
    .click();
  await expect(
    page.getByText("We have not verified the documents"),
  ).toBeVisible();
  await expect(page.locator(".reqs")).toHaveCount(0);
  await expect(
    page.getByRole("link", { name: "Open the official site" }),
  ).toHaveAttribute("href", /^https:/);
});

test("clearing leaves nothing for the next customer", async ({
  page,
  context,
}) => {
  await open(page, "REV-103");
  await samples(page);
  await expect(page.locator(".pages li")).toHaveCount(5, { timeout: 30_000 });
  const other = await context.newPage();
  await other.goto("/prepare");
  await expect(other.locator(".steps")).toHaveCount(0);
  await page.getByRole("button", { name: "Clear", exact: true }).click();
  await page.getByRole("button", { name: "Clear everything" }).click();
  await page.goBack();
  await expect(page.getByText("No application is open")).toBeVisible();
  const kept = await page.evaluate(async () => [
    localStorage.length,
    sessionStorage.length,
    (await indexedDB.databases()).length,
    (await caches.keys()).length,
  ]);
  expect(kept).toEqual([0, 0, 0, 0]);
  expect(await context.cookies()).toEqual([]);
});

test("customer files never leave the browser", async ({ page }) => {
  const bodies: string[] = [];
  page.on(
    "request",
    (r) => r.method() !== "GET" && bodies.push(r.postData() ?? ""),
  );
  await open(page, "REV-103");
  await samples(page);
  await expect(page.locator(".pages li")).toHaveCount(5, { timeout: 30_000 });
  expect(bodies.length).toBeGreaterThan(0);
  expect(bodies.join()).not.toMatch(/Meena|Ravi|sample-|1998|%PDF/);
});

test("rejects a fake file and replaces a photo", async ({ page }) => {
  await open(page, "REV-103");
  await step(page, 2);
  await page.locator(".drop input").setInputFiles({
    name: "x.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from("MZ not a pdf"),
  });
  await expect(page.getByRole("alert")).toContainText("x.pdf");
  const photo = slot(page, "photo");
  await photo
    .locator("input[type=file]")
    .setInputFiles(await picture(page, 400, 500));
  await expect(photo.locator(".result")).toBeVisible();
  await photo
    .locator("input[type=file]")
    .setInputFiles(await picture(page, 440, 500));
  await expect(photo.locator(".pages li")).toHaveCount(1);
  await expect(photo.locator(".pages")).toContainText("440×500");
});

test("PDF tools", async ({ page }) => {
  await english(page, "/tools/split");
  await page
    .locator(".drop input")
    .setInputFiles(await pdf("one", "two", "three"));
  await page.getByRole("textbox").fill("2-9");
  await expect(page.getByRole("button", { name: /Make a PDF/ })).toBeDisabled();
  await page.getByRole("textbox").fill("3, 1");
  await page.getByRole("button", { name: /Make a PDF/ }).click();
  expect(
    (await PDFDocument.load(await saved(page, "Download"))).getPageCount(),
  ).toBe(2);

  await page.getByRole("link", { name: /Join, reorder/ }).click();
  await page
    .locator(".drop input")
    .setInputFiles([await pdf("a", "b"), await picture(page, 600, 400)]);
  await page.getByRole("button", { name: "Move page 3 up" }).click();
  await page.getByRole("button", { name: "Rotate page 1" }).click();
  await page.getByRole("button", { name: "Join into one PDF" }).click();
  const joined = await PDFDocument.load(await saved(page, "Download"));
  expect(joined.getPageCount()).toBe(3);
  expect(joined.getPage(0).getRotation().angle).toBe(90);
  expect(Math.round(joined.getPage(1).getWidth())).toBe(842);

  await page.getByRole("link", { name: /PDF pages to JPG/ }).click();
  await page.locator(".drop input").setInputFiles(await pdf("a", "b"));
  await expect(page.locator(".made img")).toHaveCount(2);
});

test("compress reaches the limit or refuses", async ({ page }) => {
  await english(page, "/tools/merge");
  await page
    .locator(".drop input")
    .setInputFiles(await picture(page, 1600, 1200));
  await page.getByRole("button", { name: "Join into one PDF" }).click();
  const big = await saved(page, "Download");
  expect(big.length).toBeGreaterThan(300_000);
  await page.getByRole("link", { name: /Make a PDF smaller/ }).click();
  await page.locator(".drop input").setInputFiles({
    name: "big.pdf",
    mimeType: "application/pdf",
    buffer: big,
  });
  await page.getByLabel(/Largest size/).fill("200");
  await page.getByRole("button", { name: "Make it smaller" }).click();
  await expect(page.locator(".result, .error")).toBeVisible({
    timeout: 30_000,
  });
  if (await page.locator(".result").count())
    expect((await saved(page, "Download")).length).toBeLessThanOrEqual(200_000);
  await page.getByLabel(/Largest size/).fill("1");
  await page.getByRole("button", { name: "Make it smaller" }).click();
  await expect(page.locator(".error")).toBeVisible({ timeout: 30_000 });
});

test("photo tools @phone", async ({ page }) => {
  await english(page, "/tools/photo");
  await page
    .locator(".drop input")
    .setInputFiles(await picture(page, 900, 1200));
  await page.getByLabel("Width").fill("200");
  await page.getByLabel("Height").fill("230");
  await page.getByLabel("At least").fill("20");
  await page.getByLabel("At most").fill("50");
  const crop = page.locator(".crop-box");
  await crop.press("-");
  const before = await crop.getAttribute("style");
  await crop.press("ArrowRight");
  expect(await crop.getAttribute("style")).not.toBe(before);
  await page.getByRole("button", { name: "Make the photo" }).click();
  await expect(page.locator(".result")).toContainText("200×230 px");
  const jpg = await saved(page, "Download");
  expect(jpg.length).toBeGreaterThanOrEqual(20_480);
  expect(jpg.length).toBeLessThanOrEqual(50_000);

  await page.goto("/tools/sheet");
  await page.getByRole("button", { name: "English" }).click();
  await page
    .locator(".drop input")
    .setInputFiles(await picture(page, 700, 900));
  await page.getByRole("button", { name: "Make the sheet" }).click();
  const sheet = await PDFDocument.load(await saved(page, "Download"));
  expect(sheet.getPage(0).getWidth()).toBeCloseTo(595.28, 0);
});

test("scan and card tools", async ({ page }) => {
  await english(page, "/tools/scan");
  await page
    .locator(".drop input")
    .setInputFiles(await picture(page, 1000, 800));
  await page
    .getByRole("button", { name: "Top left corner" })
    .press("ArrowRight");
  await page.getByRole("button", { name: "Straighten", exact: true }).click();
  await expect(page.locator(".result")).toBeVisible();
  await page.getByRole("link", { name: /Card front/ }).click();
  for (const i of [0, 1])
    await page
      .locator(".drop input")
      .nth(i)
      .setInputFiles(await picture(page, 860, 540));
  await page.getByRole("button", { name: "Make the A4 page" }).click();
  expect(
    (await PDFDocument.load(await saved(page, "Download"))).getPageCount(),
  ).toBe(1);
});

test("search still works when the server is down, then recovers", async ({
  page,
}) => {
  await page.route("**/api/services", (r) => r.abort());
  await page.goto("/");
  await expect(page.getByRole("alert")).toBeVisible();
  await page.unroute("**/api/services");
  await page.getByRole("alert").getByRole("button").click();
  await expect(page.locator(".service")).toHaveCount(8);
});

test("assistant shows what it did and falls back to search", async ({
  page,
}) => {
  await page.route("**/api/health", (r) =>
    r.fulfill({ json: { ok: true, ai: "live", services: 50 } }),
  );
  await page.route("**/api/agent", (r) =>
    r.fulfill({
      json: {
        reply: "The income certificate is open.",
        actions: [
          { type: "open_service", service_id: "income" },
          { type: "set_answer", question_id: "salaried", value: true },
        ],
        log: [{ tool: "open_service", ok: true }],
        source: "sarvam",
      },
    }),
  );
  await english(page);
  const box = page.getByRole("textbox").first();
  await box.fill("income, father gets a salary");
  await box.press("Enter");
  await expect(page.locator(".say.ai")).toHaveText(
    "The income certificate is open.",
  );
  await expect(
    page.getByRole("group", { name: /salary/i }).getByLabel("Yes"),
  ).toBeChecked();
  await page.getByRole("link", { name: "SevaiDesk AI" }).click();
  await page.getByRole("button", { name: "Clear", exact: true }).click();
  await page.getByRole("button", { name: "Clear everything" }).click();
  await page.unroute("**/api/agent");
  await page.route("**/api/agent", (r) =>
    r.fulfill({ status: 502, json: { detail: { code: "provider_busy" } } }),
  );
  await page.locator(".hero input").fill("community certificate");
  await page.locator(".hero input").press("Enter");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(/Community/);
});

test("no sideways scrolling @phone", async ({ page }) => {
  for (const path of [
    "/",
    "/services",
    "/tools",
    "/tools/merge",
    "/about",
    "/prepare",
  ]) {
    await page.goto(path);
    await expect(page.locator("h1")).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth - innerWidth,
      ),
      path,
    ).toBeLessThanOrEqual(0);
  }
});
