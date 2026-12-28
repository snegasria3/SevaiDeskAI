import { Copy } from "lucide-react";
import { useState } from "react";
import { AGENT_WORDS, canCall, NO_CALLS, type CallAccount } from "../lib/calls";
import { useWorkspace } from "../lib/workspace";
import { Info } from "./Info";

/** The operator's own calling agent. Its details stay encrypted on this computer. */
export function CallSettings() {
  const { L, settings, change } = useWorkspace();
  const saved = settings.calls;
  const ready = canCall(saved);
  const [draft, setDraft] = useState<CallAccount | null>(null);
  const [copied, setCopied] = useState(false);
  const boxes: [keyof CallAccount, string, string?][] = [
    ["org", L("Organisation ID", "நிறுவன ID")],
    ["workspace", L("Workspace ID", "பணியிட ID")],
    ["agent", L("Agent ID", "முகவர் ID")],
    ["version", L("Agent version", "முகவர் பதிப்பு"), "number"],
    ["connection", L("Connection ID", "இணைப்பு ID")],
    ["caller", L("Number that calls", "அழைக்கும் எண்"), "tel"],
    ["key", L("Calling API key", "அழைப்பு API விசை"), "password"],
  ];
  return (
    <>
      <div className="field">
        <span>
          <strong>{L("Calling agent", "அழைப்பு முகவர்")}</strong>
          <Info>
            {L(
              "When an application is submitted, approved or sent back, an AI voice rings the customer. It needs an agent and an Indian number from Sarvam Voice Agents, about ₹4 a minute and ₹59 a month. These details stay encrypted on this computer. The steps are in Help.",
              "விண்ணப்பம் சமர்ப்பிக்கப்பட்டதும், ஒப்புதல் பெற்றதும், திரும்பியதும் AI குரல் வாடிக்கையாளரை அழைக்கும். இதற்கு Sarvam Voice Agents-இல் ஒரு முகவரும் இந்திய எண்ணும் தேவை; நிமிடத்திற்கு சுமார் ₹4, மாதம் ₹59. இந்த விவரங்கள் இந்தக் கணினியில் மறையாக்கத்துடன் இருக்கும். படிகள் உதவிப் பக்கத்தில் உள்ளன.",
            )}
          </Info>
        </span>
        <span className="row tight">
          <span className={"tag" + (ready ? " good" : "")} role="status">
            {ready ? L("Ready", "தயார்") : L("Not set up", "அமைக்கவில்லை")}
          </span>
          {!draft && (
            <button className="btn" onClick={() => setDraft(saved)}>
              {ready ? L("Change", "மாற்று") : L("Set up", "அமை")}
            </button>
          )}
        </span>
      </div>
      {draft && (
        <form
          className="key-box stack"
          onSubmit={(e) => {
            e.preventDefault();
            change({ calls: draft });
            setDraft(null);
          }}
        >
          <div className="fields">
            {boxes.map(([name, title, type]) => (
              <label key={name}>
                {title}
                <input
                  type={type ?? "text"}
                  min={type === "number" ? 1 : undefined}
                  autoComplete="off"
                  spellCheck={false}
                  maxLength={120}
                  value={String(draft[name])}
                  onChange={(e) =>
                    setDraft({ ...draft, [name]: e.target.value })
                  }
                />
              </label>
            ))}
          </div>
          <div className="row">
            <button className="btn main" disabled={!canCall(draft)}>
              {L("Save", "சேமி")}
            </button>
            <button
              type="button"
              className="btn"
              onClick={() => setDraft(null)}
            >
              {L("Cancel", "ரத்து செய்")}
            </button>
            <button
              type="button"
              className="btn quiet"
              onClick={() =>
                navigator.clipboard.writeText(AGENT_WORDS).then(
                  () => setCopied(true),
                  () => undefined,
                )
              }
            >
              <Copy aria-hidden size={15} />
              {copied
                ? L("Copied", "நகலெடுத்தது")
                : L(
                    "Copy the agent's instructions",
                    "முகவரின் அறிவுரையை நகலெடு",
                  )}
            </button>
            {ready && (
              <button
                type="button"
                className="btn quiet"
                onClick={() => {
                  change({ calls: NO_CALLS });
                  setDraft(null);
                }}
              >
                {L("Remove", "அகற்று")}
              </button>
            )}
          </div>
        </form>
      )}
    </>
  );
}
