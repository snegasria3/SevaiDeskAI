import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
for (const width of [1366, 360]) {
  test("Application workspace " + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 768 });
    await page.goto("/");
    await page.getByText("English", { exact: true }).click();
    await page.getByRole("button", { name: /REV-103/ }).click();
    const d = page.getByRole("dialog");
    await d.getByRole("checkbox").check();
    await d.getByText("Start demo job").click();
    await d.getByRole("button", { name: "Fill the application" }).click();
    await page.getByLabel("Applicant name (English)").fill("Sample Kavin");
    await page.getByRole("button", { name: "Add entry" }).click();
    await page.getByLabel("Monthly: salary (Rs)").fill("12500");
    await page.screenshot({
      path: "test-results/workspace-" + width + ".png",
      fullPage: true,
    });
    await page.getByRole("button", { name: "Save and continue" }).click();
    await page.getByRole("checkbox").check();
    await page.getByLabel("Latest salary certificate").setInputFiles({
      name: "a.pdf",
      mimeType: "application/pdf",
      buffer: readFileSync("tests/sample.pdf"),
    });
    await expect(page.getByRole("link", { name: "Download" })).toBeVisible();
    await page.getByRole("button", { name: "Continue to review" }).click();
    await expect(page.getByText(/1,50,000/)).toBeVisible();
    await page.getByRole("checkbox").check();
    const download = page.waitForEvent("download");
    await page.getByRole("button", { name: /ZIP/ }).click();
    expect((await download).suggestedFilename()).toBe("tn-rev-103-draft.zip");
    await page.screenshot({
      path: "test-results/review-" + width + ".png",
      fullPage: true,
    });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width);
  });
}
