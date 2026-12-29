import { expect, test } from "@playwright/test";
import { online } from "./account";
import { english } from "./steps";

test("a visitor sees what the app is, in any language and look, and signs in @phone", async ({
  page,
  context,
}) => {
  const faults: string[] = [];
  page.on("pageerror", (e) => faults.push(e.message));
  await online(context, false);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  const title = page.getByRole("heading", { level: 1 });
  await expect(title).toHaveText("ஒவ்வொரு CSC மையத்திற்கும் ஒரே பணியிடம்.");
  await page.getByRole("button", { name: "English", exact: true }).click();
  await expect(title).toHaveText("One workspace for every CSC centre.");
  // The example is finished at once when the device asks for less motion.
  const demo = page.locator(".demo");
  await expect(demo).toContainText("Example, invented customer");
  await expect(demo).toContainText("5 of 5 ready");
  // Services come from the catalogue, not from a sentence.
  await expect(page.locator("#services li")).toHaveCount(21);
  await expect(page.getByText("Not a government website.")).toBeVisible();

  const look = page.locator("html");
  await page.getByRole("button", { name: "Use dark colours" }).click();
  await expect(look).toHaveAttribute("data-theme", "dark");
  const wide = () =>
    page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  expect(await wide()).toBeLessThanOrEqual(0);

  await page.getByRole("link", { name: "Sign in" }).first().click();
  await expect(page.getByLabel("Password")).toBeVisible();
  expect(await wide()).toBeLessThanOrEqual(0);
  await page.getByLabel("Email").fill("operator@example.com");
  await page.getByLabel("Password").fill("practice words 42");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  // What was chosen outside goes along, and a refresh does not show the first page again.
  await expect(title).toHaveText("What can I help you do today?");
  await expect(look).toHaveAttribute("data-theme", "dark");
  await page.reload();
  await expect(title).toHaveText("What can I help you do today?");
  await expect(look).toHaveAttribute("data-theme", "dark");
  await page.getByRole("button", { name: "Use light colours" }).click();
  await expect(look).toHaveAttribute("data-theme", "light");
  expect(faults).toEqual([]);
});

test("the example plays once and can be played again", async ({
  page,
  context,
}) => {
  await online(context, false);
  await page.goto("/");
  const demo = page.locator(".demo");
  await expect(demo.locator(".demo-list")).toContainText("5-இல் 0 தயார்");
  await expect(demo.locator(".demo-list")).toContainText("5-இல் 5 தயார்", {
    timeout: 15_000,
  });
  await demo.getByRole("button", { name: "மீண்டும் காட்டு" }).click();
  await expect(demo.locator(".demo-list")).toContainText("5-இல் 0 தயார்");
});

test("the invented document sample stays in practice @phone", async ({
  page,
  context,
}, testInfo) => {
  await online(context);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/fill");
  await english(page);
  const title = page.getByRole("heading", { name: "Fill forms" });
  await expect(title).toBeVisible();
  await expect(
    page.getByText("Try New PAN first.", { exact: false }),
  ).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath("practice-light.png") });
  await page.getByRole("button", { name: "Use dark colours" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(page.viewportSize()!.width);
  await page.screenshot({ path: testInfo.outputPath("practice-dark.png") });
  await page.getByText("More to try").click();
  await page.getByRole("button", { name: /^Sample case/ }).click();
  await expect(page.getByText(/I straightened and sorted/)).toBeVisible({
    timeout: 30_000,
  });
  await page.getByRole("link", { name: /^Open the form/ }).click();
  await page
    .locator(".steps")
    .getByRole("button", { name: /Download/ })
    .click();
  await expect(
    page.getByRole("button", { name: "Fill on the portal" }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("link", { name: "See the real portal" }),
  ).toBeVisible();
});

test("questions come first, then the papers, the cost and the steps @phone", async ({
  page,
  context,
}) => {
  await online(context);
  await page.goto("/");
  await english(page);
  const box = page.locator(".composer textarea");
  await box.fill("new pan");
  await box.press("Enter");
  const next = page.locator(".next");
  await expect(next).toContainText("already have a PAN?");
  await expect(next.locator(".count")).toHaveText("1/2");
  // Nothing is listed or counted before the answers.
  await expect(page.locator(".brief")).toHaveCount(0);
  await expect(page.locator(".top .progress")).toHaveText("Open the form");
  const panel = page.locator(".case-panel");
  const wide = page.viewportSize()!.width > 1180;
  if (wide) await expect(panel).toContainText("after the questions");
  else await expect(panel).toBeHidden();

  // Typed answers count like pressed ones, without AI.
  await box.fill("no");
  await box.press("Enter");
  await expect(next).toContainText("under 18?");
  await box.fill("she is 34");
  await box.press("Enter");
  await expect(next).toContainText("free e-PAN");
  await next.getByRole("button", { name: "No", exact: true }).click();

  const brief = page.locator(".brief");
  await expect(brief).toContainText("Proof of address");
  await expect(brief).toContainText("₹107");
  await expect(brief.locator(".how li")).toHaveCount(3);
  await expect(page.locator(".top .progress")).toHaveText("0 of 5 ready");
  if (wide) {
    await expect(panel).toContainText("Questions, 3 of 3");
    await expect(panel.locator(".next-now")).toContainText("missing papers");
  }
  // An answer can be changed later, and the list follows it.
  await brief.getByText("Your answers").click();
  await brief
    .locator(".said li", { hasText: "under 18" })
    .getByRole("button")
    .click();
  await expect(brief).toContainText("Child's Aadhaar");
});

test("somebody who has a PAN is told why a new one is wrong @phone", async ({
  page,
  context,
}) => {
  await online(context);
  await page.goto("/");
  await english(page);
  const box = page.locator(".composer textarea");
  await box.fill("new pan");
  await box.press("Enter");
  const next = page.locator(".next");
  await next.getByRole("button", { name: "Yes", exact: true }).click();
  await expect(next.locator(".source-line")).toHaveAttribute("href", /protean/);
  await expect(page.locator(".brief")).toHaveCount(0);
  await next.getByRole("button", { name: "Open PAN correction" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "PAN correction",
  );
});
