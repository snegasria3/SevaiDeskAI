import { expect } from "@playwright/test";
import { TRIALS } from "../../src/lib/trials";
import { APP, beside, captcha, test } from "./edge";

/**
 * The ten practice applications, each from the first press to the number in the register. AI is
 * off, the portal is invented, and the test plays the operator: OTP, CAPTCHA and the declaration.
 */
const NAMES: Record<string, string> = {
  income: "Income Certificate",
  community: "Community Certificate",
  nativity: "Nativity Certificate",
  "first-graduate": "First Graduate Certificate",
  "old-age": "Old Age Pension (IGNOPS)",
  "pan-new": "New PAN",
  "pan-correction": "PAN correction",
  "voter-registration": "Voter registration",
  pmkisan: "PM-KISAN",
  udyam: "Udyam registration",
};

for (const [id, service] of Object.entries(NAMES))
  test(`${service}: from the papers to the application number`, async ({
    edge,
  }) => {
    test.setTimeout(100_000);
    const { details } = TRIALS[id];
    const app = await edge.newPage();
    await app.goto(APP + "/fill");
    await app.getByRole("button", { name: "English" }).click();
    await app
      .getByRole("button", { name: new RegExp("^" + service.slice(0, 9)) })
      .filter({ hasText: details.name })
      .click();
    await expect(app.getByText("Everything is ready")).toBeVisible({
      timeout: 40_000,
    });
    await expect(app.locator(".top .progress")).toHaveText(
      /^(\d+) of \1 ready$/,
    );
    // An invented person is never offered to a real portal.
    await expect(
      app.getByRole("button", { name: "Fill on the portal" }),
    ).toHaveCount(0);
    await expect(
      app.getByRole("link", { name: "See the real portal" }),
    ).toHaveAttribute("href", /^https:\/\/(?!.*127)/);

    const opened = edge.waitForEvent("page");
    await app.getByRole("button", { name: "Fill the practice portal" }).click();
    const portal = await opened;
    await expect(portal).toHaveURL(new RegExp("f=" + id));
    const panel = await beside(edge, portal);
    const done = portal.getByText("Application received");
    /** Boxes the extension should have filled but did not, or what the page still waits for. */
    const left = () =>
      portal
        .evaluate(() => {
          if (/done\.html/.test(location.href)) return [];
          const theirs = ["otp", "captcha", "declaration", "spouse"];
          const boxes = [
            ...document.querySelectorAll<HTMLInputElement>(
              "main :is(input, select)",
            ),
          ];
          // A page without an own box of the operator moves on by itself.
          if (!boxes.some((e) => theirs.slice(0, 3).includes(e.name)))
            return ["the next page"];
          return (
            boxes
              .filter((e) =>
                e.type === "radio"
                  ? !document.querySelector(`[name="${e.name}"]:checked`)
                  : e.type === "checkbox"
                    ? !e.checked
                    : e.type === "file"
                      ? !e.files?.length ||
                        e.files[0].size > +e.dataset.maxKb! * 1000
                      : !e.value,
              )
              .map((e) => e.name)
              // Nobody here has a middle name.
              .filter((n) => ![...theirs, "middleName"].includes(n))
          );
        })
        // The page moved on while it was being looked at.
        .catch(() => ["a new page"]);
    // The extension fills every page. The operator does only what is theirs.
    for (let page = 0; page < 5; page++) {
      await expect.poll(left, { timeout: 40_000 }).toEqual([]);
      if (await done.isVisible()) break;
      await expect(
        panel.getByRole("heading", { name: "Your turn" }),
      ).toBeVisible({ timeout: 20_000 });
      const url = portal.url();
      const box = (name: string) => portal.locator(`[name=${name}]`);
      if (id === "pan-new" && (await box("captcha").count())) {
        // What the operator says is written, numbers too, without AI.
        const say = panel.getByRole("textbox", {
          name: "Tell the agent what to do",
        });
        await say.fill("mobile is 90000 00009");
        await say.press("Enter");
        await expect(box("mobile")).toHaveValue("9000000009");
        await expect(
          panel.getByText(/Mobile number: 9000000009, filled/),
        ).toBeVisible();
        await say.fill("captcha is 12345");
        await say.press("Enter");
        await expect(panel.getByText(/on the portal yourself/)).toBeVisible();
        await expect(box("captcha")).toHaveValue("");
      }
      if (await box("otp").count())
        await box("otp").fill(
          (await portal.locator(".otp").getAttribute("data-code"))!,
        );
      if (await box("declaration").count()) await box("declaration").check();
      if (await box("captcha").count()) await captcha(portal);
      // Two pages can follow each other at once, so only the address counts.
      await expect.poll(() => portal.url(), { timeout: 30_000 }).not.toBe(url);
    }
    await expect(done).toBeVisible();
    const number = await portal.locator("#number").innerText();
    expect(number).toMatch(/^MAATHIRI-/);
    await portal.screenshot({ path: `test-results/practice-${id}.png` });

    // The number the portal gave is in the register, with nothing typed.
    await app.bringToFront();
    const news = app.locator(".news").last();
    await expect(news).toContainText(number);
    await expect(news).toContainText("Submitted");
    await app.getByRole("link", { name: "Customers", exact: true }).click();
    await app.getByRole("button", { name: /^Submitted/ }).click();
    const row = app.locator(".client-list li");
    await expect(row).toContainText(details.name);
    await expect(row).toContainText(number);
    await expect(app.locator(".figures")).toContainText("and 1 for practice");
    if (id !== "income") return;

    // Later the office decides. The extension sees it on the portal's status page.
    await portal.bringToFront();
    await portal.getByRole("link", { name: /status of this/ }).click();
    await portal.getByRole("button", { name: "Show the status" }).click();
    await expect(portal.locator("#status-row")).toContainText("Under process");
    await portal.waitForTimeout(3_500);
    await expect(row).toContainText("Submitted");
    await portal.getByLabel("The office says").selectOption("Approved");
    await portal.getByRole("button", { name: "Show the status" }).click();
    await expect(app.locator(".client-list li")).toHaveCount(0, {
      timeout: 15_000,
    });
    await app.bringToFront();
    await app.getByRole("link", { name: "Agent" }).click();
    await expect(news).toContainText("Approved");
    await app.screenshot({ path: "test-results/practice-approved.png" });
  });
