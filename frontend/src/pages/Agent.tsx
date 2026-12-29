import { ClipboardList } from "lucide-react";
import { useEffect } from "react";
import { CasePanel } from "../components/CasePanel";
import { Composer } from "../components/Composer";
import { DropArea } from "../components/DropArea";
import { Link } from "../components/Link";
import { ServiceChips } from "../components/ServiceChips";
import { Start } from "../components/Start";
import { Thread } from "../components/Thread";
import { isListed } from "../lib/nextStep";
import { useRequests } from "../lib/useRequests";
import { ERROR } from "../lib/words";
import { useWorkspace } from "../lib/workspace";
import { inLang } from "../lib/lang";

/** The agent: a conversation and nothing else. The form is a separate page at the end. */
export function Agent() {
  const { L, lang, ai, job, thinking, messages, evaluation, setTalk, openJob } =
    useWorkspace();
  // Leaving the page ends the talk, so nothing is recorded on the way back.
  useEffect(() => () => setTalk(false), [setTalk]);
  const { send, begin, busy, found, people, startFor, which, settle } =
    useRequests();
  const { service, docs } = job;
  const beside = service && service.requirements.length > 0;

  const composer = (
    <>
      <Composer
        busy={busy || thinking}
        onSend={(t, f) => void send(t, f)}
        placeholder={L("Type, speak or add papers", "எழுதவும், பேசவும்…")}
      />
      {ai !== "live" && !openJob && (
        <p className="hint ai-state">
          {ai === "budget"
            ? inLang(lang, ERROR.ai_budget)
            : L("AI is off.", "AI நிறுத்தத்தில் உள்ளது.")}{" "}
          <Link to="/settings">{L("Add your API key", "API விசையைச் சேர்")}</Link>
        </p>
      )}
    </>
  );

  if (!service && !docs.length && !messages.length)
    return <Start composer={composer} onJob={(tool) => begin({ tool })} />;

  return (
    <DropArea className={"chat" + (beside ? " beside" : "")}>
      <header className="top">
        <h1>
          {service
            ? L(service.label_en, service.label_ta)
            : L("Agent", "முகவர்")}
        </h1>
        {job.trial && <span className="tag">{L("Practice", "பயிற்சி")}</span>}
        {service?.window_status === "closed" && (
          <span className="tag">
            {L("Applications closed", "விண்ணப்பம் முடிந்தது")}
          </span>
        )}
        {evaluation && evaluation.total > 0 && (
          <div className="top-actions">
            <Link
              to="/prepare"
              className="btn progress"
              label={
                isListed(job)
                  ? L(
                      `Open the form, ${evaluation.done} of ${evaluation.total} ready`,
                      `படிவத்தைத் திற, ${evaluation.total}-இல் ${evaluation.done} தயார்`,
                    )
                  : undefined
              }
            >
              <ClipboardList aria-hidden size={16} />
              {/* The papers depend on the answers, so nothing is counted before them. */}
              {isListed(job)
                ? L(
                    `${evaluation.done} of ${evaluation.total} ready`,
                    `${evaluation.total}-இல் ${evaluation.done} தயார்`,
                  )
                : L("Open the form", "படிவத்தைத் திற")}
            </Link>
          </div>
        )}
      </header>
      <Thread>
        {people && (
          <div className="next">
            <p className="say ai">{L("Which customer?", "எந்த வாடிக்கையாளர்?")}</p>
            <div className="replies">
              {people.list.map((c) => (
                <button
                  key={c.id}
                  className="btn"
                  onClick={() => void startFor(c, people.service, people.said)}
                >
                  {c.fields.name}
                  {c.fields.mobile && ` ··${c.fields.mobile.slice(-4)}`}
                </button>
              ))}
            </div>
          </div>
        )}
        {which && (
          <div className="next">
            <p className="say ai">{L("Which application?", "எந்த விண்ணப்பம்?")}</p>
            <div className="replies">
              {which.list.map((a) => (
                <button
                  key={a.id}
                  className="btn"
                  onClick={() => void settle(a, which.status)}
                >
                  {a.person}: {L(a.label_en, a.label_ta)}
                </button>
              ))}
            </div>
          </div>
        )}
        {found &&
          (found.length ? (
            <div className="next">
              <p className="say ai">
                {L("Which one do you mean?", "இவற்றில் எது?")}
              </p>
              <ServiceChips services={found} />
            </div>
          ) : (
            <p className="say ai">
              {L("I could not find that service. ", "அந்தச் சேவை கிடைக்கவில்லை. ")}
              <Link to="/services/official">
                {L("Search the official list", "அதிகாரப்பூர்வ பட்டியலில் தேடு")}
              </Link>
            </p>
          ))}
      </Thread>
      {beside && <CasePanel service={service} />}
      <div className="chat-foot">{composer}</div>
    </DropArea>
  );
}
