import { useCallback, useEffect, useState } from "react";
import { api } from "../../lib/api";
import { fontsReady, letterPages } from "../../lib/cards";
import { errorCode } from "../../lib/case";
import type { Customer } from "../../lib/details";
import { encode } from "../../lib/image";
import {
  chatLetter,
  filled,
  LETTERS,
  missingLetter,
  transferLetter,
} from "../../lib/letters";
import { canvasPdf } from "../../lib/pdf";
import { detailsIn, forAi } from "../../lib/chatDetails";
import { withoutCustomers } from "../../lib/customers";
import { useFeed, useInChat } from "../../lib/toolFeed";
import type { Lang } from "../../lib/types";
import { useWorkspace } from "../../lib/workspace";
import { CustomerPick, useMaker } from "./shared";
import { LangSelect } from "../../components/LangSelect";
import { inLang } from "../../lib/lang";
import { useList } from "../../lib/useWords";

/** "write a letter to change my address at the bank" says more than "write a letter". */
const TOPIC =
  /\b(please|write|draft|make|a|an|the|letter|me|for|to|about)\b|கடிதம்|எழுது\S*|வேண்டும்|வேணும்|ஒரு/gi;

export function LetterTool() {
  return useInChat() ? <ChatLetter /> : <ManualLetter />;
}

async function pageFor(words: string, preview: boolean) {
  await fontsReady();
  const pages = letterPages(words);
  return [
    {
      blob: await canvasPdf(pages),
      look: preview ? await encode(pages[0], "image/png") : undefined,
      name: "letter.pdf",
      print: true,
      reviewed: !preview,
    },
  ];
}

function ChatLetter() {
  const { L, lang, ai, customers } = useWorkspace();
  const { values } = useFeed();
  const { busy, make, reset, view } = useMaker();
  const [draft, setDraft] = useState<{ key: string; text: string } | null>(
    null,
  );
  const tc = transferLetter(values.topic);
  const topic = tc
    ? "School transfer certificate request"
    : withoutCustomers(forAi(detailsIn(values.topic ?? "", []).rest), customers)
        .trim()
        .slice(0, 400);
  const key = lang + ":" + topic;
  useEffect(() => {
    if (topic.length < 3 || ai !== "live") return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      void api
        .letter(topic, lang, tc ? "school-transfer" : "body", controller.signal)
        .then(({ text }) => {
          if (!controller.signal.aborted) setDraft({ key, text });
        })
        .catch(() => {
          if (!controller.signal.aborted) setDraft({ key, text: "" });
        });
    }, 80);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [ai, key, lang, tc, topic]);
  const writing = ai === "live" && topic.length >= 3 && draft?.key !== key;
  const authored = draft?.key === key ? draft.text : "";
  const text = values.topic ? chatLetter(values, lang, authored) : "";
  useEffect(reset, [text]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!text) return null;
  const missing = missingLetter(values);
  return (
    <div className="letter-review">
      <div className="letter-review-label">
        <strong>{L("Review letter draft", "கடித வரைவைச் சரிபார்")}</strong>
        <span role="status">
          {writing
            ? L("Drafting with Sarvam…", "Sarvam மூலம் வரைவு எழுதப்படுகிறது…")
            : authored
              ? L("Sarvam draft", "Sarvam வரைவு")
              : L("Template draft", "மாதிரி வரைவு")}
        </span>
      </div>
      <div className="letter-draft" lang={lang}>
        {text}
      </div>
      {missing ? (
        <p className="hint">
          {L(
            "Reply in chat, or say “skip” to leave it blank.",
            "அரட்டையில் பதிலளிக்கவும். காலியாக விட “தவிர்” என்று சொல்லவும்.",
          )}
        </p>
      ) : (
        <button
          className="btn main"
          disabled={busy || writing}
          onClick={() => void make(() => pageFor(text, false))}
        >
          {L("Prepare letter PDF", "கடித PDF-ஐத் தயாரி")}
        </button>
      )}
      {view}
    </div>
  );
}

/** A letter the customer signs. AI may draft it, but it never learns who the customer is. */
function ManualLetter() {
  const { L, lang, ai, customers } = useWorkspace();
  const { about: asked } = useFeed();
  const { busy, make, reset, view, setError } = useMaker();
  const [kind, setKind] = useState(LETTERS[0].id);
  const [tongue, setTongue] = useState<Lang>(lang);
  const [about, setAbout] = useState(
    asked.replace(TOPIC, " ").trim().length > 5 ? asked : "",
  );
  const [draft, setDraft] = useState<string | null>(null);
  const [person, setPerson] = useState<Customer | null>(null);
  const [writing, setWriting] = useState(false);
  useList(tongue);
  const body =
    draft ?? inLang(tongue, LETTERS.find((l) => l.id === kind)!.body);
  const [text, setText] = useState(() => filled(body, null, lang));
  useEffect(() => {
    setText(filled(body, person, tongue));
  }, [body, person, tongue]);
  useEffect(reset, [text]); // eslint-disable-line react-hooks/exhaustive-deps
  const fill = useCallback((c: Customer) => setPerson(c), []);
  async function write() {
    setWriting(true);
    setError(null);
    try {
      setDraft(
        (
          await api.letter(
            withoutCustomers(forAi(detailsIn(about, []).rest), customers),
            tongue,
          )
        ).text,
      );
    } catch (e) {
      setError(errorCode(e));
    } finally {
      setWriting(false);
    }
  }
  return (
    <>
      <CustomerPick onPick={fill} />
      <div className="fields">
        <label>
          {L("Letter", "கடிதம்")}
          <select
            value={draft === null ? kind : ""}
            onChange={(e) => {
              setDraft(null);
              setKind(e.target.value);
            }}
          >
            {draft !== null && (
              <option value="">{L("Written by AI", "AI எழுதியது")}</option>
            )}
            {LETTERS.map((l) => (
              <option key={l.id} value={l.id}>
                {inLang(lang, l)}
              </option>
            ))}
          </select>
        </label>
        <label>
          {L("Language", "மொழி")}
          <LangSelect
            value={tongue}
            onChange={(next) => {
              setDraft(null);
              setTongue(next);
            }}
          />
        </label>
      </div>
      {ai === "live" && (
        <form
          className="key-form"
          onSubmit={(e) => {
            e.preventDefault();
            void write();
          }}
        >
          <label>
            {L("Or say what it is about", "அல்லது எதைப் பற்றி என்று சொல்லவும்")}
            <input
              maxLength={400}
              value={about}
              onChange={(e) => setAbout(e.target.value)}
            />
          </label>
          <button className="btn" disabled={about.trim().length < 6 || writing}>
            {writing
              ? L("Writing…", "எழுதுகிறது…")
              : L("Draft with AI", "AI எழுதட்டும்")}
          </button>
        </form>
      )}
      <textarea
        className="letter"
        lang={tongue}
        rows={16}
        maxLength={5000}
        aria-label={L("Text of the letter", "கடிதத்தின் உரை")}
        value={text}
        onChange={(e) => setText(e.target.value)}
      />
      <button
        className="btn main"
        disabled={!text.trim() || busy}
        onClick={() => void make(() => pageFor(text, true))}
      >
        {L("Make the page", "பக்கத்தைத் தயாரி")}
      </button>
      {view}
    </>
  );
}
