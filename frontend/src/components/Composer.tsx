import {
  ArrowUp,
  FileText,
  Paperclip,
  Square,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { kb } from "../lib/export";
import { ERROR } from "../lib/words";
import { useWorkspace } from "../lib/workspace";
import { ANY_FILE } from "./FilePick";
import { Info } from "./Info";
import { MicButton } from "./MicButton";

/** Where the operator types, talks or attaches papers. */
export function Composer({
  onSend,
  busy,
  talk,
  onTalk,
  placeholder,
}: {
  onSend: (text: string, files: File[]) => void;
  busy: boolean;
  talk: boolean;
  onTalk: (on: boolean) => void;
  placeholder: string;
}) {
  const {
    L,
    lang,
    ai,
    stop,
    thinking,
    settings,
    change,
    hush,
    attached,
    attach,
    detach,
    detachAll,
  } = useWorkspace();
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
  // After choosing files, the next thing is to say what they are for.
  useEffect(() => {
    if (attached.length) area.current?.focus({ preventScroll: true });
  }, [attached.length]);
  const ready = Boolean(text.trim() || attached.length) && !busy;
  const send = (value: string) => {
    if ((!value.trim() && !attached.length) || busy) return;
    const files = attached.map((a) => a.file);
    setError(null);
    setText("");
    detachAll();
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
        attach(files);
      }}
    >
      {attached.length > 0 && (
        <ul
          className="attached"
          aria-label={L("Papers to send", "அனுப்ப உள்ள ஆவணங்கள்")}
        >
          {attached.map((a) => (
            <li key={a.id} className="file">
              {a.url ? (
                <img src={a.url} alt="" />
              ) : (
                <FileText aria-hidden size={20} />
              )}
              <span>
                <strong>{a.file.name}</strong>
                <span>{kb(a.file.size)}</span>
              </span>
              <button
                type="button"
                className="btn quiet icon"
                aria-label={L(`Remove ${a.file.name}`, `${a.file.name} நீக்கு`)}
                onClick={() => detach(a.id)}
              >
                <X aria-hidden size={15} />
              </button>
            </li>
          ))}
        </ul>
      )}
      <textarea
        ref={area}
        rows={1}
        aria-label={L("Message to the agent", "முகவருக்குச் செய்தி")}
        placeholder={
          attached.length
            ? L("Say what these are for", "இவை எதற்கு என்று சொல்லவும்")
            : placeholder
        }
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
            if (files.length) attach(files);
          }}
        />
        <button
          type="button"
          className="btn quiet icon"
          aria-label={L("Add papers", "ஆவணங்களைச் சேர்")}
          title={L("Add papers", "ஆவணங்களைச் சேர்")}
          onClick={() => picker.current?.click()}
        >
          <Paperclip aria-hidden size={18} />
        </button>
        {ai === "live" && (
          <button
            type="button"
            className="btn quiet icon"
            aria-pressed={settings.speak}
            aria-label={L("Speak replies", "பதிலைப் பேசு")}
            title={L("Speak replies", "பதிலைப் பேசு")}
            onClick={() => {
              if (settings.speak) hush();
              change({ speak: !settings.speak });
            }}
          >
            {settings.speak ? (
              <Volume2 aria-hidden size={18} />
            ) : (
              <VolumeX aria-hidden size={18} />
            )}
          </button>
        )}
        {ai === "live" && (
          <Info>
            {L(
              "Papers and messages go to Sarvam AI when you press Send. Phone numbers, ID numbers and emails that you type stay on this computer.",
              "அனுப்பு என்பதை அழுத்தும்போது ஆவணங்களும் செய்திகளும் Sarvam AI-க்குச் செல்லும். நீங்கள் எழுதும் கைபேசி எண், அடையாள எண், மின்னஞ்சல் இந்தக் கணினியிலேயே இருக்கும்.",
            )}
          </Info>
        )}
        <span className="grow" />
        <MicButton
          busy={busy}
          talk={talk}
          onTalk={onTalk}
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
            disabled={!ready}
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
    </form>
  );
}
