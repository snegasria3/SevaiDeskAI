import { useState } from "react";
import { Link } from "../App";
import { Assistant } from "../components/Assistant";
import { AskBox } from "../components/Ask";
import { ServiceRow } from "../components/ServiceRow";
import { api } from "../lib/api";
import type { ServiceSummary } from "../lib/types";
import { errorCode, go, useWorkspace } from "../lib/workspace";
import { ERROR } from "../lib/words";
import { TOOL_LIST } from "./toolList";

const COMMON = [
  "income",
  "community",
  "nativity",
  "first-graduate",
  "old-age",
  "duplicate-sslc",
  "pan-new",
  "voter-registration",
];

export function Home() {
  const {
    L,
    lang,
    ai,
    catalogue,
    categories,
    ask,
    thinking,
    messages,
    openService,
    setToolTarget,
  } = useWorkspace();
  const [found, setFound] = useState<ServiceSummary[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function keywords(text: string) {
    setBusy(true);
    setError(null);
    try {
      const result = await api.search(text);
      if (result.services.length === 1 && !result.tool)
        await openService(result.services[0].id);
      else if (result.tool && !result.services.length) {
        setToolTarget(result.tool.target_kb ?? null);
        go("/tools/" + result.tool.tool);
      } else setFound(result.services);
    } catch (e) {
      setError(errorCode(e));
    } finally {
      setBusy(false);
    }
  }
  async function submit(text: string) {
    setFound(null);
    // If AI cannot answer, plain search still gives the operator a way forward.
    if (ai !== "live" || (await ask(text))) await keywords(text);
  }
  const common = COMMON.flatMap((id) => catalogue.filter((s) => s.id === id));
  return (
    <>
      <section className="hero">
        <h1>
          {L(
            "Which application are you preparing?",
            "எந்த விண்ணப்பத்திற்கு ஆவணங்கள் வேண்டும்?",
          )}
        </h1>
        <p className="lead">
          {L(
            "See the documents needed, check the customer's papers, and get files in the right size.",
            "தேவையான ஆவணங்களைப் பாருங்கள். வாடிக்கையாளரின் ஆவணங்களைச் சரிபார்த்து, சரியான அளவில் கோப்புகளைப் பெறுங்கள்.",
          )}
        </p>
        <AskBox
          busy={busy || thinking}
          onSubmit={(t) => void submit(t)}
          label={L("What do you need?", "என்ன வேண்டும்?")}
          placeholder={L("Income certificate", "வருமானச் சான்றிதழ் வேண்டும்")}
          submit={L("Find", "தேடு")}
        />
        {error && (
          <p className="error" role="alert">
            {ERROR[error][lang]}
          </p>
        )}
        {(messages.length > 0 || ai === "locked") && <Assistant />}
        {found && (
          <div className="results" role="status">
            {found.length ? (
              <>
                <p>{L("Which one do you mean?", "இவற்றில் எது?")}</p>
                <ul className="service-list">
                  {found.map((s) => (
                    <ServiceRow key={s.id} s={s} />
                  ))}
                </ul>
              </>
            ) : (
              <p>
                {L("Nothing matched. ", "பொருத்தமான சேவை இல்லை. ")}
                <Link to="/services">
                  {L("Browse all 50 services", "50 சேவைகளையும் பார்க்கவும்")}
                </Link>
              </p>
            )}
          </div>
        )}
      </section>

      <section aria-labelledby="common">
        <div className="section-head">
          <h2 id="common">{L("Often needed", "அடிக்கடி தேவைப்படுபவை")}</h2>
          <Link to="/services">{L("All services", "அனைத்து சேவைகள்")}</Link>
        </div>
        <ul className="service-list two">
          {common.map((s) => (
            <ServiceRow key={s.id} s={s} />
          ))}
        </ul>
      </section>

      <section aria-labelledby="quick">
        <div className="section-head">
          <h2 id="quick">
            {L("Photo and PDF tools", "போட்டோ மற்றும் PDF கருவிகள்")}
          </h2>
        </div>
        <ul className="tool-grid">
          {TOOL_LIST.map((t) => (
            <li key={t.id}>
              <Link to={"/tools/" + t.id}>
                <t.icon aria-hidden size={22} />
                <span>{t[lang]}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="areas">
        <div className="section-head">
          <h2 id="areas">{L("Browse by area", "பிரிவு வாரியாக")}</h2>
        </div>
        <ul className="areas">
          {categories.map((c) => (
            <li key={c.id}>
              <Link to={"/services/" + c.id}>{L(c.label_en, c.label_ta)}</Link>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
