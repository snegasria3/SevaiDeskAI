import { expect, test, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { unzipSync } from "fflate";
import { PDFDocument, StandardFonts } from "pdf-lib";
import { deviceOnly, online } from "./account";
import { photograph, PAPERS } from "./photos";
import { addCustomers, enableSaving, english as inEnglish } from "./steps";

test.beforeEach(async ({ page, context }) => {
  await online(context);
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
  await inEnglish(page);
}
/** Services without a list, or closed ones, are found by asking for them. */
async function askFor(page: Page, words: string) {
  await page.goto("/");
  await page.locator(".composer textarea").fill(words);
  await page.locator(".composer textarea").press("Enter");
}
async function open(page: Page, name: string) {
  await english(page, "/services");
  await page.getByRole("searchbox").fill(name);
  await page.locator(".service").first().click();
  await toForm(page);
}
async function toForm(page: Page) {
  await page.locator(".top .progress").click();
  await expect(page.locator(".steps")).toBeVisible();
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

type Papers = { name: string; mimeType: string; buffer: Buffer };

/** Synthetic uploads enter the same path as an operator's own files. */
async function uploadCounterPapers(page: Page) {
  await step(page, 2);
  const files = await Promise.all([
    picture(page, 300, 400).then((p) => ({
      ...p,
      name: "applicant-photo.jpg",
    })),
    pdf(
      "Practice address proof",
      "Name: Meena Ravi",
      "Date of birth: 12/04/1998",
    ).then((p) => ({ ...p, name: "address-proof.pdf" })),
    pdf("Practice PAN copy, family head", "Name: Ravi Kumar").then((p) => ({
      ...p,
      name: "pan-family-head.pdf",
    })),
    pdf(
      "Practice self-declaration",
      "Name: Meena Ravi",
      "Date of birth: 21/04/1998",
    ).then((p) => ({ ...p, name: "self-declaration.pdf" })),
    pdf(
      "Practice salary certificate",
      "Name: Ravi Kumar",
      "Monthly salary: 18500",
    ).then((p) => ({ ...p, name: "salary-certificate.pdf" })),
  ]);
  await page.locator(".drop input[type=file]").first().setInputFiles(files);
}

/** Files wait in the message box until they are sent. */
async function sendPapers(page: Page, files: Papers | Papers[]) {
  const count = [files].flat().length;
  await page.locator(".composer input[type=file]").setInputFiles(files);
  await expect(page.locator(".attached .file")).toHaveCount(count);
  await page.locator(".composer").getByRole("button", { name: "Send" }).click();
}

/** The agent answers as a stream of lines, ending with "done". */
const stream = (
  reply: string,
  actions: unknown[] = [],
  steps: unknown[] = [],
) => ({
  contentType: "application/x-ndjson",
  body: [
    { type: "model", op: "agent", model: "sarvam-105b", ms: 900, inr: 0.02 },
    ...steps,
    { type: "done", reply, actions, log: [] },
  ]
    .map((x) => JSON.stringify(x) + "\n")
    .join(""),
});
const aiOn = (page: Page) =>
  page.route("**/api/health", (r) =>
    r.fulfill({ json: { ok: true, ai: "live", services: 50 } }),
  );
const silent = (page: Page) =>
  page.route("**/api/say", (r) => r.fulfill({ status: 503, json: {} }));

test("income certificate from Tamil search to ZIP @phone", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("lang", "ta");
  const box = page.getByRole("textbox").first();
  await box.fill("வருமான சான்றிதழ் வேண்டும்");
  await box.press("Enter");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "வருமானச் சான்றிதழ்",
  );
  await inEnglish(page);
  // One question at a time, answered with a tap or by typing.
  const next = page.locator(".next");
  await expect(next).toContainText("CAN number");
  await next.getByRole("button", { name: "Yes", exact: true }).click();
  await expect(next).toContainText(/salary/i);
  await next.getByRole("button", { name: "Yes" }).click();
  await expect(next).toContainText(/land/i);
  await box.fill("no");
  await box.press("Enter");
  await expect(next).toContainText(/business/i);
  await next.getByRole("button", { name: "No", exact: true }).click();
  // The notes say which papers count, what it costs and how long it takes.
  const notes = page.locator(".brief .notes");
  await page.getByText("Full notes: cost, time and rules").click();
  await expect(notes).toContainText("Papers to bring");
  await expect(notes).toContainText("Any one of these:");
  await expect(notes).toContainText("e-Sevai service charge");
  await expect(notes).toContainText("If papers differ");
  await expect(page.locator(".steps")).toHaveCount(0);
  await next.getByRole("link", { name: "Open the form" }).click();
  await expect(
    page.getByRole("group", { name: /salary/i }).getByLabel("Yes"),
  ).toBeChecked();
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
  await english(page);
  await askFor(page, "TNPSC Group 4");
  await toForm(page);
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
  // It is not offered on the Services page, and only its official link is given when asked for.
  await english(page, "/services");
  await page.getByRole("searchbox").fill("Patta");
  await expect(page.locator(".service")).toHaveCount(0);
  await askFor(page, "patta transfer");
  await expect(page.getByText("I have no verified paper list")).toBeVisible();
  await expect(page.locator(".reqs")).toHaveCount(0);
  await expect(
    page.getByRole("link", { name: "Official site" }),
  ).toHaveAttribute("href", /^https:/);
});

test("deleting an application leaves only the saved customer", async ({
  page,
  context,
}) => {
  await open(page, "REV-103");
  await samples(page);
  await expect(page.locator(".pages li")).toHaveCount(5, { timeout: 30_000 });
  const other = await context.newPage();
  await other.goto("/prepare");
  await expect(other.locator(".steps")).toHaveCount(0);
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Delete", exact: true })
    .click();
  await page.goBack();
  await expect(
    page.getByRole("heading", { name: "No application is open" }),
  ).toBeVisible();
  const kept = await page.evaluate(async () => [
    localStorage.length,
    sessionStorage.length,
    (await caches.keys()).length,
    // Only the customer and the operator's own settings stay, sealed.
    ...(await new Promise<string[]>((done) => {
      const o = indexedDB.open("sevaidesk");
      o.onsuccess = () => {
        const all = o.result.transaction("sealed").objectStore("sealed");
        all.getAllKeys().onsuccess = (e) =>
          done(
            (e.target as IDBRequest<string[]>).result.map(
              (key) => key.split("/")[1],
            ),
          );
      };
    })),
  ]);
  expect(kept.filter((key) => key !== "customer")).toEqual([
    0,
    0,
    0,
    "settings",
  ]);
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
  await page.getByRole("link", { name: /Print a card/ }).click();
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
  await expect(
    page.locator(".usual .replies").first().getByRole("button"),
  ).toHaveCount(6);
});

test("assistant shows what it did and falls back to search", async ({
  page,
}) => {
  await aiOn(page);
  await page.route("**/api/agent", (r) =>
    r.fulfill(
      stream("The income certificate is open.", [
        { type: "open_service", service_id: "income" },
        { type: "set_answer", question_id: "salaried", value: true },
      ]),
    ),
  );
  await silent(page);
  await english(page);
  const box = page.getByRole("textbox").first();
  await box.fill("income, father gets a salary");
  await box.press("Enter");
  await expect(page.locator(".turn .words")).toHaveText(
    "The income certificate is open.",
  );
  // The salary answer is kept while the earlier CAN question is answered.
  await expect(page.locator(".next")).toContainText("CAN number");
  await page
    .locator(".next")
    .getByRole("button", { name: "Yes", exact: true })
    .click();
  await expect(page.locator(".next")).toContainText(/land/i);
  await page.getByRole("link", { name: "SevaiDesk AI" }).click();
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Delete", exact: true })
    .click();
  await page.unroute("**/api/agent");
  await page.route("**/api/agent", (r) =>
    r.fulfill({ status: 502, json: { detail: { code: "provider_busy" } } }),
  );
  await page.locator(".composer textarea").fill("community certificate");
  await page.locator(".composer textarea").press("Enter");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(/Community/);
});

test("pages share one left edge and never scroll sideways @phone", async ({
  page,
}) => {
  for (const path of [
    "/customers",
    "/fill",
    "/tools/qr",
    "/",
    "/services",
    "/tools",
    "/tools/merge",
    "/about",
    "/prepare",
    "/cases",
    "/applications",
    "/settings",
  ]) {
    await page.goto(path);
    await expect(page.locator("h1")).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth - innerWidth,
      ),
      path,
    ).toBeLessThanOrEqual(0);
    const faults = await page.evaluate(() => {
      const found: string[] = [];
      const box = document.querySelector(".content");
      const left = (e: Element) => Math.round(e.getBoundingClientRect().left);
      if (box) {
        const edge = left(box) + parseFloat(getComputedStyle(box).paddingLeft);
        for (const e of box.children)
          if (e.clientWidth && Math.abs(left(e) - edge) > 1)
            found.push("off the edge: " + e.className);
      }
      for (const e of document.querySelectorAll(".tabs, .steps, .toolbar"))
        if (e.scrollHeight > e.clientHeight + 1)
          found.push("scrolls: " + e.className);
      return found;
    });
    expect(faults, path).toEqual([]);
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

test("dropping a crooked photo in the fixer gives a straight, bright, small page @phone", async ({
  page,
}) => {
  await english(page, "/tools/fix");
  await page
    .locator(".drop input")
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
  await page.getByRole("link", { name: "Official e-Sevai list" }).click();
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
  await aiOn(page);
  await page.route("**/api/agent", (r) => r.fulfill(stream("சரி. OK.")));
  await page.route("**/api/say", async (r) => {
    spoken.push(r.request().postDataJSON());
    await r.fulfill({ body: Buffer.from("ID3"), contentType: "audio/mpeg" });
  });
  await page.goto("/");
  await expect(page.locator(".composer button[aria-pressed]")).toBeVisible();
  const send = async () => {
    await page.locator(".composer textarea").fill("hello");
    await page.locator(".composer textarea").press("Enter");
  };
  await send();
  await expect.poll(() => spoken.length).toBe(1);
  expect(spoken[0]).toMatchObject({ text: "சரி. OK.", lang: "ta" });
  await inEnglish(page);
  await send();
  await expect.poll(() => spoken.length).toBe(2);
  expect(spoken[1].lang).toBe("en");
  await page.getByRole("button", { name: "Speak replies" }).click();
  await send();
  await expect(page.locator(".turn .words")).toHaveCount(3);
  expect(spoken).toHaveLength(2);
});

test("nothing moves when the device asks for less motion", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await expect(
    page.locator(".usual .replies").first().getByRole("button"),
  ).toHaveCount(6);
  expect(
    await page.evaluate(
      () =>
        document.getAnimations().filter((a) => a.playState === "running")
          .length,
    ),
  ).toBe(0);
});

const eye = (paper: keyof typeof PAPERS, more: object = {}) => ({
  found: true,
  papers: [PAPERS[paper].corners],
  side: "one",
  turns: 0,
  kind: "salary_certificate",
  title: "SALARY CERTIFICATE",
  legible: true,
  cut_off: false,
  fields: { name: "Kavitha Murugan", date_of_birth: "12/04/1998" },
  ...more,
});
const shot = async (page: Page, paper: keyof typeof PAPERS) => ({
  name: `IMG_${paper}.jpg`,
  mimeType: "image/jpeg",
  buffer: await photograph(page, PAPERS[paper]),
});

test("agent crops, reads and compares without asking for permission @phone", async ({
  page,
}) => {
  await aiOn(page);
  await silent(page);
  const turns: Record<string, unknown>[] = [];
  const sent: string[] = [];
  // Both papers belong to the applicant, with different dates of birth.
  await page.route("**/api/look*", (r) => {
    sent.push("look");
    const second = sent.filter((x) => x === "look").length === 2;
    return r.fulfill({
      headers: {
        "X-Used": JSON.stringify([
          { op: "look", model: "eye-model", ms: 2000, inr: 0.06 },
        ]),
      },
      json: second
        ? eye("cloth", {
            kind: "address_proof",
            fields: { name: "K. Murugan", date_of_birth: "21/04/1998" },
          })
        : eye("wood", { kind: "declaration" }),
    });
  });
  await page.route("**/api/judge", (r) => {
    sent.push("judge");
    return r.fulfill({ json: { same: {} } });
  });
  await page.route("**/api/agent", (r) => {
    turns.push(r.request().postDataJSON());
    return r.fulfill(
      turns.length === 1
        ? stream("Check the dates.", [
            { type: "open_service", service_id: "income" },
          ])
        : stream("Not expected."),
    );
  });
  await english(page, "/settings");
  await page.getByRole("link", { name: "Agent" }).click();
  await sendPapers(page, [await shot(page, "wood"), await shot(page, "cloth")]);
  await expect(page.locator(".turn .words")).toHaveText("Check the dates.", {
    timeout: 30_000,
  });
  // The thinking folds into one line and opens again. The papers stay in view.
  await expect(page.locator(".run ol")).toHaveCount(0);
  await page.getByRole("button", { name: /^Thought for/ }).click();
  await expect(page.locator(".run ol")).toContainText("Read a paper: ");
  await expect(page.locator(".run .paper.read")).toHaveCount(2);
  // The app itself asks, first the open questions, then the difference with both values.
  const next = page.locator(".next");
  for (const question of [/CAN number/, /salary/i, /land/i, /business/i]) {
    await expect(next).toContainText(question);
    await next.getByRole("button", { name: "Not sure" }).click();
  }
  await expect(next).toContainText("Name does not match");
  await next.getByRole("button", { name: "Check later" }).click();
  await expect(next).toContainText("12/04/1998");
  await expect(next).toContainText("21/04/1998");
  // The app says what the official pages say, and the chosen date goes into the form.
  await expect(next.locator(".rule")).toContainText("CAN");
  await next.getByRole("button", { name: "12/04/1998" }).click();
  // Then it asks for everything a form needs that the papers did not say.
  await next.getByRole("button", { name: "Fill a form" }).click();
  const mobile = next.getByLabel("Mobile number");
  await expect(mobile).toBeVisible();
  await expect(next.getByLabel("Date of birth")).toHaveCount(0);
  await mobile.fill("12345");
  await next.getByRole("button", { name: "Save details" }).click();
  await expect(next.getByRole("alert")).toContainText("10 digits");
  await mobile.fill("90000 00001");
  await next.getByLabel("Community").selectOption("BC");
  await next.getByRole("button", { name: "Save details" }).click();
  await expect(next.locator(".applicant")).toContainText("12-04-1998");
  await expect(next.locator(".applicant")).toContainText("9000000001");
  await expect(next).toContainText("Still empty:");
  await expect(page.locator(".composer textarea")).toBeInViewport();

  // Only kinds and reasons reach the chat model, never a name, date or file name.
  expect(JSON.stringify(turns)).not.toMatch(/Kavitha|Murugan|1998|IMG_/);
  const facts = turns[0] as {
    uploads: { kind: string }[];
    mismatches: { field: string }[];
  };
  expect(facts.uploads.map((u) => u.kind).sort()).toEqual([
    "address_proof",
    "declaration",
  ]);
  expect(facts.mismatches.length).toBeGreaterThan(0);

  // The clean page has no table left and stands upright.
  const paper = page.locator(".run .paper").first();
  const look = await paper.locator(".paper-clean").evaluate(async (img) => {
    const i = img as HTMLImageElement;
    await i.decode();
    const c = document.createElement("canvas");
    [c.width, c.height] = [i.naturalWidth, i.naturalHeight];
    const x = c.getContext("2d")!;
    x.drawImage(i, 0, 0);
    const at = (u: number, v: number) =>
      Math.min(...x.getImageData(u * c.width, v * c.height, 1, 1).data);
    return {
      ratio: c.height / c.width,
      edges: [at(0.03, 0.03), at(0.96, 0.03), at(0.96, 0.96), at(0.03, 0.96)],
    };
  });
  expect(look.ratio).toBeGreaterThan(1.2);
  expect(Math.min(...look.edges)).toBeGreaterThan(200);

  // A corner can be corrected by hand.
  await paper.click();
  await page
    .getByRole("button", { name: "Top left corner" })
    .press("ArrowRight");
  await page.getByRole("button", { name: "Use these corners" }).click();
  await expect(
    page.getByRole("button", { name: "Use these corners" }),
  ).toBeDisabled();
});

test("with AI reading off, every paper stays on the computer", async ({
  page,
}) => {
  await aiOn(page);
  await silent(page);
  const paths: string[] = [];
  page.on("request", (r) => {
    if (r.method() === "POST") paths.push(new URL(r.url()).pathname);
  });
  await page.route("**/api/agent", (r) =>
    r.fulfill(stream("I kept them here.")),
  );
  await english(page, "/settings");
  await page.getByLabel("Read papers with AI").uncheck();
  await page.getByRole("link", { name: "Agent" }).click();
  await sendPapers(page, await shot(page, "wood"));
  await expect(page.locator(".turn .words")).toHaveText("I kept them here.");
  expect(paths).not.toContain("/api/look");
  expect(paths).not.toContain("/api/extract");
});

/** Each reader of one page says another date of birth: the first look, two models, Document AI. */
async function misread(
  page: Page,
  dates: { look: string; near: string; second: string; third?: string },
) {
  const asked: string[] = [];
  const name = "Kavitha Murugan";
  await aiOn(page);
  await silent(page);
  await page.route("**/api/look*", (r) =>
    r.fulfill({
      json: eye("wood", { fields: { name, date_of_birth: dates.look } }),
    }),
  );
  await page.route("**/api/read*", (r) =>
    r.fulfill({
      json: eye("wood", {
        fields: { name, date_of_birth: dates.near },
        second: { name, date_of_birth: dates.second },
      }),
    }),
  );
  await page.route(/api\/extract/, (r) => {
    asked.push("Document AI");
    if (!dates.third) return r.fulfill({ status: 503, json: {} });
    return r.fulfill({
      json: r.request().url().endsWith("/result")
        ? {
            status: "completed",
            fields: { name, date_of_birth: dates.third },
          }
        : { token: "t" },
    });
  });
  await page.route("**/api/agent", (r) =>
    r.fulfill(stream("Please check f1.")),
  );
  await open(page, "REV-103");
  await page.getByRole("link", { name: "Back to the agent" }).click();
  await sendPapers(page, await shot(page, "wood"));
  // The internal id is never shown.
  await expect(page.locator(".turn .words")).toHaveText(
    "Please check Salary certificate.",
    { timeout: 30_000 },
  );
  await toForm(page);
  await step(page, 3);
  return { item: page.locator(".conflicts li"), asked };
}
test("an unclear reading is shown once and the operator decides", async ({
  page,
}) => {
  const { item } = await misread(page, {
    look: "14/04/1998",
    near: "12/04/1998",
    second: "13/04/1998",
  });
  await expect(item).toContainText("What does the paper say?");
  await expect(item.getByText("13/04/1998")).toHaveCount(1);
  await item.getByRole("button", { name: "12/04/1998" }).click();
  await expect(item).toHaveClass("ok");
});
test("the first look settles a misread date, and nothing more is paid", async ({
  page,
}) => {
  const { item, asked } = await misread(page, {
    look: "13/04/1998",
    near: "12/04/1998",
    second: "13/04/1998",
  });
  await expect(page.locator('input[value="13/04/1998"]').first()).toBeVisible();
  await expect(item).toHaveCount(0);
  expect(asked).toEqual([]);
});
test("Document AI settles it when three readings differ", async ({ page }) => {
  const { item } = await misread(page, {
    look: "14/04/1998",
    near: "12/04/1998",
    second: "13/04/1998",
    third: "12/04/1998",
  });
  await expect(page.locator('input[value="12/04/1998"]').first()).toBeVisible();
  await expect(item).toHaveCount(0);
});

test("PAN notes name each proof and the fee, and one Aadhaar serves two proofs @phone", async ({
  page,
}) => {
  await aiOn(page);
  await silent(page);
  let looks = 0;
  await page.route("**/api/look*", (r) =>
    r.fulfill({
      json:
        looks++ === 0
          ? eye("wood", {
              kind: "aadhaar",
              fields: {
                name: "Kavitha Murugan",
                father_name: "S Murugan",
                date_of_birth: "12/04/1998",
              },
            })
          : eye("cloth", {
              kind: "mark_sheet",
              fields: {
                name: "Kavitha Murugan",
                father_name: "Selvam Murugan",
                date_of_birth: "21/04/1998",
              },
            }),
    }),
  );
  await page.route("**/api/judge", (r) => r.fulfill({ json: { same: {} } }));
  await page.route("**/api/agent", (r) => r.fulfill(stream("Read.")));
  await english(page, "/settings");
  await page.getByRole("link", { name: "Services" }).click();
  await page.getByRole("searchbox").fill("New PAN");
  await page.locator(".service").first().click();
  const next = page.locator(".next");
  await expect(next.locator(".replies button").first()).toBeVisible();
  const no = next.getByRole("button", { name: "No", exact: true });
  await no.click();
  await expect(next).toContainText("under 18");
  await no.click();
  await expect(next).toContainText("free e-PAN");
  await no.click();
  const brief = page.locator(".brief");
  await expect(brief).toContainText("Proof of address");
  await expect(brief.locator("footer a").first()).toHaveAttribute(
    "href",
    /proteantech/,
  );
  await page.getByText("Full notes: cost, time and rules").click();
  const notes = brief.locator(".notes");
  for (const text of [
    "Proof of identity",
    "Proof of address",
    "Proof of date of birth",
    "Any one of these:",
    "alone covers:",
    "₹107",
    "₹72",
    "Checked on",
  ])
    await expect(notes).toContainText(text);
  await page.screenshot({
    path: `test-results/notes-${page.viewportSize()!.width}.png`,
    fullPage: true,
  });
  await sendPapers(page, [await shot(page, "wood"), await shot(page, "cloth")]);

  // Only the date matters here: the father's name has to be proved by no paper.
  await expect(next).toContainText("Date of birth does not match", {
    timeout: 30_000,
  });
  await expect(next.locator(".counts")).toContainText("21/04/1998");
  await expect(next.locator(".rule a")).toHaveAttribute("href", /^https:/);
  await page.screenshot({
    path: `test-results/rule-${page.viewportSize()!.width}.png`,
  });
  await next.getByRole("button", { name: "21/04/1998" }).click();
  await next.getByRole("button", { name: "Fill a form" }).click();
  await expect(next.getByLabel("Aadhaar number")).toBeVisible();
  await page.waitForTimeout(600);
  await page.screenshot({
    path: `test-results/details-${page.viewportSize()!.width}.png`,
  });
  await next.getByRole("button", { name: "Skip for now" }).click();
  await expect(next.locator(".ignored")).toContainText("Selvam Murugan");
  await expect(next.locator(".applicant")).toContainText("21-04-1998");
  await page.screenshot({
    path: `test-results/finish-${page.viewportSize()!.width}.png`,
  });

  await page
    .getByRole("link", { name: /^Open the form/ })
    .first()
    .click();
  await step(page, 2);
  await expect(page.locator(".slot .shared")).toHaveCount(1);
  await expect(page.locator(".slot .result")).toHaveCount(2);
});

const PASSWORD = "practice words 42";
async function signUp(page: Page) {
  await deviceOnly(page);
  await english(page, "/signin");
  await page.getByLabel("Your name").fill("Practice Operator");
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByLabel("Password again").fill(PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(
    page.getByRole("button", { name: /^Lock, Practice/ }),
  ).toBeVisible();
}

test("account keeps cases and the key encrypted, and opens them again", async ({
  page,
}) => {
  // The password is made slow to guess, so this takes long on a busy computer.
  test.setTimeout(90_000);
  const key = "sk_practice_not_real_000";
  const keys: (string | undefined)[] = [];
  await page.route("**/api/key", (r) => {
    keys.push(r.request().headers()["x-sarvam-key"]);
    return r.fulfill({ json: { ok: true } });
  });
  await signUp(page);
  await page.getByRole("link", { name: "Settings" }).click();
  await enableSaving(page);
  await page.getByLabel("Your Sarvam API key").fill(key);
  await page.getByRole("button", { name: "Save key" }).click();
  await expect(page.getByText("The key works.")).toBeVisible();
  expect(keys).toEqual([key]);

  // With AI off, papers are only prepared on this computer.
  await page.getByRole("button", { name: "Remove key" }).click();
  await page.getByRole("link", { name: "Services" }).click();
  await page.getByRole("searchbox").fill("REV-103");
  await page.locator(".service").first().click();
  await toForm(page);
  await uploadCounterPapers(page);
  await expect(page.locator(".pages li")).toHaveCount(5, { timeout: 30_000 });
  await expect(page.getByText("Saved", { exact: true })).toBeVisible({
    timeout: 15_000,
  });

  const stored = () =>
    page.evaluate(async () => {
      const db = await new Promise<IDBDatabase>((done) => {
        const o = indexedDB.open("sevaidesk");
        o.onsuccess = () => done(o.result);
      });
      const all = await new Promise<Uint8Array[]>((done) => {
        const q = db.transaction("sealed").objectStore("sealed").getAll();
        q.onsuccess = () => done(q.result as Uint8Array[]);
      });
      db.close();
      const text = all.map((b) => new TextDecoder("latin1").decode(b)).join("");
      return text + JSON.stringify(localStorage);
    });
  // "Saved" can still be about the save before the last one.
  await expect
    .poll(async () => (await stored()).length, { timeout: 15_000 })
    .toBeGreaterThan(50_000);
  const raw = await stored();
  expect(raw).not.toMatch(/sk_practice|Meena|sample-|%PDF|practice words/);

  await page.getByRole("button", { name: /^Lock, Practice/ }).click();
  await expect(page.locator(".steps")).toHaveCount(0);
  await page.reload();
  await inEnglish(page);
  await page.getByLabel("Password", { exact: true }).fill("wrong password");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("not right");
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.getByRole("link", { name: "Customers", exact: true }).click();
  await page.getByRole("button", { name: "Continue" }).click();
  await toForm(page);
  await step(page, 2);
  await expect(page.locator(".pages li")).toHaveCount(5);
  await expect(page.locator(".slot .result").first()).toBeVisible({
    timeout: 30_000,
  });

  await page.getByRole("link", { name: "Settings" }).click();
  await page.getByRole("button", { name: "Delete this account" }).click();
  await page.getByRole("button", { name: /Yes, delete account/ }).click();
  await expect
    .poll(() =>
      page.evaluate(async () => [
        localStorage.length,
        (await indexedDB.databases()).length,
      ]),
    )
    .toEqual([0, 0]);
});

test("a rejected key is not kept", async ({ page }) => {
  await page.route("**/api/key", (r) =>
    r.fulfill({ status: 502, json: { detail: { code: "provider_key" } } }),
  );
  await english(page, "/settings");
  await page.getByLabel("Your Sarvam API key").fill("sk_practice_not_real_111");
  await page.getByRole("button", { name: "Save key" }).click();
  await expect(page.getByRole("alert")).toContainText("did not accept");
  await expect(page.getByRole("button", { name: "Remove key" })).toHaveCount(0);
});

test("the thinking shows steps, models and cost, and its record has no customer details", async ({
  page,
}) => {
  await aiOn(page);
  await silent(page);
  await page.route("**/api/agent", (r) =>
    r.fulfill(
      stream(
        "Two papers are missing:\n- **Address** proof\n- Photo",
        [],
        [
          {
            type: "tool",
            id: 2,
            tool: "search_rules",
            status: "done",
            about: "which papers",
          },
          { type: "tool", id: 1, tool: "check_readiness", status: "running" },
          {
            type: "tool",
            id: 1,
            tool: "check_readiness",
            status: "done",
            ms: 3,
          },
        ],
      ),
    ),
  );
  await english(page);
  await page.locator(".composer textarea").fill("What is missing for Meena?");
  await page.locator(".composer textarea").press("Enter");
  // The reply is a sentence and a list, not raw marks.
  await expect(page.locator(".words li")).toHaveText([
    "Address proof",
    "Photo",
  ]);
  await expect(page.locator(".words strong")).toHaveText("Address ");
  await page.getByRole("button", { name: /^Thought for/ }).click();
  const run = page.locator(".run");
  await expect(run).toContainText("Checked what is ready");
  await expect(run).toContainText("Searched the official rules: which papers");
  await expect(run.locator(".models")).toContainText("sarvam-105b");
  await expect(run.locator(".models")).toContainText("₹0.02");
  await page.screenshot({ path: "test-results/thinking.png" });
  const record = (await saved(page, "Save this record")).toString();
  expect(record).toContain("check_readiness");
  expect(record).not.toContain("Meena");
});

test("papers dropped into the document list are read too @phone", async ({
  page,
}) => {
  await aiOn(page);
  await silent(page);
  await page.route("**/api/look*", (r) => r.fulfill({ json: eye("wood") }));
  await page.route(/api\/extract/, (r) => r.fulfill({ status: 503, json: {} }));
  await open(page, "REV-103");
  await step(page, 2);
  await page.locator(".drop input").setInputFiles(await shot(page, "wood"));
  // The second reader failed, so the first reading stands.
  await expect(
    slot(page, "Latest salary certificate").locator(".result"),
  ).toBeVisible({ timeout: 30_000 });
});

test("explanations open from the (i) button and close with Escape @phone", async ({
  page,
}) => {
  await english(page, "/settings");
  const text = page.getByText("The agent stops at this estimate.");
  await expect(text).toBeHidden();
  await page
    .locator(".field", { hasText: "Limit for each application" })
    .getByRole("button", { name: "More information" })
    .click();
  await expect(text).toBeVisible();
  const box = (await text.boundingBox())!;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(page.viewportSize()!.width);
  await page.keyboard.press("Escape");
  await expect(text).toBeHidden();
});

test("a language chosen before sign-in has finished is kept", async ({
  page,
  context,
}) => {
  await context.route("**/api/auth/session", async (r) => {
    await new Promise((done) => setTimeout(done, 1500));
    return r.fallback();
  });
  await page.goto("/");
  await inEnglish(page);
  await expect(page.getByRole("link", { name: "Settings" })).toBeVisible();
  await page.waitForTimeout(500);
  const other = await context.newPage();
  await other.goto("/");
  await expect(other.getByRole("link", { name: "Settings" })).toBeVisible();
});

test("nobody gets in without an account @phone", async ({ page, context }) => {
  await context.unroute("**/api/auth/**");
  const state = await online(context, false);
  for (const path of ["/", "/services", "/prepare", "/tools", "/settings"]) {
    await page.goto(path);
    await expect(page.locator(".landing-nav")).toBeVisible();
    await expect(page.locator(".composer")).toHaveCount(0);
  }
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth - innerWidth,
    ),
  ).toBeLessThanOrEqual(0);
  await page.goto("/signin");
  await inEnglish(page);
  await expect(page.getByText(/guest/i)).toHaveCount(0);
  await expect(
    page.getByRole("link", { name: "Continue with Google" }),
  ).toHaveAttribute("href", "/api/auth/google");
  await page.getByLabel("Email").fill("operator@example.com");
  await page.getByLabel("Password").fill("a wrong password");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("not right");
  await page.getByLabel("Password").fill("practice words 42");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.getByRole("link", { name: "Settings", exact: true }).click();
  // The authenticated workspace survives a refresh.
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Settings");
  await page.reload();
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.locator(".signin")).toHaveCount(0);
  await page.getByRole("button", { name: /^(Sign out|வெளியேறு), / }).click();
  await expect(page.locator("input[type=password]")).toBeVisible();
  await expect.poll(() => state.calls).toContain("signout");
  await page.goBack();
  await expect(page.locator(".composer")).toHaveCount(0);
});

test("creating an account asks for a strong password, then for the email", async ({
  page,
  context,
}) => {
  await context.unroute("**/api/auth/**");
  await online(context, false);
  await english(page, "/signin");
  await page.getByRole("button", { name: "Create an account" }).click();
  await page.getByLabel("Your name").fill("Practice Operator");
  await expect(page.getByLabel("Centre name")).toHaveAttribute(
    "placeholder",
    "SevaiDesk Center",
  );
  await page.getByLabel("Your phone number").fill("12345");
  await page.getByLabel("State").selectOption({ label: "Kerala" });
  await page.getByLabel("Email").fill("operator@example.com");
  await page.getByLabel(/^Password/).fill("short");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("alert")).toContainText("10 characters");
  await page.getByLabel(/^Password/).fill("practice words 42");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("alert")).toContainText("ten-digit");
  await page.getByLabel("Your phone number").fill("+91 90000 00009");
  const sent = page.waitForRequest("**/api/auth/signup");
  await page.getByRole("button", { name: "Create account" }).click();
  expect((await sent).postDataJSON()).toMatchObject({
    centre: "",
    phone: "9000000009",
    state: "KL",
  });
  await expect(
    page.getByRole("heading", { name: "Check your email" }),
  ).toBeVisible();
});

test("an old session is renewed quietly, and an ended one closes the app", async ({
  page,
  context,
}) => {
  await context.unroute("**/api/auth/**");
  const state = await online(context);
  await english(page, "/services");
  const refused = (times: number) =>
    page.route(
      "**/api/evaluate",
      (r) =>
        r.fulfill({ status: 401, json: { detail: { code: "signed_out" } } }),
      { times },
    );
  await refused(1);
  await page.getByRole("searchbox").fill("REV-103");
  await page.locator(".service").first().click();
  await expect(page.getByRole("link", { name: "Open the form" })).toBeVisible();
  await expect
    .poll(() => state.calls.filter((c) => c === "session").length)
    .toBeGreaterThan(1);
  expect(state.calls.filter((c) => c === "session").length).toBeGreaterThan(1);
  state.in = false;
  await refused(5);
  await page.locator(".next button").first().click();
  await expect(page.locator("input[type=password]")).toBeVisible();
});

test("cases of an online account open again after signing in", async ({
  page,
}) => {
  await english(page, "/settings");
  await enableSaving(page);
  await page.getByRole("link", { name: "Services" }).click();
  await page.getByRole("searchbox").fill("REV-103");
  await page.locator(".service").first().click();
  await expect(page.getByText("Saved", { exact: true })).toBeVisible({
    timeout: 15_000,
  });
  await page.getByRole("button", { name: /^Sign out, / }).click();
  await page.getByLabel("Email").fill("operator@example.com");
  await page.getByLabel("Password").fill("practice words 42");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.getByRole("link", { name: "Customers", exact: true }).click();
  await expect(page.locator(".client-list li")).toContainText(
    "Income Certificate",
  );
});

test("PAN: the 2023 question is only for a child", async ({ page }) => {
  await english(page, "/services");
  await page.getByRole("searchbox").fill("New PAN");
  await page.locator(".service").first().click();
  const next = page.locator(".next");
  await expect(next).toContainText("already have a PAN");
  await next.getByRole("button", { name: "No", exact: true }).click();
  await expect(next).toContainText("under 18");
  await next.getByRole("button", { name: "No", exact: true }).click();
  await expect(next).toContainText("free e-PAN");
  await next.getByRole("button", { name: "No", exact: true }).click();
  await expect(page.locator(".log")).not.toContainText("2023");
  await toForm(page);
  await expect(page.locator(".questions fieldset")).toHaveCount(3);
  await expect(page.locator(".req.missing")).toHaveCount(5);
  await expect(page.locator(".req.question")).toHaveCount(0);
  const age = page.locator("fieldset").filter({ hasText: "under 18" });
  await age.getByRole("radio", { name: "Yes", exact: true }).check();
  await expect(page.locator(".questions fieldset")).toHaveCount(3);
  await expect(page.locator(".questions")).toContainText(
    "Was the child born on or after 1 October 2023?",
  );
  await page
    .locator("fieldset")
    .filter({ hasText: "October 2023" })
    .getByRole("radio", { name: "Yes", exact: true })
    .check();
  await expect(page.locator(".req.missing")).toHaveCount(5);
  await expect(page.locator(".reqs").first()).toContainText("Child's Aadhaar");
  // Back to an adult: the child's answer no longer counts.
  await age.getByRole("radio", { name: "No", exact: true }).check();
  await expect(page.locator(".reqs").first()).toContainText(
    "Proof of identity",
  );
});

test("an answer about the rules shows its official source", async ({
  page,
}) => {
  await aiOn(page);
  await silent(page);
  const url = "https://tinpan.proteantech.in/services/pan/x.html";
  const reply = stream("Aadhaar is not accepted as birth proof.");
  reply.body = reply.body.replace(
    '"log":[]',
    `"log":[],"sources":[{"title":"Protean","url":"${url}","checked":"2026-12-27"}]`,
  );
  await page.route("**/api/agent", (r) => r.fulfill(reply));
  await english(page);
  await page.locator(".composer textarea").fill("Is Aadhaar enough for PAN?");
  await page.locator(".composer textarea").press("Enter");
  await expect(page.locator(".sources a")).toHaveAttribute("href", url);
});

test("customers are added, found, taken away as a sheet and deleted @phone", async ({
  page,
}) => {
  await english(page, "/settings");
  await enableSaving(page);
  await page.getByRole("link", { name: "Customers" }).click();
  await page.getByRole("button", { name: "Add customer" }).click();
  await page.getByLabel("Name", { exact: true }).fill("Meena Ravi");
  await page.getByLabel("Mobile number").fill("9000000001");
  await page.getByText("Address and more").click();
  await page.getByLabel("Aadhaar number").fill("0000 1111 2222");
  await page.getByLabel("Name of another detail").fill("Shop ID");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await page.getByLabel("Shop ID", { exact: true }).fill("S-9");
  await page.getByRole("button", { name: "Save customer" }).click();
  const rows = page.locator(".client-list li");
  await expect(rows).toHaveCount(1);

  // The number is hidden until asked for.
  await rows.locator(".case-open").click();
  await expect(page.getByRole("dialog")).not.toContainText("0000 1111");
  await expect(page.getByText("•••• 2222")).toBeVisible();
  await page.getByRole("button", { name: "Cancel" }).click();

  // The same person a second time is pointed out.
  await page.getByRole("button", { name: "Add customer" }).click();
  await page.getByLabel("Name", { exact: true }).fill("Meena Ravi");
  await page.getByLabel("Mobile number").fill("9000000001");
  await expect(page.getByText("already in your list")).toBeVisible();
  await page.getByRole("button", { name: "Cancel" }).click();
  await addCustomers(page, [
    { Name: "Kavin Raja", "Mobile number": "9000000002", District: "Erode" },
  ]);
  await expect(rows).toHaveCount(2);
  await page.getByRole("searchbox").fill("0002");
  await expect(rows).toHaveCount(1);
  await page.getByRole("searchbox").fill("");
  await rows.filter({ hasText: "Kavin" }).locator(".case-open").click();
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await page.getByRole("button", { name: "Delete for good" }).click();
  await expect(rows).toHaveCount(1);
  // The list can be taken away as a sheet.
  await page.getByRole("link", { name: "Settings" }).click();
  const csv = String(await saved(page, "Download"));
  expect(csv).toContain('"S-9"');
  await page.goto("/customers");
  // They stay after a reload, sealed.
  await page.reload();
  await expect(rows).toHaveCount(1);
});

test("checked papers become a customer for the portal", async ({ page }) => {
  await open(page, "REV-103");
  await uploadCounterPapers(page);
  await expect(page.locator(".pages li")).toHaveCount(5, { timeout: 30_000 });
  await step(page, 4);
  const fill = page.getByRole("button", { name: "Fill on the portal" });
  // Not while two papers still disagree.
  await expect(fill).toBeDisabled();
  await step(page, 3);
  await page.locator('input[value="21/04/1998"]').fill("12/04/1998");
  await step(page, 4);
  await fill.click();
  await expect(page).toHaveURL(/\/fill$/);
  const zip = await page.request.get("/sevaidesk-extension.zip");
  expect(Object.keys(unzipSync(new Uint8Array(await zip.body())))).toContain(
    "manifest.json",
  );
  await page.getByRole("link", { name: "Customers", exact: true }).click();
  await page.locator(".client-list .case-open").first().click();
  await expect(page.getByLabel("Date of birth")).toHaveValue("1998-04-12");
  await expect(page.locator(".file-chips li")).not.toHaveCount(0);
});

test("QR code, age and common photo sizes @phone", async ({ page }) => {
  await english(page, "/tools/qr");
  await page.getByRole("combobox", { name: /^For/ }).selectOption("upi");
  await page.getByLabel("UPI ID").fill("practice@bank");
  await page.getByLabel("Amount (₹), if fixed").fill("60");
  await page.getByRole("button", { name: "Make the QR code" }).click();
  const png = await saved(page, "Download");
  expect(png.subarray(1, 4).toString()).toBe("PNG");
  await page.goto("/tools/age");
  await page.getByLabel("Date of birth").fill("1998-04-12");
  await page.getByLabel("Age on", { exact: true }).fill("2026-12-27");
  await expect(page.getByText("28 years, 8 months, 15 days")).toBeVisible();
  await page.goto("/tools/photo");
  await page.getByRole("button", { name: "Signature", exact: true }).click();
  await expect(page.getByLabel("At most")).toHaveValue("20");
});

test("a chat message goes to AI and nothing is put in the operator's mouth", async ({
  page,
}) => {
  await aiOn(page);
  await silent(page);
  const sent: { text: string; history: { who: string; text: string }[] }[] = [];
  await page.route("**/api/agent", (r) => {
    sent.push(r.request().postDataJSON());
    const first = sent.length === 1;
    return r.fulfill(
      first
        ? stream("Sure, a new PAN. It needs three proofs.", [
            { type: "open_service", service_id: "pan-new" },
          ])
        : stream("Because a child needs a parent's papers too."),
    );
  });
  await english(page);
  const box = page.locator(".composer textarea");
  await box.fill("i need to apply new pan");
  await box.press("Enter");
  await expect(page.getByText("Sure, a new PAN.")).toBeVisible();
  // One message by the operator, one reply, and the question once.
  await expect(page.locator(".say.you")).toHaveText([
    "i need to apply new pan",
  ]);
  await expect(page.locator(".next")).toContainText("already have a PAN?");
  await box.fill("why do you ask that?");
  await box.press("Enter");
  await expect(page.getByText(/Because a child/)).toBeVisible();
  expect(sent[1].history).toEqual([
    { who: "you", text: "i need to apply new pan" },
    { who: "ai", text: "Sure, a new PAN. It needs three proofs." },
  ]);
  await page.screenshot({ path: "test-results/chat-pan.png" });
});

test("papers wait for a message, answer the questions, and the rest is typed @phone", async ({
  page,
}) => {
  await aiOn(page);
  await silent(page);
  const wide = page.viewportSize()!.width;
  const sent: Record<string, unknown>[] = [];
  let looks = 0;
  await page.route("**/api/look*", (r) =>
    r.fulfill({
      json:
        looks++ === 0
          ? eye("wood", {
              kind: "aadhaar",
              fields: {
                name: "Meena Ravi",
                date_of_birth: "12/04/1998",
                gender: "Female",
                address:
                  "C/O: Ravi Kumar, 12, Gandhi Street, VTC: Omalur, District: Salem, State: Tamil Nadu, 636455",
                aadhaar: "234123412346",
              },
            })
          : eye("cloth", {
              kind: "birth_certificate",
              fields: {
                name: "Meena Ravi",
                father_name: "Ravi Kumar",
                mother_name: "Selvi",
                date_of_birth: "12/04/1998",
              },
            }),
    }),
  );
  await page.route("**/api/judge", (r) => r.fulfill({ json: { same: {} } }));
  await page.route("**/api/agent", (r) => {
    sent.push(r.request().postDataJSON());
    return r.fulfill(
      sent.length === 1
        ? stream(
            "This is a new PAN. The Aadhaar proves identity and address, and the birth certificate proves the date of birth. A photo and a signature are still needed.",
            [{ type: "open_service", service_id: "pan-new" }],
          )
        : stream("The e-PAN costs less than the card."),
    );
  });
  await english(page, "/settings");
  await page.getByRole("link", { name: "Agent" }).click();

  // Nothing leaves before the operator sends it, and there is time to type.
  await page
    .locator(".composer input[type=file]")
    .setInputFiles([await shot(page, "wood"), await shot(page, "cloth")]);
  await expect(page.locator(".attached .file")).toHaveCount(2);
  await page.waitForTimeout(500);
  expect(looks).toBe(0);
  const box = page.locator(".composer textarea");
  await expect(box).toBeFocused();
  await page.screenshot({ path: `test-results/chat-attach-${wide}.png` });
  await box.fill("new pan for her");
  await box.press("Enter");

  const next = page.locator(".next");
  await expect(next).toContainText("already have a PAN", { timeout: 30_000 });
  await next.getByRole("button", { name: "No", exact: true }).click();
  await expect(next).toContainText("free e-PAN", { timeout: 30_000 });
  await next.getByRole("button", { name: "No", exact: true }).click();
  await expect(next).toContainText("Mobile number", { timeout: 30_000 });
  await expect(page.locator(".say.you")).toHaveText([
    "new pan for her",
    "No",
    "No",
  ]);
  // The age, Aadhaar number and village came from the papers, so nobody asks.
  await expect(page.locator(".brief .fact").first()).toContainText("Age 28");
  await expect(next.locator(".wanted li")).not.toContainText([
    "Aadhaar number",
  ]);
  await expect(next.locator(".wanted")).not.toContainText("Village");
  await expect(next).toContainText("Also attach: Photo, Signature");
  await expect(page.locator(".brief")).toContainText("50 KB");
  await page.screenshot({ path: `test-results/chat-asks-${wide}.png` });
  await page.locator(".log").evaluate((e) => (e.scrollTop = 0));
  await page.screenshot({ path: `test-results/chat-brief-${wide}.png` });

  // Details can be typed. They stay on the computer.
  const before = sent.length;
  await box.fill("mobile 90000 00001, email meena@example.com, taluk Omalur");
  await box.press("Enter");
  await expect(
    page.getByText("Saved: Mobile number, Email, Taluk."),
  ).toBeVisible();
  expect(sent.length).toBe(before);
  await expect(next.locator(".applicant")).toContainText("9000000001");
  await expect(next.locator(".applicant")).toContainText("•••• 2346");

  // A question in between still goes to AI, without the number.
  await box.fill("what does it cost?");
  await box.press("Enter");
  await expect(page.getByText("The e-PAN costs less")).toBeVisible();
  expect(JSON.stringify(sent)).not.toMatch(
    /9000000001|90000 00001|meena@|234123412346|Meena|1998/,
  );
  // An OTP goes nowhere.
  await box.fill("the otp is 445566");
  await box.press("Enter");
  await expect(page.locator(".problem")).toContainText("only on the portal");
  await expect(page.locator(".log")).not.toContainText("445566");
  await page.screenshot({ path: `test-results/chat-end-${wide}.png` });
  if (wide < 500) await page.goto("about:blank");
  else {
    await page
      .getByLabel("Language", { exact: true })
      .selectOption({ label: "தமிழ்" });
    await page.waitForTimeout(300);
    await page.locator(".log").evaluate((e) => (e.scrollTop = 0));
    await page.screenshot({ path: "test-results/chat-tamil.png" });
  }
});

test("the state decides the services and the official portal", async ({
  page,
}) => {
  await english(page, "/services");
  const names = page.locator(".service strong");
  await expect(names.filter({ hasText: /^Income Certificate/ })).toHaveCount(1);
  await page.getByRole("link", { name: "Settings" }).click();
  await page.getByLabel("Centre name").fill("Practice Centre");
  await page.getByLabel("Your phone number").fill("90000 00009");
  await page.getByLabel("State").selectOption({ label: "Kerala" });
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText("Saved.", { exact: true })).toBeVisible();
  await page.getByRole("link", { name: "Services" }).click();
  await expect(names.filter({ hasText: "New PAN" })).toHaveCount(1);
  // A list of another state is never shown as if it were Kerala's.
  await expect(names.filter({ hasText: "Income Certificate" })).toHaveCount(0);
  await expect(
    page.getByRole("link", { name: "Portal of Kerala" }),
  ).toHaveAttribute("href", /^https:/);
  await expect(
    page.getByRole("link", { name: "Official e-Sevai list" }),
  ).toHaveCount(0);
});

test("the screen speaks ten languages and remembers the choice @phone", async ({
  page,
}) => {
  await page.goto("/");
  const menu = page.locator(".language select");
  await expect(menu.locator("option")).toHaveCount(10);
  const letters: Record<string, RegExp> = {
    hi: /[\u0900-\u097f]/,
    te: /[\u0c00-\u0c7f]/,
    kn: /[\u0c80-\u0cff]/,
    ml: /[\u0d00-\u0d7f]/,
    mr: /[\u0900-\u097f]/,
    bn: /[\u0980-\u09ff]/,
    gu: /[\u0a80-\u0aff]/,
    pa: /[\u0a00-\u0a7f]/,
  };
  const title = page.getByRole("heading", { level: 1 });
  for (const [id, own] of Object.entries(letters)) {
    await menu.selectOption(id);
    await expect(title).toHaveText(own);
    await expect(page.locator("html")).toHaveAttribute("lang", id);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth - innerWidth,
      ),
    ).toBeLessThanOrEqual(0);
  }
  await page.waitForTimeout(500);
  await page.reload();
  await expect(title).toHaveText(letters.pa);
});

test("what customers paid becomes the earnings of the day and the month @phone", async ({
  page,
}) => {
  await english(page, "/settings");
  await enableSaving(page);
  await askFor(page, "income certificate");
  await page
    .getByRole("button", { name: "Income Certificate", exact: true })
    .or(page.locator(".top h1", { hasText: "Income Certificate" }))
    .first()
    .click();
  await expect(page.getByText("Saved", { exact: true })).toBeAttached({
    timeout: 15_000,
  });
  await page.goto("/customers");
  await page.locator(".client-list .app").click();
  const sheet = page.getByRole("dialog");
  await sheet.getByText("Submitted", { exact: true }).click();
  await sheet.getByLabel("Customer pays (₹)").fill("150");
  await sheet.getByLabel("Official fee (₹)").fill("60");
  await sheet.getByLabel("Paid", { exact: true }).check();
  await sheet.getByRole("button", { name: "Save", exact: true }).click();
  await page.goto("/earnings");
  const figures = page.locator(".figures > div");
  await expect(figures.first()).toContainText("₹90");
  await expect(figures.first()).toContainText("1 application");
  await expect(page.locator(".sums tbody tr")).toContainText([
    /Income Certificate.*1.*₹150.*₹60.*₹90/,
  ]);
  await page
    .getByRole("group", { name: "Show" })
    .getByRole("button", { name: "Applications" })
    .click();
  await expect(page.locator(".day-bars figcaption")).toContainText("1");
  // The month before was empty, and there is no month after this one.
  await expect(
    page.getByRole("button", { name: "Month after" }),
  ).toBeDisabled();
  await page.getByRole("button", { name: "Month before" }).click();
  await expect(page.getByText("Nothing yet this month.")).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth - innerWidth,
    ),
  ).toBeLessThanOrEqual(0);
});
