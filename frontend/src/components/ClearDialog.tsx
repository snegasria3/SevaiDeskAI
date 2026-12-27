import { useEffect, useRef } from "react";
import { go } from "../lib/router";
import { useWorkspace } from "../lib/workspace";

/** Asked before one customer's papers make way for the next. */
export function ClearDialog() {
  const { L, askClear, setAskClear, clear } = useWorkspace();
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
        {L("Clear this customer's work?", "இந்த வாடிக்கையாளரின் விவரங்களை நீக்கவா?")}
      </h2>
      <p>
        {L(
          "All papers and answers in this tab are removed. Downloaded files stay.",
          "இந்தப் பக்கத்தில் உள்ள ஆவணங்கள், பதில்கள் நீக்கப்படும். பதிவிறக்கியவை இருக்கும்.",
        )}
      </p>
      <div className="row end">
        <button className="btn" onClick={() => setAskClear(false)}>
          {L("Keep working", "தொடர்ந்து வேலை செய்")}
        </button>
        <button
          className="btn danger"
          onClick={() => {
            clear();
            go("/");
          }}
        >
          {L("Clear everything", "அனைத்தையும் நீக்கு")}
        </button>
      </div>
    </dialog>
  );
}
