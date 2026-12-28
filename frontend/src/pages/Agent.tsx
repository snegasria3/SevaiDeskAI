import { CirclePlay, ClipboardList } from "lucide-react";
import { useEffect, useState } from "react";
import { Composer } from "../components/Composer";
import { DropArea } from "../components/DropArea";
import { Link } from "../components/Link";
import { answersTo } from "../components/NextCard";
import { ServiceChips } from "../components/ServiceChips";
import { Thread } from "../components/Thread";
import { api } from "../lib/api";
import { errorCode } from "../lib/case";
import { detailsIn, forAi } from "../lib/chatDetails";
import { detailFor, detailName, PRIVATE_BOX } from "../lib/details";
import { missingDetails } from "../lib/formDetails";
import { nextStep, nextText } from "../lib/nextStep";
import type { ServiceSummary } from "../lib/types";
import { ERROR } from "../lib/words";
import { useWorkspace } from "../lib/workspace";

/** The agent: a conversation and nothing else. The form is a separate page at the end. */
export function Agent() {
  const {
    L,
    lang,
    ai,
    job,
    ask,
    take,
    post,
    thinking,
    messages,
    openService,
    openTool,
    setAnswer,
    chooseReading,
    chooseValue,
    saveDetails,
    person,
    evaluation,
    startTrial,
  } = useWorkspace();
  const [found, setFound] = useState<ServiceSummary[] | null>(null);
  const [busy, setBusy] = useState(false);
  const { service, docs } = job;
  useEffect(() => setFound(null), [service?.id]);

  /** Plain search, for when AI is off or did not answer. */
  async function search(text: string) {
    setBusy(true);
    try {
      const { services, tool } = await api.search(text);
      if (services.length === 1 && !tool) await openService(services[0].id);
      else if (tool && !services.length)
        openTool(tool.tool, tool.target_kb ?? null);
      else setFound(services);
    } catch (e) {
      post({ who: "problem", text: ERROR[errorCode(e)][lang] });
    } finally {
      setBusy(false);
    }
  }
  /** A typed answer to the question on the screen, such as "no" or one of two names. */
  function answered(text: string): boolean {
    const plain = (s: string) => s.toLowerCase().replace(/[.!\s]+$/, "");
    const next = nextStep(job, person);
    if (next?.type === "question") {
      const answer = answersTo(next.question, lang).find(
        (o) => plain(o.text) === plain(text),
      );
      if (!answer) return false;
      setAnswer(next.question.id, answer.value);
    } else if (next?.type === "difference") {
      const { conflict: c } = next;
      const n = c.items.findIndex((i) => plain(i.value) === plain(text));
      if (n < 0) return false;
      if (c.reason === "two_readings") chooseReading(c, n);
      else if (c.role === "applicant") chooseValue(c, n);
      else return false;
    } else return false;
    post({ who: "ai", text: nextText(next, lang) }, { who: "you", text });
    return true;
  }

  async function send(text: string, files: File[]) {
    setFound(null);
    if (!files.length && answered(text)) return;
    if (PRIVATE_BOX.test(text) && /\d{3,}/.test(text))
      return post({
        who: "problem",
        text: L(
          "Type passwords, OTP and CAPTCHA only on the portal. I did not send or keep that.",
          "கடவுச்சொல், OTP, CAPTCHA ஆகியவற்றைத் தளத்தில் மட்டும் எழுதவும். அதை நான் அனுப்பவோ வைத்திருக்கவோ இல்லை.",
        ),
      });
    // Details are taken out of the message here, so AI never gets them.
    const missing = service ? missingDetails(service, person.fields) : [];
    const { values, wrong, rest } = detailsIn(
      text,
      files.length ? [] : missing,
    );
    const got = Object.keys(values);
    if (got.length) saveDetails(values, false);
    const saved = [
      got.length &&
        L("Saved: ", "சேமித்தேன்: ") +
          got.map((k) => detailName(k, lang)).join(", ") +
          ".",
      ...wrong.map((w) => `${detailName(w.key!, lang)}: ${w.wrong![lang]}.`),
    ]
      .filter(Boolean)
      .join(" ");
    const tell = () => saved && post({ who: "ai", text: saved });
    const forModel = forAi(saved ? rest : text);
    if (files.length) {
      await take(files, text, forModel);
      return void tell();
    }
    const more =
      rest.split(/\s+/).filter(Boolean).length > 2 || /\?/.test(rest);
    if (saved && (!more || detailFor(rest))) {
      post({ who: "you", text });
      return void tell();
    }
    if (ai === "live") {
      if (await ask(forModel, [], text)) await search(forModel);
      return void tell();
    }
    post({ who: "you", text });
    tell();
    await search(forModel);
  }
  async function trial() {
    setBusy(true);
    try {
      if (await startTrial())
        post({
          who: "ai",
          text: L(
            "Meet Kavitha, an invented customer who wants a new PAN. Her papers are read, the photo is cut to size and the signature is trimmed. Press the button and I fill and upload everything on a practice portal. You type the CAPTCHA and tick the declaration.",
            "இவர் கவிதா, புதிய பான் கேட்கும் கற்பனை வாடிக்கையாளர். ஆவணங்களைப் படித்து, புகைப்படத்தையும் கையொப்பத்தையும் சரியான அளவில் தயார் செய்துவிட்டேன். பொத்தானை அழுத்தினால் பயிற்சி போர்டலில் எல்லாவற்றையும் நிரப்பிப் பதிவேற்றுவேன். CAPTCHA எழுதி உறுதிமொழியில் டிக் செய்வது மட்டும் நீங்கள்.",
          ),
        });
    } catch (e) {
      post({ who: "problem", text: ERROR[errorCode(e)][lang] });
    } finally {
      setBusy(false);
    }
  }
  async function sample() {
    setBusy(true);
    try {
      const { sampleCase } = await import("../lib/samples");
      const files = await sampleCase(ai === "live");
      if (!(await openService("income"))) return;
      setBusy(false);
      post({
        who: "ai",
        text: L(
          "This is a sample. The next message shows what an operator might say.",
          "இது ஒரு மாதிரி. ஒரு ஆபரேட்டர் எப்படிச் சொல்வார் என்பதை அடுத்த செய்தி காட்டுகிறது.",
        ),
      });
      await take(
        files,
        L(
          "Income certificate. Father gets a salary, no land, no business.",
          "வருமானச் சான்றிதழ். அப்பா சம்பளம் வாங்குறார், நிலம் இல்லை, தொழில் இல்லை.",
        ),
      );
    } catch (e) {
      post({ who: "problem", text: ERROR[errorCode(e)][lang] });
    } finally {
      setBusy(false);
    }
  }

  const composer = (
    <>
      <Composer
        busy={busy || thinking}
        onSend={(t, f) => void send(t, f)}
        placeholder={L("Type, speak or add papers", "எழுதவும், பேசவும்…")}
      />
      {ai !== "live" && (
        <p className="hint ai-state">
          {ai === "budget"
            ? ERROR.ai_budget[lang]
            : L("AI is off.", "AI நிறுத்தத்தில் உள்ளது.")}{" "}
          <Link to="/settings">{L("Add your API key", "API விசையைச் சேர்")}</Link>
        </p>
      )}
    </>
  );

  if (!service && !docs.length && !messages.length)
    return (
      <DropArea className="start">
        <h1>
          {L("What does the customer need?", "வாடிக்கையாளருக்கு என்ன வேண்டும்?")}
        </h1>
        {composer}
        <ServiceChips grid />
        <div className="start-more">
          <Link className="btn quiet" to="/services">
            {L("All services", "எல்லா சேவைகளும்")}
          </Link>
          <button
            className="btn quiet"
            disabled={busy}
            onClick={() => void trial()}
          >
            <CirclePlay aria-hidden size={17} />
            {L(
              "Try a PAN from start to end",
              "பான் மாதிரி, தொடக்கம் முதல் முடிவு வரை",
            )}
          </button>
          <button
            className="btn quiet"
            disabled={busy}
            onClick={() => void sample()}
          >
            <CirclePlay aria-hidden size={17} />
            {L("Try a sample case", "மாதிரிப் பணியை முயல்க")}
          </button>
        </div>
        <p className="foot">
          {L("Not a government website.", "இது அரசு இணையதளம் அல்ல.")}
        </p>
      </DropArea>
    );

  return (
    <DropArea className="chat">
      {service && (
        <header className="top">
          <h1>{L(service.label_en, service.label_ta)}</h1>
          {service.window_status === "closed" && (
            <span className="tag">
              {L("Applications closed", "விண்ணப்பம் முடிந்தது")}
            </span>
          )}
          {evaluation && evaluation.total > 0 && (
            <div className="top-actions">
              <Link
                to="/prepare"
                className="btn progress"
                label={L(
                  `Open the form, ${evaluation.done} of ${evaluation.total} ready`,
                  `படிவத்தைத் திற, ${evaluation.total}-இல் ${evaluation.done} தயார்`,
                )}
              >
                <ClipboardList aria-hidden size={16} />
                {L(
                  `${evaluation.done} of ${evaluation.total} ready`,
                  `${evaluation.total}-இல் ${evaluation.done} தயார்`,
                )}
              </Link>
            </div>
          )}
        </header>
      )}
      <Thread>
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
      <div className="chat-foot">{composer}</div>
    </DropArea>
  );
}
