/** Converts a recording to the 16 kHz mono WAV that speech recognition expects. */
export async function toWav(clip: Blob): Promise<Blob> {
  const context = new AudioContext();
  try {
    const audio = await context.decodeAudioData(await clip.arrayBuffer());
    const count = Math.min(400_000, Math.round(audio.duration * 16_000));
    const target = new OfflineAudioContext(1, Math.max(1, count), 16_000);
    const source = target.createBufferSource();
    source.buffer = audio;
    source.connect(target.destination);
    source.start();
    return encodeWav((await target.startRendering()).getChannelData(0));
  } finally {
    await context.close();
  }
}

export function encodeWav(samples: Float32Array): Blob {
  const bytes = new ArrayBuffer(44 + samples.length * 2);
  const view = new DataView(bytes);
  const tag = (at: number, text: string) =>
    [...text].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)));
  tag(0, "RIFF");
  view.setUint32(4, bytes.byteLength - 8, true);
  tag(8, "WAVEfmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, 16_000, true);
  view.setUint32(28, 32_000, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  tag(36, "data");
  view.setUint32(40, samples.length * 2, true);
  samples.forEach((s, i) =>
    view.setInt16(44 + i * 2, Math.max(-1, Math.min(1, s)) * 32767, true),
  );
  return new Blob([bytes], { type: "audio/wav" });
}
