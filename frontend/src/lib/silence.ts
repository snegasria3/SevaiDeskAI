/** Loudness of one short piece of sound, from 0 to 1. */
export function loudness(samples: Float32Array): number {
  let sum = 0;
  for (const s of samples) sum += s * s;
  return Math.sqrt(sum / samples.length);
}

/**
 * Says when somebody has finished speaking. The room is measured first, so a fan or a street does
 * not count as speech.
 */
export function listener(pause = 1500, patience = 8000) {
  let room = 0.02;
  let heard = false;
  let last = 0;
  return (level: number, at: number): "wait" | "done" | "nobody" => {
    // The room is the quietest level so far, and it may slowly rise again.
    room = Math.min(room * 1.01, Math.max(level, 0.002));
    if (level > Math.max(0.012, room * 3)) {
      heard = true;
      last = at;
    }
    if (heard) return at - last > pause ? "done" : "wait";
    return at > patience ? "nobody" : "wait";
  };
}

/** Watches a microphone and calls back once. Returns a function that stops watching. */
export function watchSilence(
  stream: MediaStream,
  end: (how: "done" | "nobody") => void,
): () => void {
  const audio = new AudioContext();
  const meter = audio.createAnalyser();
  meter.fftSize = 2048;
  audio.createMediaStreamSource(stream).connect(meter);
  const samples = new Float32Array(meter.fftSize);
  const check = listener();
  const began = performance.now();
  const timer = setInterval(() => {
    meter.getFloatTimeDomainData(samples);
    const how = check(loudness(samples), performance.now() - began);
    if (how === "wait") return;
    stop();
    end(how);
  }, 80);
  const stop = () => {
    clearInterval(timer);
    void audio.close().catch(() => undefined);
  };
  return stop;
}
