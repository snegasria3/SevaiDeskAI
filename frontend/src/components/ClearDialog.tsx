import { useEffect, useRef } from "react";
import { useWorkspace } from "../lib/workspace";

/** Asked before one customer's papers make way for the next. */
export function ClearDialog() {
  const { L, askClear, setAskClear, isSent, discard } = useWorkspace();
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (askClear) dialog.current?.showModal();
    else dialog.current?.close();
  }, [askClear]);
  return (
    <dialog
      ref={dialog}
      onClose={() => setAskClear(false)}
      aria-labelledby="clear-title"
    >
      <h2 id="clear-title">
        {isSent
          ? L("Close this application?", "இந்த விண்ணப்பத்தை மூடவா?")
          : L("Delete this application?", "இந்த விண்ணப்பத்தை நீக்கவா?")}
      </h2>
      <p>
        {isSent
          ? L(
              "It was submitted, so it stays in Applications.",
              "சமர்ப்பிக்கப்பட்டதால், விண்ணப்பங்களில் இருக்கும்.",
            )
          : L(
              "Its papers and answers are deleted. The saved customer and downloaded files stay.",
              "இதன் ஆவணங்கள், பதில்கள் நீக்கப்படும். சேமித்த வாடிக்கையாளரும் பதிவிறக்கிய கோப்புகளும் இருக்கும்.",
            )}
      </p>
      <div className="row end">
        <button className="btn" onClick={() => setAskClear(false)}>
          {L("Keep working", "தொடர்ந்து வேலை செய்")}
        </button>
        <button
          className={isSent ? "btn main" : "btn danger"}
          onClick={discard}
        >
          {isSent ? L("Close", "மூடு") : L("Delete", "நீக்கு")}
        </button>
      </div>
    </dialog>
  );
}
