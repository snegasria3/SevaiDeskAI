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

/** An invented page photographed at an angle on a dark table, with a shadow across it. */
async function phonePhoto(page: Page, type = "image/jpeg") {
  const url = await page.evaluate((t) => {
    const c = Object.assign(document.createElement("canvas"), {
      width: 1500,
      height: 2000,
    });
    const x = c.getContext("2d")!;
    x.fillStyle = "#3b3029";
    x.fillRect(0, 0, 1500, 2000);
    x.translate(750, 1000);
    x.rotate(-0.1);
    const light = x.createLinearGradient(-500, -700, 500, 700);
    light.addColorStop(0, "#ece8e0");
    light.addColorStop(1, "#99948a");
    x.fillStyle = light;
    x.fillRect(-500, -700, 1000, 1400);
    x.fillStyle = "#222";
    x.font = "44px Arial";
    for (let i = 0; i < 16; i++)
      x.fillText("Invented practice text for testing", -400, -560 + i * 70);
    return c.toDataURL(t, 0.95);
  }, type);
  const buffer = Buffer.from(url.split(",")[1], "base64");
  return { name: "phone." + type.split("/")[1], mimeType: type, buffer };
}

test("dropping a crooked photo at home gives a straight, bright, small page @phone", async ({
  page,
}) => {
  await english(page);
  await page
    .locator(".quick-fix input")
    .setInputFiles([
      await phonePhoto(page),
      await phonePhoto(page, "image/webp"),
    ]);
  await expect(page.locator(".fix.done")).toHaveCount(2, { timeout: 30_000 });
  const first = page.locator(".fix").first();
  await expect(first).toContainText("Page edges found and straightened.");
  await expect(first).toContainText("Shadows removed");
  await page.getByLabel("50 KB", { exact: true }).check();
  await expect(first.locator(".sizes strong")).toHaveText(/^[34]\d\.?\d* KB/, {
    timeout: 30_000,
  });
  await expect(page.locator(".fix.done")).toHaveCount(2, { timeout: 30_000 });
  const files = unzipSync(await saved(page, "Download all 2"));
  expect(Object.keys(files)).toHaveLength(2);
  for (const f of Object.values(files)) {
    expect([f[0], f[1]]).toEqual([0xff, 0xd8]);
    expect(f.length).toBeLessThanOrEqual(50_000);
  }
  // The table is gone and the shadowed corner is now light.
  const corner = await page.evaluate(async () => {
    const img = document.querySelector<HTMLImageElement>(".compare img")!;
    const c = document.createElement("canvas");
    c.width = img.naturalWidth;
    c.height = img.naturalHeight;
    const x = c.getContext("2d")!;
    x.drawImage(img, 0, 0);
    const p = x.getImageData(c.width - 30, c.height - 30, 1, 1).data;
    return { light: p[0], ratio: c.height / c.width };
  });
  expect(corner.light).toBeGreaterThan(200);
  expect(corner.ratio).toBeGreaterThan(1.3);
  expect(corner.ratio).toBeLessThan(1.5);
});

test("fixer refuses what it cannot open and keeps small PDFs unchanged", async ({
  page,
}) => {
  await english(page, "/tools/fix");
  await page.locator(".drop input").setInputFiles([
    await pdf("one"),
    {
      name: "photo.heic",
      mimeType: "image/heic",
      buffer: Buffer.from("\0\0\0\x18ftypheic00000000"),
    },
  ]);
  await expect(page.getByRole("alert")).toContainText("HEIC");
  await expect(page.locator(".fix.done")).toContainText("unchanged");
});

test("official fees and the full e-Sevai list", async ({ page }) => {
  await open(page, "REV-103");
  await expect(page.locator(".official .amounts")).toContainText("₹60");
  await expect(page.locator(".official .live")).toContainText(
    /Saved copy|Live/,
  );
  await page.getByRole("link", { name: "Services" }).click();
  await page.getByRole("link", { name: "Full official e-Sevai list" }).click();
  await expect
    .poll(() => page.locator(".official-list > li").count())
    .toBeGreaterThan(100);
  await page.getByRole("searchbox").fill("ration card");
  await expect(page.locator(".official-list > li").first()).toContainText(
    "Ration Card",
  );
});

test("warns when an official page has changed", async ({ page }) => {
  await page.route("**/api/official/income", (r) =>
    r.fulfill({
      json: {
        live: true,
        list_url: "https://example.gov.in/",
        page_updated: null,
        checked_at: new Date().toISOString(),
        rows: [],
        sources: [{ id: "man-103", state: "changed" }],
        notices: [],
        site: "ok",
      },
    }),
  );
  await open(page, "REV-103");
  await expect(page.locator(".official .notice")).toContainText(
    "has changed since we reviewed",
  );
  await expect(page.locator(".official .live")).toContainText("Live");
});

test("replies are spoken in the language of the screen and can be silenced", async ({
  page,
}) => {
  const spoken: { text: string; lang: string }[] = [];
  await page.route("**/api/health", (r) =>
    r.fulfill({ json: { ok: true, ai: "live", services: 50 } }),
  );
  await page.route("**/api/agent", (r) =>
    r.fulfill({
      json: { reply: "சரி. OK.", actions: [], log: [], source: "sarvam" },
    }),
  );
  await page.route("**/api/say", async (r) => {
    spoken.push(r.request().postDataJSON());
    await r.fulfill({ body: Buffer.from("ID3"), contentType: "audio/mpeg" });
  });
  await page.goto("/");
  await expect(page.locator(".hero .hint")).toBeVisible();
  const send = async () => {
    await page.locator(".hero input").fill("hello");
    await page.locator(".hero input").press("Enter");
  };
  await send();
  await expect.poll(() => spoken.length).toBe(1);
  expect(spoken[0]).toEqual({ text: "சரி. OK.", lang: "ta" });
  await page.getByRole("button", { name: "English" }).click();
  await send();
  await expect.poll(() => spoken.length).toBe(2);
  expect(spoken[1].lang).toBe("en");
  await page.getByRole("button", { name: "Speaks replies" }).click();
  await send();
  await expect(page.locator(".say.ai:not(.typing)")).toHaveCount(3);
  expect(spoken).toHaveLength(2);
});

test("nothing moves when the device asks for less motion", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await expect(page.locator(".card")).toHaveCount(8);
  expect(
    await page.evaluate(
      () =>
        document.getAnimations().filter((a) => a.playState === "running")
          .length,
    ),
  ).toBe(0);
});
