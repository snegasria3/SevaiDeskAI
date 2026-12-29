import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "./api";
import { errorCode } from "./case";
import { watchSilence } from "./silence";
import type { Lang } from "./types";
import { toWav } from "./wav";

/** Records one request and turns it into text. Nothing is recorded until `start`. */
export function useMic(
  onText: (t: string) => void,
  onError: (code: string) => void,
  /** What is spoken most at this counter. */
  spoken: Lang,
  tidy = false,
) {
  const [state, setState] = useState<"idle" | "recording" | "sending">("idle");
  const recorder = useRef<MediaRecorder | null>(null);
  const keep = useRef(true);
  const alive = useRef(true);
  const latest = useRef({ onText, onError });
  useEffect(() => {
    latest.current = { onText, onError };
  });
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      keep.current = false;
      if (recorder.current?.state === "recording") recorder.current.stop();
    };
  }, []);

  /** With `untilQuiet` the recording ends by itself when the speaker has finished. */
  const start = useCallback(
    async (untilQuiet = false) => {
      const onError = (code: string) => latest.current.onError(code);
      if (recorder.current?.state === "recording") return;
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      } catch {
        onError("mic");
        return;
      }
      if (!alive.current) return stream.getTracks().forEach((t) => t.stop());
      const chunks: Blob[] = [];
      const r = new MediaRecorder(stream);
      recorder.current = r;
      keep.current = true;
      const limit = setTimeout(
        () => r.state === "recording" && r.stop(),
        24_000,
      );
      const quiet = untilQuiet
        ? watchSilence(stream, (how) => {
            if (how === "nobody") {
              keep.current = false;
              onError("nobody");
            }
            if (r.state === "recording") r.stop();
          })
        : null;
      r.ondataavailable = (e) => chunks.push(e.data);
      r.onstop = async () => {
        clearTimeout(limit);
        quiet?.();
        stream.getTracks().forEach((t) => t.stop());
        if (!keep.current) {
          if (alive.current) setState("idle");
          return;
        }
        setState("sending");
        try {
          const text = await api.transcribe(
            await toWav(new Blob(chunks, { type: r.mimeType })),
            spoken,
            tidy,
          );
          if (!alive.current) return;
          if (text) latest.current.onText(text);
          else onError("audio");
        } catch (error) {
          if (alive.current) onError(errorCode(error));
        } finally {
          if (alive.current) setState("idle");
        }
      };
      r.start();
      setState("recording");
    },
    [spoken, tidy],
  );
  const stop = () => {
    if (recorder.current?.state === "recording") recorder.current.stop();
  };
  const cancel = () => {
    keep.current = false;
    stop();
  };
  return { state, start, stop, cancel };
}
