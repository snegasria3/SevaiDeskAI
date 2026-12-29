import { LoaderCircle, Phone, X } from "lucide-react";
import { useRoute } from "../lib/router";
import { ERROR } from "../lib/words";
import { useWorkspace } from "../lib/workspace";
import { inLang } from "../lib/lang";

/** A call that started by itself is seen, and can be stopped, on every page. */
export function CallBar() {
  const { L, lang, ringing, endCall } = useWorkspace();
  const path = useRoute();
  // The talk shows the same call in the card with the news.
  if (!ringing || path === "/") return null;
  const { person, stage, left, code } = ringing;
  const text = {
    countdown: L(`Calling ${person} in ${left}`, `${left} நொடியில் ${person}`),
    calling: L(`Calling ${person}`, `${person} அழைக்கப்படுகிறார்`),
    placed: L(`${person}'s phone is ringing`, `${person} போன் ஒலிக்கிறது`),
    failed: inLang(lang, ERROR[code ?? "server"]),
  }[stage];
  return (
    <aside
      className={"call-bar" + (stage === "failed" ? " bad" : "")}
      role={stage === "failed" ? "alert" : "status"}
    >
      {stage === "calling" ? (
        <LoaderCircle aria-hidden size={18} className="spin" />
      ) : (
        <Phone aria-hidden size={18} />
      )}
      <span>{text}</span>
      {stage === "countdown" ? (
        <button className="btn small" onClick={endCall}>
          {L("Stop", "நிறுத்து")}
        </button>
      ) : (
        <button
          className="btn icon quiet"
          aria-label={L("Close", "மூடு")}
          onClick={endCall}
        >
          <X aria-hidden size={16} />
        </button>
      )}
    </aside>
  );
}
