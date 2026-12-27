import { LoaderCircle, Mic, Square, X } from "lucide-react";
import { useMic } from "../lib/useMic";
import { useWorkspace } from "../lib/workspace";

/** Microphone button. Nothing is recorded until it is pressed. */
export function MicButton({
  onText,
  onError,
}: {
  onText: (t: string) => void;
  onError: (code: string) => void;
}) {
  const { L, ai, hush } = useWorkspace();
  const { state, start, stop, cancel } = useMic(onText, onError, true);
  if (ai !== "live" || !("MediaRecorder" in window)) return null;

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
    <button
      type="button"
      className="btn icon mic"
      disabled={state === "sending"}
      aria-label={
        state === "sending" ? L("Listening", "கேட்கிறது") : L("Speak", "பேசவும்")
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
  );
}
