import { test, expect } from "@playwright/test";

test("Tamil request and session-only evidence review", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "புதிய வாடிக்கையாளர்" }).click();
  const panel = page.getByRole("dialog");
  await panel.getByRole("textbox").fill("எனக்கு வருமானச் சான்றிதழ் வேண்டும்");
  await panel.getByRole("textbox").press("Enter");
  await expect(panel.getByText(/சேவையை உறுதிசெய்க/)).toBeVisible();
  await panel.getByText("வருமானச் சான்றிதழ்", { exact: true }).click();
  await panel.getByRole("checkbox").first().check();
  await panel.getByRole("button", { name: "மாதிரிப் பணியைத் தொடங்கு" }).click();
  await panel.locator("summary").filter({ hasText: "ஆவணச் சரிபார்ப்பு" }).click();
  await panel.getByRole("combobox").first().selectOption("available");
  await expect(panel.getByText("1 / 9")).toBeVisible();
  await page.reload();
  await page.locator(".recent button").first().click();
  await panel.locator("summary").filter({ hasText: "ஆவணச் சரிபார்ப்பு" }).click();
  await expect(panel.getByRole("combobox").first()).toHaveValue("available");
});
