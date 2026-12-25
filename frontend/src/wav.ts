/** Convert a browser recording to the 16 kHz mono WAV the server accepts. */
export async function monoWav(clip: Blob) {
  const context = new AudioContext();
  try {
    const audio = await context.decodeAudioData(await clip.arrayBuffer());
    const count = Math.min(400000, Math.round(audio.duration * 16000));
    const target = new OfflineAudioContext(1, count, 16000);
    const source = target.createBufferSource();
    source.buffer = audio;
    source.connect(target.destination);
    source.start();
    const samples = (await target.startRendering()).getChannelData(0);
    const bytes = new ArrayBuffer(44 + count * 2);
    const data = new DataView(bytes);
    function tag(offset: number, value: string) {
      Array.from(value).forEach((char, i) =>
        data.setUint8(offset + i, char.charCodeAt(0)),
      );
    }
    tag(0, "RIFF");
    data.setUint32(4, bytes.byteLength - 8, true);
    tag(8, "WAVEfmt ");
    data.setUint32(16, 16, true);
    data.setUint16(20, 1, true);
    data.setUint16(22, 1, true);
    data.setUint32(24, 16000, true);
    data.setUint32(28, 32000, true);
    data.setUint16(32, 2, true);
    data.setUint16(34, 16, true);
    tag(36, "data");
    data.setUint32(40, count * 2, true);
    samples.forEach((s, i) =>
      data.setInt16(44 + 2 * i, Math.max(-1, Math.min(1, s)) * 32767, true),
    );
    return new Blob([bytes], { type: "audio/wav" });
  } finally {
    await context.close();
  }
}
