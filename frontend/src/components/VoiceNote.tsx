import { LoaderCircle, Volume2 } from "lucide-react";
import { useEffect, useState } from "react";
import { api } from "../lib/api";
import type { Application } from "../lib/applications";
import { errorCode } from "../lib/case";
import { noteWords } from "../lib/voiceNote";
import { ERROR } from "../lib/words";
import { useWorkspace } from "../lib/workspace";
import { Info } from "./Info";

/** A spoken message for a customer who does not read. The operator sends the file on WhatsApp. */
export function VoiceNote({ application: a }: { application: Application }) {
  const { L, lang, ai } = useWorkspace();
  const [made, setMade] = useState<{ url: string; words: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const words = noteWords(a, lang);
  useEffect(() => () => void (made && URL.revokeObjectURL(made.url)), [made]);
  if (ai !== "live") return null;
  async function speak() {
    setBusy(true);
    setError(null);
    try {
      setMade({ url: URL.createObjectURL(await api.say(words, lang)), words });
    } catch (e) {
      setError(errorCode(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="voice-note">
      {made?.words === words ? (
        <>
          <audio controls src={made.url} />
          <a className="btn small" href={made.url} download="voice-note.mp3">
            {L("Save the voice note", "குரல் செய்தியைச் சேமி")}
          </a>
        </>
      ) : (
        <button
          type="button"
          className="btn small"
          disabled={busy}
          onClick={() => void speak()}
        >
          {busy ? (
            <LoaderCircle aria-hidden size={15} className="spin" />
          ) : (
            <Volume2 aria-hidden size={15} />
          )}
          {L("Make a voice note", "குரல் செய்தி தயாரி")}
        </button>
      )}
      <Info>
        {L(
          "Sarvam speaks the message. It holds no name and no number. Save it, then send it on WhatsApp.",
          "Sarvam இதைப் பேசும். பெயரோ எண்ணோ இதில் இருக்காது. சேமித்து WhatsApp-இல் அனுப்பவும்.",
        )}
      </Info>
      {error && (
        <p className="error" role="alert">
          {ERROR[error][lang]}
        </p>
      )}
    </div>
  );
}
