import { Check, CirclePlay, ExternalLink } from "lucide-react";
import { useState } from "react";
import { errorCode } from "../lib/case";
import { PRACTICE, TEN } from "../lib/portals";
import { TRIALS } from "../lib/trials";
import { ERROR } from "../lib/words";
import { useWorkspace } from "../lib/workspace";
import { Info } from "./Info";
import { inLang } from "../lib/lang";

/** Ten applications to practise from the papers to the application number. */
export function Practice() {
  const { L, lang, ai, catalogue, applications, post, ...w } = useWorkspace();
  const readsSample = ai === "live" && w.settings.readPapers;
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  async function start(id: string, work: () => Promise<unknown>) {
    setBusy(id);
    setError(null);
    try {
      await work();
    } catch (e) {
      setError(errorCode(e));
    } finally {
      setBusy(null);
    }
  }
  const trial = (id: string) =>
    start(id, async () => {
      if (!(await w.startTrial(id))) return;
      const { name } = TRIALS[id].details;
      post({
        who: "ai",
        text: L(
          `This is ${name}, an invented customer. Press the button below when it appears, and I fill the practice portal. You type the OTP or CAPTCHA and tick the declaration.`,
          `இவர் ${name}, கற்பனை வாடிக்கையாளர். கீழே பொத்தான் வந்ததும் அழுத்தவும்; பயிற்சி போர்டலை நிரப்புவேன். OTP அல்லது CAPTCHA எழுதி, உறுதிமொழியில் டிக் செய்வது நீங்கள்.`,
        ),
      });
    });
  /** The same papers as photos, with a wrong date among them, for AI to read and compare. */
  const sample = () =>
    start("sample", async () => {
      const { sampleCase } = await import("../lib/samples");
      const files = await sampleCase(readsSample);
      if (!(await w.startSample())) return;
      post({
        who: "ai",
        text: L(
          "This is a sample. The next message shows what an operator might say.",
          "இது ஒரு மாதிரி. ஒரு ஆபரேட்டர் எப்படிச் சொல்வார் என்பதை அடுத்த செய்தி காட்டுகிறது.",
        ),
      });
      await w.take(
        files,
        L(
          "Income certificate. Father gets a salary, no land, no business.",
          "வருமானச் சான்றிதழ். அப்பா சம்பளம் வாங்குறார், நிலம் இல்லை, தொழில் இல்லை.",
        ),
      );
    });
  const done = (id: string) =>
    applications.some((a) => a.trial && a.service === id && a.number);
  const finished = TEN.filter(done).length;
  return (
    <section className="area">
      <h2>
        {L("Practise 10 applications", "10 விண்ணப்பங்களைப் பயிற்சி செய்")}
        <span>{L(`${finished} of 10 done`, `10-இல் ${finished} முடிந்தது`)}</span>
        <Info>
          {L(
            "Invented customers, papers and portals. Nothing you enter there is sent anywhere.",
            "வாடிக்கையாளர், ஆவணம், போர்டல் எல்லாம் கற்பனை. அங்கு எழுதுவது எங்கும் அனுப்பப்படாது.",
          )}
        </Info>
      </h2>
      <p className="practice-help">
        {L(
          "Try New PAN first. The extension fills the practice portal without an AI key.",
          "முதலில் புதிய பான் அட்டையை முயற்சிக்கவும். AI விசையின்றி நீட்டிப்பு பயிற்சிப் படிவத்தை நிரப்பும்.",
        )}
      </p>
      {error && (
        <p className="error" role="alert">
          {inLang(lang, ERROR[error])}
        </p>
      )}
      <ul className="practice">
        {TEN.map((id) => {
          const s = catalogue.find((x) => x.id === id);
          if (!s) return null;
          return (
            <li key={id}>
              <button
                className={done(id) ? "done" : ""}
                disabled={busy !== null}
                onClick={() => void trial(id)}
              >
                <span className="mark">
                  {done(id) ? (
                    <Check aria-hidden size={17} />
                  ) : (
                    <CirclePlay aria-hidden size={17} />
                  )}
                </span>
                <span className="two-line">
                  <strong>{L(s.label_en, s.label_ta)}</strong>
                  <span>
                    {busy === id
                      ? L("Preparing the papers…", "ஆவணங்கள் தயாராகின்றன…")
                      : TRIALS[id].details.name}
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      <details className="answer panel more-practice">
        <summary>{L("More to try", "மேலும் முயற்சிக்க")}</summary>
        <ul className="portals">
          <li>
            <button disabled={busy !== null} onClick={() => void sample()}>
              <span className="two-line">
                <strong>
                  {L(
                    "Sample case: photos of papers with one wrong date",
                    "மாதிரிப் பணி: ஒரு தவறான தேதியுடன் ஆவணப் படங்கள்",
                  )}
                </strong>
                <span>
                  {readsSample
                    ? L(
                        "Read invented papers with Sarvam AI",
                        "Sarvam AI மூலம் கற்பனை ஆவணங்களைப் படி",
                      )
                    : L(
                        "Manual review · Enable AI reading to extract and compare dates",
                        "கைமுறைச் சரிபார்ப்பு · தேதிகளைப் படித்து ஒப்பிட AI வாசிப்பை இயக்கவும்",
                      )}
                </span>
              </span>
              <CirclePlay aria-hidden size={16} />
            </button>
          </li>
          {PRACTICE.map((p) => (
            <li key={p.to}>
              <a href={p.to} target="_blank" rel="noopener">
                {inLang(lang, p)}
                <ExternalLink aria-hidden size={16} />
              </a>
            </li>
          ))}
        </ul>
      </details>
    </section>
  );
}
