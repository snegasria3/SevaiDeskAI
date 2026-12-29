import { ArrowUp, LoaderCircle, Mic, X } from "lucide-react";
import { useCallback, useEffect } from "react";
import { useMic } from "../lib/useMic";
import { useWorkspace } from "../lib/workspace";

/**
 * One button to talk. It listens until the speaker is quiet, sends, answers aloud and listens
 * again. It ends when nobody speaks or on a press. Nothing is recorded before the first press.
 */
export function MicButton({
  busy,
  onText,
  onError,
}: {
  busy: boolean;
  onText: (t: string) => void;
  onError: (code: string | null) => void;
}) {
  const { L, ai, hush, voice, thinking, talk, setTalk, spoken } =
    useWorkspace();
  // A silent customer ends the talk quietly. A real problem is shown.
  const failed = useCallback(
    (code: string) => {
      setTalk(false);
      if (code !== "nobody") onError(code);
    },
    [onError, setTalk],
  );
  const { state, start, stop, cancel } = useMic(onText, failed, spoken, true);
  const free = talk && state === "idle" && !busy && !thinking;
  useEffect(() => {
    if (!free || voice !== "quiet") return;
    // The spoken answer starts a moment after the written one.
    const timer = setTimeout(() => void start(true), 700);
    return () => clearTimeout(timer);
  }, [free, start, voice]);
  if (ai !== "live" || !("MediaRecorder" in window)) return null;

  const label = L("Talk", "பேசு");
  if (!talk)
    return (
      <button
        type="button"
        className="btn icon mic"
        disabled={busy || thinking}
        aria-label={label}
        title={L(
          "Talk: I listen, answer aloud and listen again",
          "பேசு: கேட்டு, பதில் சொல்லி, மீண்டும் கேட்பேன்",
        )}
        onClick={() => {
          hush();
          onError(null);
          setTalk(true);
        }}
      >
        <Mic aria-hidden size={20} />
      </button>
    );
  const listening = state === "recording";
  return (
    <span className="row tight" role="status">
      {listening ? (
        <span className="wave" aria-hidden>
          <i />
          <i />
          <i />
          <i />
          <i />
        </span>
      ) : (
        <LoaderCircle aria-hidden size={18} className="spin" />
      )}
      <span className="talk-state">
        {listening
          ? L("Speak now", "பேசவும்")
          : voice === "quiet"
            ? L("One moment", "ஒரு நிமிடம்")
            : L("Answering", "பதில் சொல்கிறேன்")}
      </span>
      {listening && (
        <button
          type="button"
          className="btn main icon"
          aria-label={L("Send what I said", "சொன்னதை அனுப்பு")}
          title={L("Send what I said", "சொன்னதை அனுப்பு")}
          onClick={stop}
        >
          <ArrowUp aria-hidden size={18} />
        </button>
      )}
      <button
        type="button"
        className="btn recording"
        onClick={() => {
          setTalk(false);
          hush();
          cancel();
        }}
      >
        <X aria-hidden size={16} />
        {L("End", "முடி")}
      </button>
    </span>
  );
}
