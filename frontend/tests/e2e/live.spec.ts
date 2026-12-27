import { expect, test } from "@playwright/test";

// Spends about five rupees of Sarvam credit. Runs only when asked:
//   LIVE_SARVAM=1 E2E_URL=http://localhost:8200 npx playwright test live --project desktop
test.skip(!process.env.LIVE_SARVAM, "paid");
test.setTimeout(110_000);

test("the sample case with real AI: read, place, catch the wrong date, speak", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "English" }).click();
  const heard = page.waitForResponse("**/api/say", { timeout: 100_000 });
  await page.getByRole("button", { name: "Try a sample case" }).click();
  await page.getByRole("button", { name: "Customer agrees" }).click();
  await expect(page.locator(".run .paper.read")).toHaveCount(5, {
    timeout: 60_000,
  });
  await expect(page.locator(".say.ai").first()).toBeVisible({
    timeout: 45_000,
  });
  console.log("REPLY ", await page.locator(".say.ai").first().innerText());
  await expect(page.locator(".differ")).toContainText("21/04/1998");
  await expect(page.locator(".progress")).toHaveText("5 of 6 ready");
  const audio = await heard;
  console.log("SPEAK ", audio.status(), (await audio.body()).length, "bytes");
  expect(audio.ok()).toBe(true);
  console.log("RUN   ", await page.locator(".run-head").first().innerText());
});
