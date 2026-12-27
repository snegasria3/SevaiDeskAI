import { ArrowUp, Paperclip, Square } from "lucide-react";
import { useLayoutEffect, useRef, useState } from "react";
import { useWorkspace } from "../lib/workspace";
import { ERROR } from "../lib/words";
import { MicButton } from "./Ask";
import { ANY_FILE } from "./FilePick";

/** Where the operator types, talks or attaches papers. */
export function Composer({
  onSend,
  busy,
  placeholder,
}: {
  onSend: (text: string, files: File[]) => void;
  busy: boolean;
  placeholder: string;
}) {
  const { L, lang, ai, stop, thinking } = useWorkspace();
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const area = useRef<HTMLTextAreaElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  useLayoutEffect(() => {
    const a = area.current;
    if (!a) return;
    a.style.height = "auto";
    a.style.height = Math.min(a.scrollHeight, 180) + "px";
  }, [text]);
  const send = (value: string, files: File[] = []) => {
    if ((!value.trim() && !files.length) || busy) return;
    setError(null);
    setText("");
    onSend(value.trim(), files);
  };
  return (
    <form
      className="composer"
      onSubmit={(e) => {
        e.preventDefault();
        send(text);
      }}
      onPaste={(e) => {
        const files = [...e.clipboardData.files];
        if (!files.length) return;
        e.preventDefault();
        send(text, files);
      }}
    >
      <textarea
        ref={area}
        rows={1}
        aria-label={L("Message to the agent", "முகவருக்குச் செய்தி")}
        placeholder={placeholder}
        value={text}
        maxLength={500}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key !== "Enter" || e.shiftKey || e.nativeEvent.isComposing)
            return;
          e.preventDefault();
          send(text);
        }}
      />
      <div className="composer-row">
        <input
          ref={picker}
          type="file"
          multiple
          hidden
          accept={ANY_FILE}
          onChange={(e) => {
            const files = [...(e.target.files ?? [])];
            e.target.value = "";
            send(text, files);
          }}
        />
        <button
          type="button"
          className="btn quiet"
          disabled={busy}
          onClick={() => picker.current?.click()}
        >
          <Paperclip aria-hidden size={18} />
          {L("Add papers", "ஆவணங்களைச் சேர்")}
        </button>
        <span className="grow" />
        <MicButton
          onText={(t) => (busy ? setText(t) : send(t))}
          onError={setError}
        />
        {thinking ? (
          <button type="button" className="btn main send" onClick={stop}>
            <Square aria-hidden size={15} />
            <span>{L("Stop", "நிறுத்து")}</span>
          </button>
        ) : (
          <button
            className="btn main send"
            disabled={busy || !text.trim()}
            aria-label={L("Send", "அனுப்பு")}
          >
            <ArrowUp aria-hidden size={19} />
          </button>
        )}
      </div>
      {error && (
        <p className="error" role="alert">
          {ERROR[error][lang]}
        </p>
      )}
      {ai === "live" && (
        <p className="hint">
          {L(
            "Messages go to Sarvam AI. Papers go only after the customer agrees. Leave out ID and phone numbers.",
            "செய்திகள் Sarvam AI-க்குச் செல்லும். வாடிக்கையாளர் சம்மதித்த பிறகே ஆவணங்கள் செல்லும். அடையாள, தொலைபேசி எண்களைச் சேர்க்க வேண்டாம்.",
          )}
        </p>
      )}
    </form>
  );
}
