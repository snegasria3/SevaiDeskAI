import { useEffect, useRef, useState } from "react";
import { api } from "./api";
import { errorCode } from "./case";
import { toWav } from "./wav";

/** Records one request and turns it into text. Nothing is recorded until `start`. */
export function useMic(
  onText: (t: string) => void,
  onError: (code: string) => void,
  tidy = false,
) {
  const [state, setState] = useState<"idle" | "recording" | "sending">("idle");
  const recorder = useRef<MediaRecorder | null>(null);
  const keep = useRef(true);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      keep.current = false;
      if (recorder.current?.state === "recording") recorder.current.stop();
    };
  }, []);

  async function start() {
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      onError("mic");
      return;
    }
    const chunks: Blob[] = [];
    const r = new MediaRecorder(stream);
    recorder.current = r;
    keep.current = true;
    const limit = setTimeout(() => r.state === "recording" && r.stop(), 24_000);
    r.ondataavailable = (e) => chunks.push(e.data);
    r.onstop = async () => {
      clearTimeout(limit);
      stream.getTracks().forEach((t) => t.stop());
      if (!keep.current) {
        if (alive.current) setState("idle");
        return;
      }
      setState("sending");
      try {
        const text = await api.transcribe(
          await toWav(new Blob(chunks, { type: r.mimeType })),
          tidy,
        );
        if (!alive.current) return;
        if (text) onText(text);
        else onError("audio");
      } catch (error) {
        if (alive.current) onError(errorCode(error));
      } finally {
        if (alive.current) setState("idle");
      }
    };
    r.start();
    setState("recording");
  }
  const stop = () => recorder.current?.stop();
  const cancel = () => {
    keep.current = false;
    recorder.current?.stop();
  };
  return { state, start, stop, cancel };
}
