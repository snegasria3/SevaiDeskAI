import { useCallback, useEffect, useState } from "react";
import { api } from "../../lib/api";
import { fontsReady, letterPages } from "../../lib/cards";
import { errorCode } from "../../lib/case";
import type { Customer } from "../../lib/details";
import { encode } from "../../lib/image";
import { filled, LETTERS } from "../../lib/letters";
import { canvasPdf } from "../../lib/pdf";
import { forAi } from "../../lib/chatDetails";
import { useFeed } from "../../lib/toolFeed";
import type { Lang } from "../../lib/types";
import { useWorkspace } from "../../lib/workspace";
import { CustomerPick, useMaker } from "./shared";
import { LangSelect } from "../../components/LangSelect";
import { inLang } from "../../lib/lang";
import { useList } from "../../lib/useWords";

/** "write a letter to change my address at the bank" says more than "write a letter". */
const TOPIC =
  /\b(please|write|draft|make|a|an|the|letter|me|for|to|about)\b|கடிதம்|எழுது\S*|வேண்டும்|வேணும்|ஒரு/gi;

/** A letter the customer signs. AI may draft it, but it never learns who the customer is. */
export function LetterTool() {
  const { L, lang, ai } = useWorkspace();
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
      setDraft((await api.letter(forAi(about), tongue)).text);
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
        onClick={() =>
          void make(async () => {
            await fontsReady();
            const pages = letterPages(text);
            return [
              {
                blob: await canvasPdf(pages),
                look: await encode(pages[0], "image/png"),
                name: "letter.pdf",
                print: true,
              },
            ];
          })
        }
      >
        {L("Make the page", "பக்கத்தைத் தயாரி")}
      </button>
      {view}
    </>
  );
}
