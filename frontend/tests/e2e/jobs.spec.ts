import { expect, test, type Page } from "@playwright/test";
import { PDFDocument } from "pdf-lib";
import { readFile } from "node:fs/promises";
import { online } from "./account";
import { addCustomers, enableSaving, english } from "./steps";

/** Jobs in the talk, saved customers and the register. AI is off, so all of this is free. */
const PEOPLE = [
  {
    Name: "Lakshmi Murugan",
    "Father's name": "Murugan Selvam",
    "Mobile number": "9000000001",
    "Date of birth": "1998-04-12",
    Gender: "Female",
  },
  {
    Name: "Lakshmi Devan",
    "Father's name": "Devan Raj",
    "Mobile number": "9000000002",
    "Date of birth": "2001-11-03",
    Gender: "Female",
  },
  {
    Name: "Kavin Raja",
    "Father's name": "Raja Mani",
    "Mobile number": "9000000003",
    "Date of birth": "1990-06-05",
    Gender: "Male",
  },
];

test.beforeEach(async ({ context, page }) => {
  await online(context);
  // Nothing in this file may be sent to AI.
  await page.route("**/api/agent", () => {
    throw new Error("AI was asked");
  });
  await page.goto("/");
  await english(page);
});

const tell = async (page: Page, text: string, files: object[] = []) => {
  const box = page.locator(".composer textarea");
  if (files.length)
    await page
      .locator(".composer input[type=file]")
      .setInputFiles(files as never);
  await box.fill(text);
  await box.press("Enter");
};
const face = async (page: Page) => ({
  name: "me.jpg",
  mimeType: "image/jpeg",
  buffer: Buffer.from(
    await page.evaluate(() => {
      const c = document.createElement("canvas");
      c.width = 700;
      c.height = 900;
      const g = c.getContext("2d")!;
      g.fillStyle = "#cfd8dc";
      g.fillRect(0, 0, 700, 900);
      g.fillStyle = "#8a5a3c";
      g.beginPath();
      g.ellipse(350, 340, 130, 170, 0, 0, 7);
      g.fill();
      g.fillStyle = "#2d4a6b";
      g.fillRect(130, 560, 440, 340);
      return c.toDataURL("image/jpeg", 0.92).split(",")[1];
    }),
    "base64",
  ),
});
async function threeCustomers(page: Page) {
  await page.getByRole("link", { name: "Customers", exact: true }).click();
  await addCustomers(page, PEOPLE);
  await expect(page.locator(".client-list li")).toHaveCount(3);
  await page.getByRole("link", { name: "Agent", exact: true }).click();
}

test("make an ID card: asks for the photo and name, then makes the page @phone", async ({
  page,
}) => {
  await tell(page, "make an id card");
  await expect(
    page.getByText("Attach the photo in the message box."),
  ).toBeVisible();
  const card = page.locator(".job");
  await tell(page, "Meena Ravi, teacher, Example School", [await face(page)]);
  // Everything it asked for is here, so it makes the card without another press.
  await expect(card.locator(".result")).toBeVisible({ timeout: 20_000 });
  await expect(card.locator("input, select, textarea, form")).toHaveCount(0);
  await expect(card.locator(".made img")).toBeVisible();
  await page.screenshot({ path: "test-results/job-idcard.png" });
  const download = page.waitForEvent("download");
  await card.getByRole("button", { name: "Download" }).click();
  const file = await readFile(await (await download).path());
  expect((await PDFDocument.load(file)).getPageCount()).toBe(1);

  // A card that looks like one of the state is refused.
  await tell(page, "shop: Tamil Nadu Government");
  await expect(card.getByRole("alert")).toContainText("government card");
  await expect(card.getByRole("button", { name: "Download" })).toHaveCount(0);
});

test("a file and one sentence are enough for a photo or PDF job", async ({
  page,
}) => {
  await tell(page, "8 passport size photos", [await face(page)]);
  await expect(page.locator(".job .result")).toBeVisible({ timeout: 20_000 });
  // The next job replaces it, and the first one can be opened again.
  await tell(page, "white background for this photo", [await face(page)]);
  await expect(page.locator(".job")).toHaveCount(2);
  await expect(page.locator(".job .result:visible")).toHaveCount(1, {
    timeout: 20_000,
  });
  await expect(
    page.getByRole("heading", { name: "White background" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Open again" }).click();
  await expect(page.locator(".job .result:visible")).toHaveCount(1);
  await page.getByRole("button", { name: "Close" }).click();
  await expect(page.locator(".job .result:visible")).toHaveCount(0);
});

test("the school letter asks for details and shows the draft before export @phone", async ({
  page,
}, testInfo) => {
  await tell(
    page,
    "I want you to draft a letter to ask for TC certificate in my daughter school",
  );
  const job = page.getByRole("region", { name: "Letter" });
  const draft = job.locator(".letter-draft");
  await expect(draft).toContainText("Request for a transfer certificate");
  await expect(job.getByText("What is the student’s name?")).toBeVisible();
  await expect(job.getByRole("button", { name: "Download" })).toHaveCount(0);
  await tell(page, "Demo Student");
  await expect(job.getByText("What is the school’s name?")).toBeVisible();
  await tell(page, "Sample Learning School");
  await expect(job.getByText("Which class should I mention?")).toBeVisible();
  await tell(page, "8");
  await expect(job.getByText("Who will sign the letter?")).toBeVisible();
  await tell(page, "Demo Guardian");
  await expect(draft).toContainText("Sample Learning School");
  await expect(draft).toContainText("Demo Student, who is in class 8");
  await expect(draft).toContainText("Demo Guardian");
  await expect(job.getByRole("button", { name: "Print" })).toHaveCount(0);
  await page.screenshot({ path: testInfo.outputPath("letter-review.png") });
  await job.getByRole("button", { name: "Prepare letter PDF" }).click();
  await expect(job.getByRole("button", { name: "Print" })).toBeVisible();
  const saved = page.waitForEvent("download");
  await job.getByRole("button", { name: "Download" }).click();
  expect((await saved).suggestedFilename()).toBe("letter.pdf");
});

test("chat asks for PDF pages and makes the file from the reply @phone", async ({
  page,
}) => {
  const source = await PDFDocument.create();
  for (const width of [210, 220, 230]) source.addPage([width, 300]);
  await tell(page, "split this PDF", [
    {
      name: "practice.pdf",
      mimeType: "application/pdf",
      buffer: Buffer.from(await source.save()),
    },
  ]);
  const card = page.locator(".job");
  await expect(
    card.getByText("Which pages should I keep?", { exact: false }),
  ).toBeVisible();
  await expect(card.locator("input, select, textarea, form")).toHaveCount(0);
  await tell(page, "2–3");
  await expect(card.getByText("2 pages", { exact: false })).toBeVisible();
  await card.getByText("Preview first page", { exact: true }).click();
  await expect(card.getByRole("img", { name: "First page" })).toBeVisible();
  const file = page.waitForEvent("download");
  await card.getByRole("button", { name: "Download" }).click();
  const pdf = await PDFDocument.load(await readFile(await (await file).path()));
  expect(pdf.getPages().map((p) => p.getWidth())).toEqual([220, 230]);
});

test("chat makes a portrait to the specified pixels and file size", async ({
  page,
}) => {
  await tell(page, "resize this photo");
  const card = page.locator(".job");
  await expect(
    card.getByText("Attach the photo in the message box."),
  ).toBeVisible();
  await tell(page, "", [await face(page)]);
  await expect(
    card.getByText("What size should it be?", { exact: false }),
  ).toBeVisible();
  await tell(page, "200 x 230 px under 50 KB");
  await expect(card.getByText("200×230 px", { exact: false })).toBeVisible();
  const result = await card
    .locator(".made img")
    .evaluate(async (img: HTMLImageElement) => {
      await img.decode();
      return [img.naturalWidth, img.naturalHeight];
    });
  expect(result).toEqual([200, 230]);
  const download = page.waitForEvent("download");
  await card.getByRole("button", { name: "Download" }).click();
  expect(
    (await readFile(await (await download).path())).length,
  ).toBeLessThanOrEqual(50_000);
});

test("a running chat job follows the interface language in both themes @phone", async ({
  page,
}, testInfo) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await tell(page, "resize this photo");
  const card = page.locator(".job");
  const prompt = card.getByRole("status");
  await expect(prompt).toHaveText("Attach the photo in the message box.");
  await page.screenshot({ path: testInfo.outputPath("agent-light.png") });
  await page.getByRole("button", { name: "Use dark colours" }).click();
  await page.getByRole("combobox", { name: "Language" }).selectOption("hi");
  await expect(page.locator("html")).toHaveAttribute("lang", "hi");
  await expect(prompt).toHaveText(/[\u0900-\u097f]/);
  await expect(card.getByRole("heading")).toHaveText(/[\u0900-\u097f]/);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth - innerWidth,
    ),
  ).toBeLessThanOrEqual(0);
  await page.screenshot({ path: testInfo.outputPath("agent-dark.png") });
});

test("a number is covered for good and files get readable names", async ({
  page,
}) => {
  await tell(page, "hide the aadhaar number", [await face(page)]);
  await page.getByRole("link", { name: "Review redaction" }).click();
  const job = page.locator(".tool");
  await job.getByRole("button", { name: "Add a box" }).click();
  await job.getByRole("button", { name: /^Box 1/ }).press("ArrowDown");
  await job.getByRole("button", { name: "Hide them for good" }).click();
  await expect(job.locator(".result")).toBeVisible();
  const dark = await job.locator(".made img").evaluate(async (img) => {
    const i = img as HTMLImageElement;
    await i.decode();
    const c = document.createElement("canvas");
    c.width = i.naturalWidth;
    c.height = i.naturalHeight;
    const g = c.getContext("2d")!;
    g.drawImage(i, 0, 0);
    return [...g.getImageData(c.width / 2, c.height / 2, 1, 1).data];
  });
  expect(Math.max(...dark.slice(0, 3))).toBeLessThan(40);

  await page.goto("/tools/rename");
  await page.getByLabel("Customer's name").fill("Meena Ravi");
  await page.locator(".drop input").setInputFiles(await face(page));
  await expect(page.getByLabel("New name of me.jpg")).toHaveValue(
    "meena-ravi-1.jpg",
  );
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Name them" }).click();
  await page.getByRole("button", { name: "Download" }).click();
  expect((await download).suggestedFilename()).toBe("meena-ravi.zip");
});

test("a saved customer comes back by name, and an application is remembered", async ({
  page,
}) => {
  await page.getByRole("link", { name: "Settings" }).click();
  await enableSaving(page);
  await threeCustomers(page);
  await tell(page, "income certificate for Kavin Raja");
  await expect(page.locator(".top h1")).toHaveText("Income Certificate");
  await expect(page.locator(".who-line")).toContainText("Kavin Raja");

  // Two people share the first name, so the operator picks one.
  await page.getByRole("button", { name: "New application" }).first().click();
  await tell(page, "PAN for lakshmi");
  await expect(page.getByText("Which customer?")).toBeVisible();
  await page.getByRole("button", { name: /Lakshmi Devan/ }).click();
  await expect(page.locator(".who-line")).toContainText("Lakshmi Devan");

  await page.getByRole("button", { name: "New application" }).first().click();
  await tell(page, "what is pending?");
  const list = page.locator(".register");
  await expect(list).toContainText("Kavin Raja");
  await expect(list).toContainText("Lakshmi Devan");
  await page.screenshot({ path: "test-results/job-pending.png" });
  await list
    .locator("li", { hasText: "Kavin Raja" })
    .getByRole("button", { name: "Continue" })
    .click();
  await expect(page.locator(".top h1")).toHaveText("Income Certificate");

  // The register follows the application until it is handed over.
  await page.getByRole("link", { name: "Customers", exact: true }).click();
  const line = page.locator(".client-list li", { hasText: "Kavin Raja" });
  await expect(line).toBeVisible();
  await page.screenshot({ path: "test-results/customers.png" });
  await line.locator(".app").click();
  const sheet = page.getByRole("dialog");
  await sheet.getByText("Submitted", { exact: true }).click();
  await sheet.getByLabel(/Application number/).fill("TN-TEST-1");
  // The WhatsApp message carries the number, and no call is offered by itself.
  await expect(sheet.locator(".call-words p")).toContainText("TN-TEST-1");
  await expect(sheet.getByRole("button", { name: "Call now" })).toHaveCount(0);
  await page.screenshot({ path: "test-results/record.png" });
  await sheet.getByRole("button", { name: "Save" }).click();
  await page.getByRole("button", { name: /^Submitted/ }).click();
  await expect(page.locator(".client-list li")).toContainText("TN-TEST-1");

  // The news is in the talk too, and what the office decides can be said there.
  await page.getByRole("link", { name: "Agent" }).click();
  const news = page.locator(".news");
  await expect(news).toContainText("TN-TEST-1");
  await tell(page, "Kavin Raja income certificate is approved");
  await expect(news.last()).toContainText("Approved");
  // The older line keeps what was true then.
  await expect(news.first()).toContainText("Submitted");
  await expect(
    news.last().getByRole("link", { name: "Missed call" }),
  ).toHaveAttribute("href", "tel:+919000000003");
  await expect(
    news.last().getByRole("link", { name: "WhatsApp" }),
  ).toHaveAttribute("href", /^https:\/\/wa\.me\/919000000003/);
  await page.screenshot({ path: "test-results/news.png" });
});

test("a customer typed in the talk is saved without asking", async ({
  page,
}) => {
  await page.getByRole("link", { name: "Settings" }).click();
  await enableSaving(page);
  await page.goto("/services");
  await page.getByRole("searchbox").fill("Udyam");
  await page.locator(".service").first().click();
  const next = page.locator(".next");
  await expect(next).toContainText("already have an Udyam number");
  await next.getByRole("button", { name: "No", exact: true }).click();
  await expect(next).toContainText("need GST registration");
  await page
    .locator(".next")
    .getByRole("button", { name: "No", exact: true })
    .click();
  await expect(page.locator(".next .details-form")).toHaveCount(0);
  await tell(page, "name: Sathya Narayanan, mobile: 9000000019");
  await expect(page.locator(".who-line")).toContainText("Sathya Narayanan");
  await page.getByRole("link", { name: "Customers", exact: true }).click();
  await expect(page.locator(".client-list li")).toContainText(
    "Sathya Narayanan",
  );
});
