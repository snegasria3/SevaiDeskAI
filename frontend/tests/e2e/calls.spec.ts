import { expect, test, type Page } from "@playwright/test";
import { online } from "./account";

/** Calls to customers. The call itself is answered by the test, so nobody's phone rings. */
const SHEET = `Name,Mobile,DOB
Kavin Raja,9000000003,05-06-1990`;

const tell = async (page: Page, text: string) => {
  const box = page.locator(".composer textarea");
  await box.fill(text);
  await box.press("Enter");
};

test.beforeEach(async ({ context, page }) => {
  await online(context);
  await page.route("**/api/health", (r) =>
    r.fulfill({ json: { ok: true, ai: "live", services: 50 } }),
  );
  await page.route("**/api/agent", () => {
    throw new Error("AI was asked");
  });
  await page.clock.install({ time: new Date(2026, 11, 29, 11) });
  await page.goto("/customers");
  await page.getByRole("button", { name: "English" }).click();
  await page.getByRole("button", { name: "Import a sheet" }).first().click();
  await page.locator("#sheet-file").setInputFiles({
    name: "customers.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(SHEET),
  });
  await page.getByRole("button", { name: "Add them" }).click();
  await page.getByRole("link", { name: "Agent" }).click();
  await tell(page, "income certificate for Kavin Raja");
  await expect(page.locator(".top h1")).toHaveText("Income Certificate");
  await expect(page.locator(".who-line")).toContainText("Kavin Raja");
  await expect(page.getByText("Saved", { exact: true })).toBeAttached({
    timeout: 15_000,
  });
});

async function setUp(page: Page) {
  await page.getByRole("link", { name: "Settings" }).click();
  await page.getByRole("button", { name: "Set up" }).click();
  const write = (label: string, value: string) =>
    page.getByLabel(label, { exact: true }).fill(value);
  await write("Organisation ID", "org-practice");
  await write("Workspace ID", "ws-practice");
  await write("Agent ID", "agent-practice");
  await write("Agent version", "2");
  await write("Connection ID", "conn-practice");
  await write("Number that calls", "+91 44 0000 0000");
  await write("Calling API key", "practice-calling-key");
  await page.screenshot({ path: "test-results/calls-settings.png" });
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText("Ready", { exact: true })).toBeVisible();
}

test("a customer is called by itself when the office approves", async ({
  page,
}) => {
  await setUp(page);
  const calls: { body: Record<string, unknown>; key: string }[] = [];
  await page.route("**/api/call", (r) => {
    calls.push({
      body: r.request().postDataJSON(),
      key: r.request().headers()["x-calling-key"],
    });
    return r.fulfill({ json: { id: "practice" } });
  });
  await page.getByRole("link", { name: "Agent" }).click();
  await tell(page, "Kavin Raja's income certificate is approved");
  const news = page.locator(".news").last();
  await expect(news).toContainText(/Calling in \d+ s/);
  await page.screenshot({ path: "test-results/call-countdown.png" });
  // The questions of the checklist are over once the office has decided.
  await expect(page.locator(".next")).toHaveCount(0);
  // Stopped once: nothing goes out.
  await news.getByRole("button", { name: "Stop" }).click();
  await page.clock.runFor(15_000);
  expect(calls).toHaveLength(0);

  // The next news starts another one, and this time it is left alone.
  await tell(page, "Kavin Raja's income certificate was rejected");
  await expect(news).toContainText("Sent back");
  // On every other page a bar shows the same call.
  await page.getByRole("link", { name: /^Customers/ }).click();
  const bar = page.locator(".call-bar");
  await expect(bar).toContainText(/Calling Kavin Raja in \d+/);
  await page.screenshot({ path: "test-results/call-bar.png" });
  await page.clock.runFor(11_000);
  await expect(bar).toContainText("phone is ringing");
  expect(calls).toHaveLength(1);
  const { body, key } = calls[0];
  expect(key).toBe("practice-calling-key");
  expect(body).toMatchObject({
    to: "9000000003",
    caller: "+914400000000",
    version: 2,
    lang: "ta",
  });
  // The voice says what it is and names nobody.
  expect(body.words).toContain("AI");
  expect(body.words).toContain("வருமானச் சான்றிதழ்");
  expect(body.words).not.toMatch(/Kavin|Raja|9000/);
  await page.clock.runFor(8_000);
  await expect(bar).toHaveCount(0);
  await page.getByRole("link", { name: "Agent" }).click();
  await expect(news).toContainText("Called on");
});

test("without a calling agent the operator hears the message and calls by phone", async ({
  page,
}) => {
  const said: Record<string, unknown>[] = [];
  await page.route("**/api/say", (r) => {
    said.push(r.request().postDataJSON());
    return r.fulfill({ contentType: "audio/mpeg", body: Buffer.alloc(400) });
  });
  await tell(page, "Kavin Raja's income certificate is approved");
  const news = page.locator(".news").last();
  await expect(news).toContainText("Approved");
  await expect(page.locator(".call-bar")).toHaveCount(0);
  await expect(
    news.getByRole("link", { name: "Call from your phone" }),
  ).toBeVisible();
  await news.getByLabel("Language of the call").selectOption("en");
  await news.getByRole("button", { name: "Listen first" }).click();
  await expect(news.locator("audio")).toBeVisible();
  expect(said[0]).toMatchObject({ lang: "en", feeling: "happy" });
  await expect(news.getByRole("link", { name: "Save" })).toHaveAttribute(
    "download",
    "voice-note.mp3",
  );
  await page.screenshot({ path: "test-results/call-card.png" });
});
