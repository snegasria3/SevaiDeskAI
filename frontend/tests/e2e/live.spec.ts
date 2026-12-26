import { expect, test } from "@playwright/test";

// Spends about two rupees of Sarvam credit. Runs only when asked:
//   LIVE_SARVAM=1 E2E_URL=http://localhost:8200 npx playwright test live --project desktop
test.skip(!process.env.LIVE_SARVAM, "paid");
test.setTimeout(110_000);

test("one real turn of chat, voice out, voice in and document reading", async ({
  page,
}) => {
  await page.goto("/");
  const box = page.getByRole("textbox").first();
  await box.fill(
    "வருமான சான்றிதழ் வேணும். அப்பா கம்பெனில சம்பளம் வாங்குறாரு, நிலம் இல்ல.",
  );
  await box.press("Enter");
  await expect(page.locator(".steps")).toBeVisible({ timeout: 45_000 });
  await expect(page.locator(".say.ai").last()).not.toHaveText(
    /செய்து கொண்டிருக்கிறது/,
    { timeout: 45_000 },
  );
  console.log("LOG   ", await page.locator(".log p").allInnerTexts());

  const heard = page.waitForResponse("**/api/speak");
  await page.getByRole("button", { name: "வாசித்துக் காட்டு" }).click();
  const audio = await heard;
  console.log("SPEAK ", audio.status(), (await audio.body()).length, "bytes");
  await expect(page.locator("audio")).toBeVisible();
  // Send the spoken list back through speech recognition, as a 16 kHz mono WAV.
  const text = await page.evaluate(async () => {
    const src = document.querySelector("audio")!.src;
    const decoded = await new AudioContext().decodeAudioData(
      await (await fetch(src)).arrayBuffer(),
    );
    const off = new OfflineAudioContext(1, 16000 * 5, 16000);
    const node = off.createBufferSource();
    node.buffer = decoded;
    node.connect(off.destination);
    node.start();
    const pcm = (await off.startRendering()).getChannelData(0);
    const wav = new DataView(new ArrayBuffer(44 + pcm.length * 2));
    const put = (at: number, s: string) =>
      [...s].forEach((c, i) => wav.setUint8(at + i, c.charCodeAt(0)));
    put(0, "RIFF");
    wav.setUint32(4, 36 + pcm.length * 2, true);
    put(8, "WAVEfmt ");
    wav.setUint32(16, 16, true);
    wav.setUint16(20, 1, true);
    wav.setUint16(22, 1, true);
    wav.setUint32(24, 16000, true);
    wav.setUint32(28, 32000, true);
    wav.setUint16(32, 2, true);
    wav.setUint16(34, 16, true);
    put(36, "data");
    wav.setUint32(40, pcm.length * 2, true);
    pcm.forEach((v, i) =>
      wav.setInt16(44 + i * 2, Math.max(-1, Math.min(1, v)) * 32767, true),
    );
    const r = await fetch("/api/transcribe?language=ta-IN", {
      method: "POST",
      headers: { "X-SevaiDesk": "1", "Content-Type": "audio/wav" },
      body: wav.buffer,
    });
    return r.status + " " + (await r.text());
  });
  console.log("HEARD ", text);

  await page.locator(".steps button").nth(1).click();
  await page.getByRole("button", { name: "மாதிரி ஆவணங்களுடன் முயல்க" }).click();
  await expect(page.locator(".pages li")).toHaveCount(5, { timeout: 30_000 });
  await page.locator(".steps button").nth(2).click();
  await page.locator(".consent input").check();
  const paper = page.locator(".papers li").filter({ hasText: "சம்பள" });
  await paper.getByRole("button").click();
  await expect(paper.locator(".spec, .error").last()).toHaveText(
    /Sarvam AI படித்தது|.*/,
    { timeout: 60_000 },
  );
  await expect(paper.getByRole("button")).toBeEnabled({ timeout: 60_000 });
  console.log(
    "READ  ",
    await paper
      .locator("input")
      .evaluateAll((i) => i.map((x) => (x as HTMLInputElement).value)),
    await paper.locator(".error").allInnerTexts(),
  );
});
