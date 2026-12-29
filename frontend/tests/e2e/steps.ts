import type { Page } from "@playwright/test";

/** The app starts in Tamil. */
export const english = (page: Page) =>
  page.getByLabel("மொழி", { exact: true }).selectOption("en");

export const enableSaving = (page: Page) =>
  page.getByRole("switch", { name: "Save customers and applications" }).check();

/** Adds invented customers by hand, on the Customers page. The first field is the name. */
export async function addCustomers(
  page: Page,
  people: Record<string, string>[],
) {
  for (const person of people) {
    await page.getByRole("button", { name: "Add customer" }).click();
    const form = page.getByRole("dialog");
    await form.getByText("Address and more").click();
    for (const [label, value] of Object.entries(person)) {
      const box = form.getByLabel(label, { exact: true });
      if (!(await box.count())) {
        await form.getByLabel("Name of another detail").fill(label);
        await form.getByRole("button", { name: "Add", exact: true }).click();
      }
      await box.fill(value);
    }
    await form.getByRole("button", { name: "Save customer" }).click();
    await form.waitFor({ state: "hidden" });
  }
}
