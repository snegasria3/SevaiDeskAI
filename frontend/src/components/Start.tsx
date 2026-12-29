import {
  ArrowRight,
  FileSearch,
  GraduationCap,
  ImagePlus,
  ListChecks,
  MonitorSmartphone,
} from "lucide-react";
import { useId, type ReactNode } from "react";
import type { ToolName } from "../lib/api";
import {
  APP_STATUS,
  dayOf,
  daySums,
  tone,
  waitsForYou,
} from "../lib/applications";
import { inLang } from "../lib/lang";
import { useWorkspace } from "../lib/workspace";
import { TOOL_LIST } from "../pages/tools/toolList";
import { DropArea } from "./DropArea";
import { ANY_FILE } from "./FilePick";
import { Kolam } from "./Kolam";
import { Link } from "./Link";
import { ServiceChips } from "./ServiceChips";

/** The photo and print jobs a counter gets most. */
const QUICK: ToolName[] = [
  "sheet",
  "newcard",
  "print",
  "compress",
  "cover",
  "letter",
];

/** The first screen of the day: ask, or press one of the usual things. */
export function Start({
  composer,
  onJob,
}: {
  composer: ReactNode;
  onJob: (tool: ToolName) => void;
}) {
  const { L, lang, attach } = useWorkspace();
  const picker = useId();
  return (
    <DropArea className="start">
      <div className="start-main">
        <div className="hello">
          <Kolam n={3} />
          <h1>{L("What can I help you do today?", "இன்று என்ன செய்ய வேண்டும்?")}</h1>
        </div>
        {composer}
        <div
          className="quick"
          role="group"
          aria-label={L("Start with", "தொடங்க")}
        >
          <Link to="/services">
            <ListChecks aria-hidden size={20} />
            {L("Start an application", "விண்ணப்பத்தைத் தொடங்கு")}
          </Link>
          <span className="pick-small">
            <input
              id={picker}
              className="file-input"
              type="file"
              accept={ANY_FILE}
              multiple
              onChange={(e) => {
                attach([...(e.target.files ?? [])]);
                e.target.value = "";
              }}
            />
            <label htmlFor={picker}>
              <FileSearch aria-hidden size={20} />
              {L("Check papers", "ஆவணங்களைச் சரிபார்")}
            </label>
          </span>
          <Link to="/fill">
            <MonitorSmartphone aria-hidden size={20} />
            {L("Fill a portal form", "போர்ட்டல் படிவம் நிரப்பு")}
          </Link>
          <Link to="/tools">
            <ImagePlus aria-hidden size={20} />
            {L("Photo or PDF job", "போட்டோ, PDF வேலை")}
          </Link>
        </div>
        <section className="usual">
          <h2>
            {L("Common applications", "அடிக்கடி வரும் விண்ணப்பங்கள்")}
            <Link to="/services">{L("All services", "எல்லா சேவைகளும்")}</Link>
          </h2>
          <ServiceChips grid />
        </section>
        <section className="usual">
          <h2>
            {L("Photo and print", "போட்டோ, அச்சு")}
            <Link to="/tools">{L("All jobs", "எல்லா வேலைகளும்")}</Link>
          </h2>
          <div className="replies grid jobs">
            {QUICK.map((id) => {
              const t = TOOL_LIST.find((x) => x.id === id)!;
              return (
                <button key={id} className="btn" onClick={() => onJob(id)}>
                  <t.icon aria-hidden size={18} />
                  {inLang(lang, t)}
                </button>
              );
            })}
          </div>
        </section>
        <p className="foot">
          {L("Not a government website.", "இது அரசு இணையதளம் அல்ல.")}
        </p>
      </div>
      <Day />
    </DropArea>
  );
}

/** What the day holds: counts, and the applications that wait for the operator. */
function Day() {
  const { L, lang, applications, openCase } = useWorkspace();
  const today = dayOf(Date.now());
  const sums = daySums(applications, today);
  const real = applications.filter((a) => !a.trial);
  const waiting = real.filter((a) => waitsForYou(a, today)).slice(0, 4);
  return (
    <aside className="day" aria-label={L("Today", "இன்று")}>
      <section>
        <h2>{L("Today", "இன்று")}</h2>
        <dl>
          <div>
            <dt>{L("To do", "செய்ய வேண்டியவை")}</dt>
            <dd>{sums.todo}</dd>
          </div>
          <div>
            <dt>{L("Submitted", "சமர்ப்பித்தவை")}</dt>
            <dd>{sums.sent}</dd>
          </div>
          <div>
            <dt>{L("Earned", "வருமானம்")}</dt>
            <dd>₹{sums.earned.toLocaleString("en-IN")}</dd>
          </div>
        </dl>
      </section>
      {waiting.length > 0 && (
        <section>
          <h2>{L("Waiting for you", "உங்களுக்காகக் காத்திருப்பவை")}</h2>
          <ul>
            {waiting.map((a) => (
              <li key={a.id}>
                <button
                  type="button"
                  disabled={a.gone}
                  onClick={() => void openCase(a.id)}
                >
                  <span className="two-line">
                    <strong>
                      {a.person || L("No name yet", "பெயர் இன்னும் இல்லை")}
                    </strong>
                    <span>{L(a.label_en, a.label_ta)}</span>
                  </span>
                  <span className={"tag" + tone(a.status)}>
                    {inLang(lang, APP_STATUS[a.status])}
                  </span>
                </button>
              </li>
            ))}
          </ul>
          <Link to="/customers">
            {L("All customers", "எல்லா வாடிக்கையாளர்களும்")}
          </Link>
        </section>
      )}
      {!real.length && (
        <Link to="/fill" className="next-now">
          <span>
            <GraduationCap aria-hidden size={16} />
            {L("New here?", "புதியவரா?")}
          </span>
          <strong>
            {L(
              "Practise 10 applications with invented customers.",
              "கற்பனை வாடிக்கையாளர்களுடன் 10 விண்ணப்பங்களைப் பயிற்சி செய்யவும்.",
            )}
          </strong>
          <ArrowRight aria-hidden size={17} />
        </Link>
      )}
    </aside>
  );
}
