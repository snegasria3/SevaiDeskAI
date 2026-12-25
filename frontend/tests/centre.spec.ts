import { test, expect } from "@playwright/test";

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
    await page.getByRole("button", { name: "Sign out" }).click();
    await signIn(page);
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
  });
}
