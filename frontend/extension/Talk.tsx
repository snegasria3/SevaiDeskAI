import {
  Check,
  CircleStop,
  LoaderCircle,
  MessageCircle,
  PhoneMissed,
  RefreshCw,
} from "lucide-react";
import { useEffect, useRef, type ReactNode } from "react";
import { InfoBox } from "../src/components/InfoBox";
import { statusMessage, whatsAppLink } from "../src/lib/applications";
import { mobileOf } from "../src/lib/calls";
import { detailName } from "../src/lib/details";
import { inLang } from "../src/lib/lang";
import { rowValue, type Row } from "./matching";
import { YourTurn } from "./Turn";
import type { Desk } from "./useDesk";

const BUSY = {
  looking: ["Looking at the form", "படிவத்தைப் பார்க்கிறது"],
  matching: ["Matching the boxes", "கட்டங்களைப் பொருத்துகிறது"],
  filling: ["Filling", "நிரப்புகிறது"],
  checking: ["Checking", "சரிபார்க்கிறது"],
  moving: ["Going to the next page", "அடுத்த பக்கம் செல்கிறது"],
  waiting: ["Waiting for you", "உங்களுக்காகக் காத்திருக்கிறது"],
} as const;

const Says = ({ children, bad }: { children: ReactNode; bad?: boolean }) => (
  <div
    className={"bubble" + (bad ? " bad" : "")}
    role={bad ? "alert" : "status"}
  >
    {children}
  </div>
);

/** The talk with the agent. The newest question stands at its end. */
export function Talk({ d }: { d: Desk }) {
  const end = useRef<HTMLDivElement>(null);
  const { talk, busy, wanted, money, result } = d;
  useEffect(() => {
    end.current?.scrollIntoView({ block: "end" });
  }, [talk, busy, wanted?.box.id, money, result]);
  return (
    <div className="talk">
      {talk.map((m, i) => (
        <p
          key={m.id}
          className={"bubble " + (m.mine ? "mine" : m.tone)}
          role={m.tone && i === talk.length - 1 ? "alert" : undefined}
        >
          {inLang(d.lang, m.text)}
        </p>
      ))}
      <Now d={d} />
      <div ref={end} />
    </div>
  );
}

/** What the agent does, asks or offers at this moment. One thing at a time. */
function Now({ d }: { d: Desk }) {
  const { L, busy, page, result, rows, person } = d;
  if (d.leave)
    return (
      <Says>
        <h2>{L("Allow this site?", "இந்தத் தளத்தை அனுமதிக்கவா?")}</h2>
        <p>{new URL(d.leave.replace("/*", "")).hostname}</p>
        <button className="btn main wide" onClick={() => void d.allow()}>
          {L("Allow", "அனுமதி")}
        </button>
      </Says>
    );
  const active = busy && busy !== "waiting";
  if (active || d.asking)
    return (
      <Says>
        <div className="working">
          <LoaderCircle aria-hidden size={18} className="spin" />
          <span className="grow">
            {active
              ? L(BUSY[busy][0], BUSY[busy][1])
              : L("Working on it", "செய்கிறேன்")}
          </span>
          {active && (
            <button className="btn small" onClick={d.stop}>
              <CircleStop aria-hidden size={15} />
              {L("Stop", "நிறுத்து")}
            </button>
          )}
        </div>
      </Says>
    );
  if (d.money) return <MoneyQuestion d={d} />;
  if (d.news) return <TellCustomer d={d} />;
  if (!person)
    return <Says>{L("Who is at the counter?", "யாருக்கு விண்ணப்பம்?")}</Says>;
  const boxes = rows.filter((r) => r.state !== "yours");
  const filled = rows.filter((r) => r.state === "filled").length;
  const known = boxes.filter((r) => rowValue(r, person)).length;
  const first = person.fields.name?.split(" ")[0] ?? "";
  if (result)
    return (
      <>
        {boxes.length > 0 && (
          <div className="so-far">
            <progress
              value={filled}
              max={boxes.length}
              aria-label={L("Filled", "நிரம்பியவை")}
            />
            <span className="grow">
              {L(
                `${filled} of ${boxes.length} boxes filled and checked`,
                `${boxes.length} கட்டங்களில் ${filled} நிரப்பிச் சரிபார்த்தேன்`,
              )}
            </span>
            <button
              className="plain"
              aria-label={L("Fill again", "மீண்டும் நிரப்பு")}
              title={L("Fill again", "மீண்டும் நிரப்பு")}
              onClick={() => void d.fillAll()}
            >
              <RefreshCw aria-hidden size={15} />
            </button>
          </div>
        )}
        {result.stop === "stuck" && (
          <Says bad>
            {L("The portal did not go on.", "போர்டல் அடுத்த பக்கம் செல்லவில்லை.")}
            {page?.problems.map((p) => (
              <span key={p} className="quote">
                {p}
              </span>
            ))}
          </Says>
        )}
        {d.wanted ? <Question d={d} r={d.wanted} /> : <YourTurn d={d} />}
        {result.stop === "done" && <Ways d={d} />}
      </>
    );
  if (!boxes.length) return <Ways d={d} />;
  return (
    <Says>
      <h2>{page?.title}</h2>
      <p>
        {L(
          `I have ${known} of ${boxes.length} details for ${first}.`,
          `${first}: ${boxes.length} விவரங்களில் ${known} உள்ளன.`,
        )}
      </p>
      <button className="btn main wide" onClick={() => void d.fillAll()}>
        {L("Fill this form", "இந்தப் படிவத்தை நிரப்பு")}
      </button>
    </Says>
  );
}

/** No form is open. Recorded jobs know the way to one. */
function Ways({ d }: { d: Desk }) {
  const { L, person, jobs } = d;
  return (
    <Says>
      {d.result
        ? L(
            "Finished. Open the next form, or choose another customer.",
            "முடிந்தது. அடுத்த படிவத்தைத் திறக்கவும், அல்லது வேறு வாடிக்கையாளரைத் தேர்வு செய்யவும்.",
          )
        : L(
            "Open the application on the portal.",
            "போர்டலில் விண்ணப்பத்தைத் திறக்கவும்.",
          )}
      {jobs.length > 0 && (
        <div className="chips">
          {jobs.slice(0, 3).map((j) => (
            <button
              key={j.id}
              className="btn small"
              onClick={() => void d.start(j, [person!.id], false)}
            >
              {j.name}
            </button>
          ))}
        </div>
      )}
    </Says>
  );
}

/** One box that cannot be filled without the operator, as a question. */
function Question({ d, r }: { d: Desk; r: Row }) {
  const { L, person } = d;
  const name = r.box.mark.label || r.box.mark.hint;
  const value = rowValue(r, person);
  const again = () => void d.setRow(r.box.id, {});
  if (r.unsure)
    return (
      <Says>
        {L(`Is this right for “${name}”?`, `“${name}”: இது சரியா?`)}
        <div className="chips">
          <button className="btn main small" onClick={again}>
            <Check aria-hidden size={15} />
            {value || detailName(r.key ?? "", d.lang)}
          </button>
        </div>
      </Says>
    );
  if (r.box.type === "file")
    return (
      <Says>
        {r.state === "too_big"
          ? L(
              `The file for “${name}” cannot meet the portal's limit.`,
              `“${name}”: கோப்பு போர்டலின் அளவுக்குப் பொருந்தாது.`,
            )
          : L(`I need the file for “${name}”.`, `“${name}” கோப்பு தேவை.`)}
        <div className="chips">
          <button className="btn small" onClick={() => void d.openApp()}>
            {L("Add the file", "கோப்பைச் சேர்")}
          </button>
        </div>
      </Says>
    );
  if (r.state === "changed")
    return (
      <Says>
        {r.box.options.length && value
          ? L(
              `Select “${value}” for “${name}” on the portal, then check the selection.`,
              `போர்டலில் “${name}” என்பதற்கு “${value}” என்பதைத் தேர்ந்தெடுத்து, தேர்வைச் சரிபார்க்கவும்.`,
            )
          : L(
              `The portal shows something else in “${name}”.`,
              `“${name}” கட்டத்தில் போர்டல் வேறு மதிப்பைக் காட்டுகிறது.`,
            )}
        <div className="chips">
          {r.box.options.length && value ? (
            <>
              <button
                className="btn small"
                onClick={() => void d.showBox(r.box.id)}
              >
                {L("Show on portal", "போர்டலில் காட்டு")}
              </button>
              <button
                className="btn main small"
                onClick={() => void d.checkSelection(r)}
              >
                {L("Check selection", "தேர்வைச் சரிபார்")}
              </button>
            </>
          ) : (
            <button className="btn small" onClick={again}>
              {L("Write it again", "மீண்டும் எழுது")}
            </button>
          )}
        </div>
      </Says>
    );
  const near = d.closeTo(r);
  const rest = r.box.options.filter((o) => !near.includes(o));
  return (
    <Says>
      <button className="where" onClick={() => void d.showBox(r.box.id)}>
        {r.box.options.length
          ? L(
              `What shall I choose for “${name}”?`,
              `“${name}” பட்டியலில் எதைத் தேர்வு செய்ய வேண்டும்?`,
            )
          : L(
              `What shall I write for “${name}”?`,
              `“${name}” கட்டத்தில் என்ன எழுத வேண்டும்?`,
            )}
      </button>
      {r.state === "no_option" && value && (
        <p className="hint">
          {L(
            `The portal's list does not have “${value}”.`,
            `போர்டலின் பட்டியலில் “${value}” இல்லை.`,
          )}
        </p>
      )}
      {r.box.options.length > 0 && (
        <div className="chips">
          {near.map((o) => (
            <button
              key={o}
              className="btn small"
              onClick={() => void d.answerBox(r, o)}
            >
              {o}
            </button>
          ))}
          {rest.length > 0 && (
            <select
              aria-label={name}
              value=""
              onChange={(e) => void d.answerBox(r, e.target.value)}
            >
              <option value="">{L("More", "மேலும்")}</option>
              {rest.map((o) => (
                <option key={o}>{o}</option>
              ))}
            </select>
          )}
        </div>
      )}
    </Says>
  );
}

/** After the portal took the form: what was paid, and how much of it is the official fee. */
function MoneyQuestion({ d }: { d: Desk }) {
  const { L } = d;
  const { paid, last, official } = d.money!;
  const first = paid === undefined;
  const offers = [
    ...new Set(first ? [last?.paid] : [...official, last?.fee, 0]),
  ].filter((n) => n != null && (first ? n > 0 : n <= paid!)) as number[];
  return (
    <Says>
      {first
        ? L(
            "How much did the customer pay in all?",
            "வாடிக்கையாளர் மொத்தம் எவ்வளவு கொடுத்தார்?",
          )
        : L("How much of it is the official fee?", "அதில் அரசுக் கட்டணம் எவ்வளவு?")}
      <div className="chips">
        {offers.map((n) => (
          <button key={n} className="btn small" onClick={() => void d.pay(n)}>
            ₹{n}
          </button>
        ))}
        {first && (
          <button
            className="btn small"
            onClick={() =>
              void d.pay(null, { en: "Not paid yet", ta: "இன்னும் தரவில்லை" })
            }
          >
            {L("Not paid yet", "இன்னும் தரவில்லை")}
          </button>
        )}
      </div>
    </Says>
  );
}

/** The message goes out from the operator's own WhatsApp, and a missed call from their phone. */
function TellCustomer({ d }: { d: Desk }) {
  const { L, link } = d;
  const { person, mobile, title, number, status, trial } = d.news!;
  const { centre = "", phone = "" } = link!.operator;
  const { lang } = d;
  // An invented number may belong to somebody, so practice goes to the operator.
  const to = mobileOf(trial ? phone : mobile);
  const text = statusMessage(
    {
      label_en: title.en,
      label_ta: title.ta,
      number,
      status,
      sent: d.news!.submittedAt,
    },
    centre,
    lang,
    phone,
  );
  const first = person.split(" ")[0];
  return (
    <Says>
      {L(`Shall we tell ${first}?`, `${first} அவர்களிடம் சொல்லலாமா?`)}
      {!trial && to && (
        <strong className="num">{to.replace(/(\d{5})/, "$1 ")}</strong>
      )}
      <p className="message-preview" lang={lang}>
        {text}
      </p>
      <div className="chips">
        <a
          className="btn main small"
          href={whatsAppLink(text, to)}
          target="_blank"
          rel="noopener noreferrer"
        >
          <MessageCircle aria-hidden size={15} />
          WhatsApp
        </a>
        {!trial && to && (
          <a className="btn small" href={`tel:+91${to}`}>
            <PhoneMissed aria-hidden size={15} />
            {L("Missed call", "மிஸ்டு கால்")}
          </a>
        )}
        <button className="btn small" onClick={d.dropNews}>
          {L("Done", "முடிந்தது")}
        </button>
        <InfoBox label={L("More information", "மேலும் விவரம்")}>
          {trial
            ? L(
                "The customer is invented, so the message opens for your own number. You press send.",
                "இவர் கற்பனை வாடிக்கையாளர். எனவே செய்தி உங்கள் எண்ணுக்கே திறக்கும். அனுப்புவது நீங்கள்.",
              )
            : L(
                "WhatsApp opens with the message ready. You press send. For a missed call, ring once from your phone and cut. The message says the rest.",
                "WhatsApp-இல் செய்தி தயாராகத் திறக்கும். அனுப்புவது நீங்கள். மிஸ்டு கால் கொடுக்க, உங்கள் போனில் ஒருமுறை அழைத்துத் துண்டிக்கவும். மற்றதைச் செய்தி சொல்லும்.",
              )}
        </InfoBox>
      </div>
    </Says>
  );
}
