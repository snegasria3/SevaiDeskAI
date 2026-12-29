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
  await expect(page.getByText(/Send the photo, the name/)).toBeVisible();
  const card = page.locator(".job");
  await tell(page, "Meena Ravi, teacher, Example School", [await face(page)]);
  // Everything it asked for is here, so it makes the card without another press.
  await expect(card.locator(".result")).toBeVisible({ timeout: 20_000 });
  await expect(card.getByLabel("Name", { exact: true })).toHaveValue(
    "Meena Ravi",
  );
  await expect(card.getByLabel("Role or class")).toHaveValue("teacher");
  await expect(card.getByLabel(/Shop, school/)).toHaveValue("Example School");
  await page.screenshot({ path: "test-results/job-idcard.png" });
  const download = page.waitForEvent("download");
  await card.getByRole("button", { name: "Download" }).click();
  const file = await readFile(await (await download).path());
  expect((await PDFDocument.load(file)).getPageCount()).toBe(1);

  // A card that looks like one of the state is refused.
  await card.getByLabel(/Shop, school/).fill("Tamil Nadu Government");
  await expect(card.getByRole("alert")).toContainText("government card");
  await expect(
    card.getByRole("button", { name: "Make the card" }),
  ).toBeDisabled();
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
  await page.getByRole("button", { name: "Done" }).click();
  await expect(page.locator(".job .result:visible")).toHaveCount(0);
});

test("a number is covered for good and files get readable names", async ({
  page,
}) => {
  await tell(page, "hide the aadhaar number", [await face(page)]);
  const job = page.locator(".job").last();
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
  await page
    .locator(".next")
    .getByRole("button", { name: "Fill a form" })
    .click();
  const form = page.locator(".details-form");
  await form.getByLabel("Name", { exact: true }).fill("Sathya Narayanan");
  await form.getByLabel("Mobile number").fill("9000000019");
  await form.getByRole("button", { name: "Save details" }).click();
  await expect(page.locator(".who-line")).toContainText("Sathya Narayanan");
  await page.getByRole("link", { name: "Customers", exact: true }).click();
  await expect(page.locator(".client-list li")).toContainText(
    "Sathya Narayanan",
  );
});
