import { AudioLines, LoaderCircle, Mic, Square, X } from "lucide-react";
import { useCallback, useEffect } from "react";
import { useMic } from "../lib/useMic";
import { useWorkspace } from "../lib/workspace";

/**
 * Two ways to speak. The microphone takes one sentence. "Talk" keeps the hands free: it listens,
 * sends, speaks the answer and listens again. Nothing is recorded until one of them is pressed.
 */
export function MicButton({
  busy,
  talk,
  onTalk,
  onText,
  onError,
}: {
  busy: boolean;
  /** Hands free is on. */
  talk: boolean;
  onTalk: (on: boolean) => void;
  onText: (t: string) => void;
  onError: (code: string | null) => void;
}) {
  const { L, ai, hush, voice, thinking, settings, change } = useWorkspace();
  // A silent customer ends the talk quietly. A real problem is shown.
  const failed = useCallback(
    (code: string) => {
      onTalk(false);
      if (code !== "nobody") onError(code);
    },
    [onError, onTalk],
  );
  const { state, start, stop, cancel } = useMic(onText, failed, true);
  const free = talk && state === "idle" && !busy && !thinking;
  useEffect(() => {
    if (!free || voice !== "quiet") return;
    // The spoken answer starts a moment after the written one.
    const timer = setTimeout(() => void start(true), 700);
    return () => clearTimeout(timer);
  }, [free, start, voice]);
  if (ai !== "live" || !("MediaRecorder" in window)) return null;

  const end = () => {
    onTalk(false);
    hush();
    cancel();
  };
  const waves = (
    <span className="wave" aria-hidden>
      <i />
      <i />
      <i />
      <i />
      <i />
    </span>
  );
  if (talk)
    return (
      <span className="row tight" role="status">
        {state === "recording" ? (
          waves
        ) : (
          <LoaderCircle aria-hidden size={18} className="spin" />
        )}
        <span className="talk-state">
          {state === "recording"
            ? L("Speak now", "பேசவும்")
            : voice === "quiet"
              ? L("One moment", "ஒரு நிமிடம்")
              : L("Answering", "பதில் சொல்கிறது")}
        </span>
        <button type="button" className="btn recording" onClick={end}>
          <Square aria-hidden size={16} />
          {L("End", "முடி")}
        </button>
      </span>
    );
  if (state === "recording")
    return (
      <span className="row tight" role="status">
        {waves}
        <button type="button" className="btn recording" onClick={stop}>
          <Square aria-hidden size={16} />
          {L("Stop", "நிறுத்து")}
        </button>
        <button
          type="button"
          className="btn icon"
          aria-label={L("Cancel recording", "பதிவை ரத்து செய்")}
          onClick={cancel}
        >
          <X aria-hidden size={18} />
        </button>
      </span>
    );
  return (
    <>
      <button
        type="button"
        className="btn quiet talk"
        disabled={state === "sending" || busy || thinking}
        title={L(
          "Hands free: I listen, answer aloud and listen again",
          "கைகள் தேவையில்லை: கேட்டு, பேசி, மீண்டும் கேட்பேன்",
        )}
        onClick={() => {
          hush();
          onError(null);
          if (!settings.speak) change({ speak: true });
          onTalk(true);
        }}
      >
        <AudioLines aria-hidden size={18} />
        {L("Talk", "உரையாடு")}
      </button>
      <button
        type="button"
        className="btn icon mic"
        disabled={state === "sending"}
        aria-label={
          state === "sending"
            ? L("Listening", "கேட்கிறது")
            : L("Speak", "பேசவும்")
        }
        title={L("Speak in Tamil or English", "தமிழ் அல்லது ஆங்கிலத்தில் பேசவும்")}
        onClick={() => {
          hush();
          void start();
        }}
      >
        {state === "sending" ? (
          <LoaderCircle aria-hidden size={20} className="spin" />
        ) : (
          <Mic aria-hidden size={20} />
        )}
      </button>
    </>
  );
}
