import { Check, TriangleAlert } from "lucide-react";
import { useEffect, useRef } from "react";
import { useWorkspace } from "../lib/workspace";
import { ERROR } from "../lib/words";
import { AccessCode, AskBox } from "./Ask";

export function Assistant() {
  const { L, lang, ai, messages, thinking, ask } = useWorkspace();
  const log = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [messages, thinking]);
  return (
    <section className="assistant" aria-labelledby="assistant-title">
      <h2 id="assistant-title">{L("Assistant", "உதவியாளர்")}</h2>
      {messages.length > 0 && (
        <div
          className="log"
          ref={log}
          role="log"
          aria-live="polite"
          tabIndex={0}
        >
          {messages.map((m, i) =>
            m.who === "action" ? (
              <p key={i} className={"act" + (m.ok === false ? " failed" : "")}>
                {m.ok === false ? (
                  <TriangleAlert aria-hidden size={15} />
                ) : (
                  <Check aria-hidden size={15} />
                )}
                <span>{m.text}</span>
              </p>
            ) : (
              <p key={i} className={"say " + m.who}>
                {m.text}
              </p>
            ),
          )}
          {thinking && (
            <p className="say ai">{L("Working…", "செய்து கொண்டிருக்கிறது…")}</p>
          )}
        </div>
      )}
      {ai === "live" ? (
        <>
          {!messages.length && (
            <p className="hint">
              {L(
                "Say what the customer told you. It can fill answers, prepare your files and check what is left.",
                "வாடிக்கையாளர் சொன்னதைச் சொல்லுங்கள். பதில்களை நிரப்பி, கோப்புகளைத் தயாரித்து, மீதம் உள்ளதைச் சரிபார்க்கும்.",
              )}
            </p>
          )}
          <AskBox
            busy={thinking}
            onSubmit={(t) => void ask(t)}
            label={L("Message to the assistant", "உதவியாளருக்குச் செய்தி")}
            placeholder={L("What is still missing?", "இன்னும் என்ன தேவை?")}
            submit={L("Send", "அனுப்பு")}
          />
        </>
      ) : ai === "locked" ? (
        <AccessCode />
      ) : (
        <p className="hint">
          {ERROR[ai === "budget" ? "ai_budget" : "ai_off"][lang]}
        </p>
      )}
    </section>
  );
}
