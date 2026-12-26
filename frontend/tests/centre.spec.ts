import { resolve } from "node:path";
import { chromium, test, expect } from "@playwright/test";

async function signIn(page: import("@playwright/test").Page) {
  await page.goto("/#centre");
  await page.reload();
  await page.getByText("English", { exact: true }).click();
  await page.getByLabel("Username").fill("e2e");
  await page.getByLabel("Password").fill("synthetic-e2e-password");
  await page.getByRole("button", { name: "Sign in" }).click();
}

for (const width of [1366, 360]) {
  test("Customer across two visits " + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 768 });
    const name = "Sample Customer " + width;
    await signIn(page);
    await page.getByRole("button", { name: "Customers", exact: true }).click();
    await page.getByRole("button", { name: "New customer" }).click();
    await page.getByLabel("Name (English)").fill(name);
    await page.getByLabel("Official CAN").fill(String(1234567800000 + width));
    await page.getByLabel("Keeping documents").selectOption("retain");
    await page.getByLabel(/customer agreed/).check();
    await page.getByLabel(/made-up sample/).check();
    await page.getByRole("button", { name: "Save customer" }).click();
    await expect(page.getByRole("heading", { name })).toBeVisible();

    await page.getByRole("button", { name: "Documents", exact: true }).click();
    await page.getByLabel("Document type").selectOption("salary");
    await page.getByLabel("Add files").setInputFiles("tests/sample.pdf");
    await page.getByRole("button", { name: "Mark as checked" }).click();
    await expect(page.getByText("Checked by operator")).toBeVisible();
    await page.getByText("Split or merge PDF pages").click();
    await page.locator("details.panel .fact input").check();
    await page.getByLabel("I checked the order and pages").check();
    const download = page.waitForEvent("download");
    await page.getByRole("button", { name: "Download PDF" }).click();
    expect((await download).suggestedFilename()).toBe("review-pages.pdf");

    await page.getByRole("button", { name: "Overview" }).nth(1).click();
    await page.getByRole("button", { name: "Start", exact: true }).click();
    await page.getByRole("button", { name: "Use saved file" }).click();
    await expect(page.getByText("operator confirmed")).toBeVisible();
    await page.getByRole("button", { name: /Form, documents/ }).click();
    await page
      .getByLabel("Mother's name *", { exact: true })
      .fill("Sample Amma");
    await page.getByRole("button", { name: "Save and continue" }).click();
    await page.screenshot({
      path: "test-results/centre-form-" + width + ".png",
    });

    // Second visit: sign out, sign in again and resume by command.
    await page.getByRole("button", { name: "Settings" }).click();
    await page.getByLabel("Display name").fill("Demo operator " + width);
    await page.getByRole("button", { name: "Save profile" }).click();
    await expect(page.getByText("Profile saved")).toBeVisible();
    await page.getByRole("button", { name: "Sign out" }).click();
    await signIn(page);
    await expect(
      page.getByText(new RegExp("Demo operator " + width)),
    ).toBeVisible();
    await page.getByLabel("Assistant command").fill("find " + name);
    await page.getByRole("button", { name: "Run" }).click();
    await expect(page.getByRole("heading", { name })).toBeVisible();
    await page.getByLabel("Assistant command").fill("continue pannu");
    await page.getByRole("button", { name: "Run" }).click();
    await page.getByRole("button", { name: "Open application" }).click();
    await expect(page.getByText(/field\(s\) still needed/)).toBeVisible();
    // A second box would mean another view's reply was left on screen.
    await expect(page.getByLabel("Assistant command")).toHaveCount(1);
    await page.screenshot({
      path: "test-results/centre-ready-" + width + ".png",
      fullPage: true,
    });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width);
    const customer = page.getByRole("button", { name: new RegExp(name) });
    const reference = (await customer.innerText()).split(" · ")[0]!;
    await customer.click();
    await page.getByLabel("Service", { exact: true }).selectOption("tnpsc");
    await page.getByRole("button", { name: "Start", exact: true }).click();
    await expect(page.getByText(/Date the photo was taken/)).toBeVisible();
    await page.getByLabel("Assistant command").fill("history");
    await page.getByRole("button", { name: "Run" }).click();
    await expect(page.locator(".command li button")).toHaveCount(2);

    await page.getByRole("button", { name: /Form, documents/ }).click();
    await expect(page.getByLabel(/Name to print/)).toHaveValue(name);
    await expect(page.getByLabel(/Mother's name/)).toHaveCount(0);
    await page.getByRole("button", { name: "Use archived example" }).click();
    await expect(page.getByLabel(/Notification number/)).toHaveValue("07/2025");
    await page
      .getByRole("button", { name: "Applications", exact: true })
      .first()
      .click();
    await expect(
      page.locator(".records button").filter({ hasText: reference }),
    ).toHaveCount(2);
  });
}

test("Real MV3 worker receives only the reviewed sample and clears on exit", async ({
  baseURL,
}) => {
  test.setTimeout(90000);
  const path = resolve("../extension");
  const context = await chromium.launchPersistentContext("", {
    channel: "chromium",
    headless: true,
    baseURL,
    args: [
      "--disable-extensions-except=" + path,
      "--load-extension=" + path,
      "--enable-unsafe-extension-debugging",
    ],
  });
  try {
    const worker =
      context.serviceWorkers()[0] ??
      (await context.waitForEvent("serviceworker"));
    const id = new URL(worker.url()).hostname;
    const page = await context.newPage();
    await signIn(page);
    await page.getByRole("button", { name: "Customers", exact: true }).click();
    await page.getByRole("button", { name: "New customer" }).click();
    await page.getByLabel("Name (English)").fill("Sample Kavin");
    await page.getByLabel("Date of birth").fill("2000-01-02");
    await page.getByLabel(/customer agreed/).check();
    await page.getByLabel(/made-up sample/).check();
    await page.getByRole("button", { name: "Save customer" }).click();
    await page.getByRole("button", { name: "Start", exact: true }).click();
    await page.getByLabel(/I reviewed the name/).check();
    await page.getByText("Chrome training transfer").click();
    await page.getByLabel("Extension ID").fill(id);
    await page.getByRole("button", { name: "Pair", exact: true }).click();
    await page.getByRole("button", { name: "Send sample name" }).click();
    await expect(page.getByText("Open training form")).toBeVisible();
    const read = () => worker.evaluate("chrome.storage.session.get('job')");
    expect(await read()).toMatchObject({
      job: { confirmed_fields: { applicant_name: "SAMPLE KAVIN" } },
    });
    const fixture = await context.newPage();
    await fixture.goto("http://127.0.0.1:4174/browser-form.html");
    // Chromium exposes toolbar popups as CDP targets outside Playwright's tab list.
    const session = await context.browser()!.newBrowserCDPSession();
    const targets = async (type: string, url: string) =>
      (
        await session.send("Target.getTargets", { filter: [{ type }] })
      ).targetInfos.find((item) => item.url === url)?.targetId;
    const tab = await targets("tab", fixture.url());
    await session.send("Extensions.triggerAction", { id, targetId: tab! });
    const popup = () =>
      targets("page", "chrome-extension://" + id + "/popup.html");
    await expect.poll(popup).toBeTruthy();
    const { sessionId } = await session.send("Target.attachToTarget", {
      targetId: (await popup())!,
    });
    async function click(selector: string) {
      const script = 'document.querySelector("' + selector + '")';
      await session.send("Target.sendMessageToTarget", {
        sessionId,
        message: JSON.stringify({
          id: 1,
          method: "Runtime.evaluate",
          params: {
            expression:
              "(async()=>{const el=" +
              script +
              ";for(let i=0;i<100&&(el.disabled||!el.offsetWidth);i++)await new Promise(r=>setTimeout(r,30));if(el.offsetWidth)el.click()})()",
          },
        }),
      });
    }
    await click("#scan");
    await click("#approve");
    await click("#apply");
    await expect(fixture.locator("#applicant")).toHaveValue("SAMPLE KAVIN");
    await expect(fixture.locator("#service")).toHaveValue("tn-rev-103");
    await expect(fixture.locator("#when")).toHaveValue("2000-01-02");
    await expect(fixture.locator("#blocked")).toHaveValue("");
    await expect(fixture.locator("#events")).toHaveText("No submission");
    await page.bringToFront();
    await page.getByRole("button", { name: "Sign out" }).click();
    await expect.poll(read).toEqual({});
  } finally {
    await context.close();
  }
});

test("Service catalogue, customer search and bilingual operator tools", async ({
  page,
}) => {
  test.setTimeout(90000);
  await page.goto("/#centre");
  await expect(page.getByRole("heading")).toBeVisible();
  await page.screenshot({ path: "test-results/login.png" });
  await signIn(page);
  await page.getByRole("button", { name: "Services", exact: true }).click();
  await page.getByRole("searchbox", { name: "Search services" }).fill("201");
  await page.locator(".directory summary").click();
  await expect(page.getByText(/CRA criteria/)).toBeVisible();
  await page.getByRole("button", { name: "Choose customer" }).click();
  await page.getByRole("button", { name: "New customer" }).click();
  await page.getByLabel("Name (English)").fill("Sample Operator Trial");
  await page.getByLabel("Official CAN").fill("1234567805555");
  await page.getByLabel(/customer agreed/).check();
  await page.getByLabel(/made-up sample/).check();
  await page.getByRole("button", { name: "Save customer" }).click();
  await expect(page.getByLabel("Service", { exact: true })).toHaveValue(
    "tn-rev-201",
  );
  await page.getByRole("button", { name: "Customers", exact: true }).click();
  await page.getByLabel("Search customers").fill("1234567805555");
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await expect(page.locator("tbody tr")).toHaveCount(1);
  await page.screenshot({ path: "test-results/customers.png" });
  await page.getByRole("button", { name: "Sample Operator Trial" }).click();
  for (const [phrase, code] of [
    ["முதியோர் pension", "REV-201"],
    ["பட்டா மாற்றம்", "REV-501"],
    ["employment registration", "EMP-503"],
  ]) {
    await page.getByLabel("Assistant command").fill(phrase);
    await page.getByRole("button", { name: "Run" }).click();
    await page.getByRole("button", { name: "Yes, do it" }).click();
    await expect(page.getByText(/field.*still needed/)).toBeVisible();
    await page.screenshot({ path: "test-results/" + code + ".png" });
    await page.locator(".who button").click();
  }
  await expect(page.locator(".records button")).toHaveCount(3);
});
