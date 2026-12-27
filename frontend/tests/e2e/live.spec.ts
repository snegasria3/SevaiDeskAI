import { expect, test } from "@playwright/test";

// Spends about five rupees of Sarvam credit. Runs only when asked:
//   LIVE_SARVAM=1 E2E_URL=http://localhost:8200 npx playwright test live --project desktop
test.skip(!process.env.LIVE_SARVAM, "paid");
test.setTimeout(110_000);

test("the sample case with real AI: read, place, catch the wrong date, speak", async ({
  page,
}) => {
  const shot = (name: string) =>
    page.screenshot({ path: test.info().outputPath(name + ".png") });
  await page.goto("/");
  const secret = page.locator("input[type=password]");
  await page.locator("input[autocomplete=name]").fill("Practice Operator");
  await secret.first().fill("practice words 42");
  await secret.last().fill("practice words 42");
  await page.locator(".signin .btn.main").click();
  await page.waitForTimeout(800);
  await shot("home");
  await page.getByRole("button", { name: "English" }).click();
  const heard = page.waitForResponse("**/api/say", { timeout: 100_000 });
  await page.getByRole("button", { name: "Try a sample case" }).click();
  await page.getByRole("button", { name: "Yes, read them" }).click();
  await expect(page.locator(".paper.read").first()).toBeVisible({
    timeout: 60_000,
  });
  await shot("working");
  const reply = page.locator(".turn .say");
  await expect(reply.first()).toBeVisible({ timeout: 60_000 });
  console.log("REPLY ", await reply.first().innerText());
  const next = page.locator(".next");
  await expect(next).toContainText("21/04/1998");
  await page.waitForTimeout(500);
  await shot("difference");
  const audio = await heard;
  console.log("SPEAK ", audio.status(), (await audio.body()).length, "bytes");
  expect(audio.ok()).toBe(true);
  const run = page.locator(".run-head");
  console.log("RUN   ", await run.innerText());
  await run.click();
  await expect(page.locator(".run .paper.read")).toHaveCount(5);
  await shot("papers");
  await run.click();
  while (!(await page.locator(".handover").count())) {
    await next.getByRole("button").last().click();
    await page.waitForTimeout(300);
  }
  await expect(page.locator(".handover")).toContainText("5 of 6 ready");
  await shot("end");
  await page.getByRole("link", { name: "Open the form", exact: true }).click();
  await expect(page.locator(".conflicts li")).toContainText("21/04/1998");
  await shot("form");
});
