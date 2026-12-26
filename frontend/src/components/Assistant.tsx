import {
  Check,
  LoaderCircle,
  Square,
  TriangleAlert,
  Volume2,
  VolumeX,
} from "lucide-react";
import { useEffect, useRef } from "react";
import { useWorkspace } from "../lib/workspace";
import { ERROR } from "../lib/words";
import { AccessCode, AskBox } from "./Ask";

export function Assistant() {
  const {
    L,
    lang,
    ai,
    messages,
    thinking,
    ask,
    voice,
    voiceOn,
    setVoiceOn,
    voiceError,
    say,
    hush,
  } = useWorkspace();
  const log = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [messages, thinking]);
  const last = messages.findLastIndex((m) => m.who === "ai");
  return (
    <section className="assistant" aria-labelledby="assistant-title">
      <div className="assistant-head">
        <h2 id="assistant-title">{L("Assistant", "உதவியாளர்")}</h2>
        {ai === "live" && (
          <button
            className="btn quiet small"
            aria-pressed={voiceOn}
            onClick={() => {
              if (voiceOn) hush();
              setVoiceOn(!voiceOn);
            }}
          >
            {voiceOn ? (
              <Volume2 aria-hidden size={17} />
            ) : (
              <VolumeX aria-hidden size={17} />
            )}
            {voiceOn
              ? L("Speaks replies", "பதிலைப் பேசும்")
              : L("Silent", "ஒலி இல்லை")}
          </button>
        )}
      </div>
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
              <div key={i} className={"turn " + m.who}>
                <p className={"say " + m.who}>{m.text}</p>
                {m.who === "ai" && ai === "live" && (
                  <button
                    className="btn quiet icon small"
                    aria-label={
                      i === last && voice === "speaking"
                        ? L("Stop speaking", "பேசுவதை நிறுத்து")
                        : L("Say it again", "மீண்டும் சொல்")
                    }
                    onClick={() =>
                      i === last && voice === "speaking"
                        ? hush()
                        : void say(m.text)
                    }
                  >
                    {i === last && voice === "loading" ? (
                      <LoaderCircle aria-hidden size={16} className="spin" />
                    ) : i === last && voice === "speaking" ? (
                      <Square aria-hidden size={14} />
                    ) : (
                      <Volume2 aria-hidden size={16} />
                    )}
                  </button>
                )}
              </div>
            ),
          )}
          {thinking && (
            <p
              className="say ai typing"
              aria-label={L("Working…", "செய்து கொண்டிருக்கிறது…")}
            >
              <i />
              <i />
              <i />
            </p>
          )}
        </div>
      )}
      {voiceError && (
        <p className="error" role="alert">
          {ERROR[voiceError][lang]}
        </p>
      )}
      {ai === "live" ? (
        <>
          {!messages.length && (
            <p className="hint">
              {L(
                "Say what the customer told you. It fills answers, prepares files, looks up official fees and speaks back.",
                "வாடிக்கையாளர் சொன்னதைச் சொல்லுங்கள். பதில்களை நிரப்பி, கோப்புகளைத் தயாரித்து, கட்டணம் பார்த்து, குரலில் பதில் சொல்லும்.",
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
