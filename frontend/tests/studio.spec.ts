import { test, expect } from "@playwright/test";
for (const width of [1366, 360]) {
  test("Sample evidence through ZIP at " + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 768 });
    await page.goto("/");
    await page.getByText("English", { exact: true }).click();
    await page.getByRole("button", { name: /REV-103/ }).click();
    const d = page.getByRole("dialog");
    await d.getByRole("checkbox").check();
    await d.getByText("Start demo job").click();
    await d.getByText("Document studio", { exact: true }).click();
    await d.getByText("Try blurred sample").click();
    await expect(d.getByText(/Blur detected/)).toBeVisible();
    await d.getByText("Inspect samples").click();
    await expect(d.getByText("Birth dates conflict")).toBeVisible();
    const zip = d.getByRole("button", { name: /Package/ });
    await expect(zip).toBeDisabled();
    await d.getByText("14/06/2000").click();
    await d.getByText("I reviewed these synthetic fields.").click();
    expect(
      await d.evaluate((el) => el.scrollWidth - el.clientWidth),
    ).toBeLessThanOrEqual(1);
    const dl = page.waitForEvent("download");
    await zip.click();
    const result = await dl;
    expect(result.suggestedFilename()).toBe("sample-draft.zip");
    expect(await result.failure()).toBeNull();
    await d.getByText("16/06/2000").click();
    await expect(zip).toBeDisabled();
  });
}
