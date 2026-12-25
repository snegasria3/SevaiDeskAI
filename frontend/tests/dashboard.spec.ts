import { expect, test } from "@playwright/test";
for (const width of [1366, 360]) {
  test(
    "synthetic intake and isolation " + width,
    async ({ page, browser, baseURL }) => {
      await page.setViewportSize({ width, height: 768 });
      await page.goto("/");
      await expect(page.getByText("வருமானச் சான்றிதழ்")).toBeVisible();
      await expect(page.locator("html")).toHaveAttribute("lang", "ta");
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBeLessThanOrEqual(width);
      await page.screenshot({
        path: "test-results/dashboard-" + width + ".png",
        fullPage: true,
      });
      await page.keyboard.press("Tab");
      await page.keyboard.press("Enter");
      await page.getByRole("button", { name: "New customer" }).click();
      const dialog = page.getByRole("dialog");
      await dialog.getByText("Income certificate").click();
      await expect(dialog.getByRole("link")).toHaveCount(3);
      const start = dialog.getByRole("button", { name: "Start demo job" });
      await expect(start).toBeDisabled();
      await dialog.getByRole("checkbox").check();
      await start.click();
      await expect(dialog.getByText(/Demo intake/)).toBeVisible();
      await page.keyboard.press("Escape");
      await page.getByRole("button", { name: /TNPSC/ }).click();
      await dialog.getByRole("checkbox").check();
      await start.click();
      await expect(dialog.getByText(/Demo intake/)).toBeVisible();
      await page.reload();
      await expect(page.locator(".recent button")).toHaveCount(2);
      const other = await browser.newPage({ baseURL });
      await other.goto("/");
      await expect(other.getByText("இதுவரை பணிகள் இல்லை")).toBeVisible();
      await other.close();
      await page.locator(".recent button").last().click();
      await dialog.getByRole("button", { name: "பணியை நீக்கு" }).click();
      await expect(page.locator(".recent button")).toHaveCount(1);
      await expect(page.locator(".recent")).toContainText("தேர்வு ஆவணங்கள்");
    },
  );
}
