import { LoaderCircle, Mic, Square, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { api } from "../lib/api";
import { errorCode, useWorkspace } from "../lib/workspace";
import { toWav } from "../lib/wav";

/** Microphone button. Nothing is recorded until it is pressed. */
export function MicButton({
  onText,
  onError,
}: {
  onText: (t: string) => void;
  onError: (code: string) => void;
}) {
  const { L, ai, hush } = useWorkspace();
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
  if (ai !== "live" || !("MediaRecorder" in window)) return null;

  async function start() {
    hush();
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

  if (state === "recording")
    return (
      <span className="row tight" role="status">
        <span className="wave" aria-hidden>
          <i />
          <i />
          <i />
          <i />
          <i />
        </span>
        <button
          type="button"
          className="btn recording"
          onClick={() => recorder.current?.stop()}
        >
          <Square aria-hidden size={16} />
          {L("Stop", "நிறுத்து")}
        </button>
        <button
          type="button"
          className="btn icon"
          aria-label={L("Cancel recording", "பதிவை ரத்து செய்")}
          onClick={() => {
            keep.current = false;
            recorder.current?.stop();
          }}
        >
          <X aria-hidden size={18} />
        </button>
      </span>
    );
  return (
    <button
      type="button"
      className="btn icon mic"
      disabled={state === "sending"}
      aria-label={
        state === "sending" ? L("Listening", "கேட்கிறது") : L("Speak", "பேசவும்")
      }
      title={L("Speak in Tamil or English", "தமிழ் அல்லது ஆங்கிலத்தில் பேசவும்")}
      onClick={() => void start()}
    >
      {state === "sending" ? (
        <LoaderCircle aria-hidden size={20} className="spin" />
      ) : (
        <Mic aria-hidden size={20} />
      )}
    </button>
  );
}

export function AccessCode() {
  const { L, ai, change, refreshAi } = useWorkspace();
  const [code, setCode] = useState("");
  const [wrong, setWrong] = useState(false);
  if (ai !== "locked") return null;
  return (
    <form
      className="access"
      onSubmit={async (e) => {
        e.preventDefault();
        change({ accessCode: code });
        setWrong((await refreshAi()) === "locked");
      }}
    >
      <label>
        {L("Access code for AI", "AI அணுகல் குறியீடு")}
        <input
          type="password"
          value={code}
          autoComplete="off"
          onChange={(e) => setCode(e.target.value)}
        />
      </label>
      <button className="btn" disabled={!code.trim()}>
        {L("Unlock", "திற")}
      </button>
      {wrong && (
        <p className="error" role="alert">
          {L("That code did not work.", "குறியீடு சரியில்லை.")}
        </p>
      )}
    </form>
  );
}
