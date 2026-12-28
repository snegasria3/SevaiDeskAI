import { expect, test } from "@playwright/test";
import { writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { online } from "./account";

/** One second of quiet, one second of sound and four of quiet, as somebody speaking would be. */
function wav(quietBefore: number, sound: number, quietAfter: number): Buffer {
  const rate = 16_000;
  const count = (quietBefore + sound + quietAfter) * rate;
  const out = Buffer.alloc(44 + count * 2);
  out.write("RIFF", 0);
  out.writeUInt32LE(36 + count * 2, 4);
  out.write("WAVEfmt ", 8);
  out.writeUInt32LE(16, 16);
  out.writeUInt16LE(1, 20);
  out.writeUInt16LE(1, 22);
  out.writeUInt32LE(rate, 24);
  out.writeUInt32LE(rate * 2, 28);
  out.writeUInt16LE(2, 32);
  out.writeUInt16LE(16, 34);
  out.write("data", 36);
  out.writeUInt32LE(count * 2, 40);
  for (let i = quietBefore * rate; i < (quietBefore + sound) * rate; i++) {
    // The loudness goes up and down, as in a voice.
    const swell = 0.5 + 0.5 * Math.sin((i / rate) * 25);
    const tone = Math.sin((i / rate) * 2 * Math.PI * 220);
    out.writeInt16LE(Math.round(tone * swell * 14_000), 44 + i * 2);
  }
  return out;
}

const VOICE = join(tmpdir(), "sevaidesk-test-voice.wav");
writeFileSync(VOICE, wav(1, 1, 4));

test.use({
  permissions: ["microphone"],
  launchOptions: {
    args: [
      "--use-fake-ui-for-media-stream",
      "--use-fake-device-for-media-stream",
      `--use-file-for-fake-audio-capture=${VOICE}`,
      "--autoplay-policy=no-user-gesture-required",
    ],
  },
});

test("Talk listens, answers aloud and listens again until End", async ({
  context,
  page,
}) => {
  await online(context);
  await page.route("**/api/health", (r) =>
    r.fulfill({ json: { ok: true, ai: "live", services: 50 } }),
  );
  const words = ["make an id card", "Meena Ravi, teacher, Example School"];
  let heard = 0;
  let spoken = 0;
  await page.route("**/api/transcribe**", (r) =>
    r.fulfill({ json: { text: words[Math.min(heard++, 1)] } }),
  );
  await page.route("**/api/say", (r) => {
    spoken++;
    return r.fulfill({ contentType: "audio/wav", body: wav(0, 1, 0) });
  });
  await page.route("**/api/agent", () => {
    throw new Error("A card needs no AI");
  });
  await page.goto("/");
  await page.getByRole("button", { name: "English" }).click();
  await page.getByRole("button", { name: "Talk" }).click();
  await expect(page.getByText("Speak now")).toBeVisible();
  // It notices by itself that the speaker has finished.
  await expect.poll(() => heard, { timeout: 15_000 }).toBe(1);
  await expect(page.locator(".job")).toBeVisible();
  await expect.poll(() => spoken).toBeGreaterThan(0);
  // Then it listens again without a press.
  const name = page.locator(".job").getByLabel("Name", { exact: true });
  await expect(name).toHaveValue("Meena Ravi", { timeout: 25_000 });
  await page.getByRole("button", { name: "End", exact: true }).click();
  await expect(page.getByRole("button", { name: "Talk" })).toBeVisible();
  const before = heard;
  await page.waitForTimeout(3000);
  expect(heard).toBe(before);
});
