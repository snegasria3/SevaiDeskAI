import { LoaderCircle, MessageCircle, Phone, Play } from "lucide-react";
import { useEffect, useState } from "react";
import { api } from "../lib/api";
import {
  dayOf,
  statusMessage,
  whatsAppLink,
  type Application,
} from "../lib/applications";
import { callWords, canCall, feelingOf } from "../lib/calls";
import { errorCode } from "../lib/case";
import type { Lang } from "../lib/types";
import { ERROR } from "../lib/words";
import { useWorkspace } from "../lib/workspace";
import { Info } from "./Info";

/** Tells the customer how their application stands: a call, a voice note or a message. */
export function CallCard({ application: a }: { application: Application }) {
  const { L, lang, ai, settings, ringing, ring, endCall, mobileFor, shop } =
    useWorkspace();
  const [speech, setSpeech] = useState<Lang>("ta");
  const [made, setMade] = useState<{ url: string; words: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const words = callWords(a, shop, speech);
  const mobile = mobileFor(a);
  const now = ringing?.application === a.id ? ringing : null;
  const own = canCall(settings.calls);
  useEffect(() => () => void (made && URL.revokeObjectURL(made.url)), [made]);
  async function listen() {
    setBusy(true);
    setError(null);
    try {
      const sound = await api.say(words, speech, feelingOf(a.status));
      setMade({ url: URL.createObjectURL(sound), words });
    } catch (e) {
      setError(errorCode(e));
    } finally {
      setBusy(false);
    }
  }
  const told =
    a.told?.status === a.status &&
    dayOf(a.told.at).split("-").reverse().join("-");
  const failed = now?.stage === "failed" ? (now.code ?? "server") : error;
  return (
    <div className="call">
      <div className="call-words">
        <p lang={speech}>{words}</p>
        <select
          aria-label={L("Language of the call", "அழைப்பின் மொழி")}
          value={speech}
          onChange={(e) => setSpeech(e.target.value as Lang)}
        >
          <option value="ta">தமிழ்</option>
          <option value="en">English</option>
        </select>
      </div>
      {made?.words === words && (
        <div className="voice-note">
          <audio controls autoPlay src={made.url} />
          <a className="btn small" href={made.url} download="voice-note.mp3">
            {L("Save", "சேமி")}
          </a>
        </div>
      )}
      <div className="row">
        {now?.stage === "countdown" || now?.stage === "calling" ? (
          <>
            <span className="row tight" role="status">
              <LoaderCircle aria-hidden size={16} className="spin" />
              {now.stage === "calling"
                ? L("Calling…", "அழைக்கிறது…")
                : L(
                    `Calling in ${now.left} s`,
                    `${now.left} நொடியில் அழைக்கிறேன்`,
                  )}
            </span>
            {now.stage === "countdown" && (
              <button type="button" className="btn small" onClick={endCall}>
                {L("Stop", "நிறுத்து")}
              </button>
            )}
          </>
        ) : !a.trial && mobile && own ? (
          <button
            type="button"
            className="btn main small"
            onClick={() => void ring(a, speech)}
          >
            <Phone aria-hidden size={15} />
            {told ? L("Call again", "மீண்டும் அழை") : L("Call now", "இப்போது அழை")}
          </button>
        ) : (
          !a.trial &&
          mobile && (
            <a className="btn main small" href={`tel:+91${mobile}`}>
              <Phone aria-hidden size={15} />
              {L("Call from your phone", "உங்கள் போனில் அழை")}
            </a>
          )
        )}
        {ai === "live" && (
          <button
            type="button"
            className={"btn small" + (a.trial ? " main" : "")}
            disabled={busy}
            onClick={() => void listen()}
          >
            {busy ? (
              <LoaderCircle aria-hidden size={15} className="spin" />
            ) : (
              <Play aria-hidden size={15} />
            )}
            {a.trial
              ? L("Hear the practice call", "பயிற்சி அழைப்பைக் கேள்")
              : L("Listen first", "முதலில் கேள்")}
          </button>
        )}
        {!a.trial && (
          <a
            className="btn small"
            href={whatsAppLink(statusMessage(a, shop, speech), mobile)}
            target="_blank"
            rel="noopener noreferrer"
          >
            <MessageCircle aria-hidden size={15} />
            WhatsApp
          </a>
        )}
        <Info>
          {a.trial
            ? L(
                "This customer is invented, so nobody is rung. You hear what a customer would hear.",
                "இவர் கற்பனை வாடிக்கையாளர், எனவே யாருக்கும் அழைப்பு போகாது. வாடிக்கையாளர் கேட்பதை நீங்கள் கேட்கலாம்.",
              )
            : own
              ? L(
                  "Your calling agent rings the customer and an AI voice says this. Tell customers at the counter that you will call. Between 9 am and 9 pm only.",
                  "உங்கள் அழைப்பு முகவர் வாடிக்கையாளரை அழைத்து AI குரலில் இதைச் சொல்லும். அழைப்பு வரும் என்று மையத்திலேயே சொல்லிவிடவும். காலை 9 முதல் இரவு 9 வரை மட்டும்.",
                )
              : L(
                  "For calls by themselves, add your calling agent in Settings. Until then, call from your phone or send the voice note on WhatsApp.",
                  "தானாக அழைக்க, அமைப்புகளில் அழைப்பு முகவரைச் சேர்க்கவும். அதுவரை உங்கள் போனில் அழைக்கவும் அல்லது குரல் செய்தியை WhatsApp-இல் அனுப்பவும்.",
                )}
        </Info>
      </div>
      {(now?.stage === "placed" || told) && (
        <p className="good-text" role="status">
          {now?.stage === "placed"
            ? L("Their phone is ringing.", "அவர் போன் ஒலிக்கிறது.")
            : L(`Called on ${told}`, `${told} அன்று அழைத்தாயிற்று`)}
        </p>
      )}
      {!a.trial && !mobile && (
        <p className="hint">
          {L(
            "No mobile number is saved for this customer.",
            "இவருக்குக் கைபேசி எண் சேமிக்கப்படவில்லை.",
          )}
        </p>
      )}
      {failed && (
        <p className="error" role="alert">
          {ERROR[failed][lang]}
        </p>
      )}
    </div>
  );
}
