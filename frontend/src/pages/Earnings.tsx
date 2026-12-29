import { ChevronLeft, ChevronRight, FileSpreadsheet } from "lucide-react";
import { useState } from "react";
import { DayBars } from "../components/DayBars";
import { Page } from "../components/Page";
import {
  dayOf,
  monthSums,
  owed,
  registerCsv,
  type Sums,
} from "../lib/applications";
import { download } from "../lib/export";
import { useMonth } from "../lib/useMonth";
import { useWorkspace } from "../lib/workspace";

const rupees = (n: number) => "₹" + n.toLocaleString("en-IN");

/** What the centre earned and how many applications it sent, by day and by month. */
export function Earnings() {
  const { L, lang, applications } = useWorkspace();
  const { month, move, isNow } = useMonth();
  const real = applications.filter((a) => !a.trial);
  const [practice, setPractice] = useState<boolean | null>(null);
  // Somebody who only practised sees that. Real work stands alone unless asked otherwise.
  const withPractice = practice ?? !real.length;
  const all = withPractice ? applications : real;
  const [what, setWhat] = useState<"earned" | "sent">("earned");
  const today = dayOf(Date.now());
  const m = monthSums(all, month);
  const now = m.days.find((d) => d.day === today);
  const waiting = owed(all);
  const title = new Date(month + "-15").toLocaleDateString(
    `${lang}-IN-u-nu-latn`,
    { month: "long", year: "numeric" },
  );
  const apps = (n: number) =>
    n === 1
      ? L("1 application", "1 விண்ணப்பம்")
      : L(`${n} applications`, `${n} விண்ணப்பங்கள்`);
  const block = (name: string, s: Sums) => (
    <div>
      <dt>{name}</dt>
      <dd>
        {rupees(s.earned)} <small>{apps(s.sent)}</small>
      </dd>
    </div>
  );
  return (
    <Page
      title={L("Earnings", "வருமானம்")}
      info={L(
        "Earned is what the customer paid less the official fee. The extension asks for both after each application. You can correct them on the Customers page.",
        "வாடிக்கையாளர் கொடுத்ததில் அரசுக் கட்டணம் போக மீதி உங்கள் வருமானம். ஒவ்வொரு விண்ணப்பத்திற்குப் பின்னும் நீட்டிப்பு இரண்டையும் கேட்கும். வாடிக்கையாளர் பக்கத்தில் திருத்தலாம்.",
      )}
      actions={
        <button
          className="btn"
          disabled={!all.length}
          title={L(
            "A sheet with names and amounts. It is not encrypted, so keep it safe.",
            "பெயர்களும் தொகைகளும் உள்ள தாள். மறையாக்கம் இல்லை, பாதுகாப்பாக வைக்கவும்.",
          )}
          onClick={() =>
            download(
              new Blob([registerCsv(all, lang)], { type: "text/csv" }),
              `sevaidesk-register-${today}.csv`,
            )
          }
        >
          <FileSpreadsheet aria-hidden size={16} />
          <span className="roomy">{L("Download", "பதிவிறக்கு")}</span>
        </button>
      }
    >
      <div className="toolbar">
        <div className="month">
          <button
            className="btn icon quiet"
            aria-label={L("Month before", "முந்தைய மாதம்")}
            onClick={() => move(-1)}
          >
            <ChevronLeft aria-hidden size={18} />
          </button>
          <h2>{title}</h2>
          <button
            className="btn icon quiet"
            aria-label={L("Month after", "அடுத்த மாதம்")}
            disabled={isNow}
            onClick={() => move(1)}
          >
            <ChevronRight aria-hidden size={18} />
          </button>
        </div>
        {applications.length > real.length && (
          <label className="check">
            <input
              type="checkbox"
              checked={withPractice}
              onChange={(e) => setPractice(e.target.checked)}
            />
            {L("Count practice", "பயிற்சியையும் சேர்")}
          </label>
        )}
      </div>
      <dl className="panel figures">
        {now && block(L("Today", "இன்று"), now)}
        {block(L("This month in all", "மாதம் முழுவதும்"), m)}
        <div>
          <dt>{L("Official fees passed on", "செலுத்திய அரசுக் கட்டணம்")}</dt>
          <dd>{rupees(m.fees)}</dd>
        </div>
        <div>
          <dt>{L("Still to receive", "வர வேண்டிய தொகை")}</dt>
          <dd>{rupees(waiting)}</dd>
        </div>
      </dl>
      <section className="panel chart">
        <header>
          <h2>{L("Day by day", "நாள்வாரியாக")}</h2>
          <div className="shelves" role="group" aria-label={L("Show", "காட்டு")}>
            {(
              [
                ["earned", L("Earned", "வருமானம்")],
                ["sent", L("Applications", "விண்ணப்பங்கள்")],
              ] as const
            ).map(([id, name]) => (
              <button
                key={id}
                aria-pressed={what === id}
                onClick={() => setWhat(id)}
              >
                {name}
              </button>
            ))}
          </div>
        </header>
        <DayBars
          key={month + what}
          days={m.days.map((d) => ({ day: d.day, value: d[what] }))}
          show={what === "earned" ? rupees : String}
          label={
            what === "earned"
              ? L(`Earned each day, ${title}`, `நாள்தோறும் வருமானம், ${title}`)
              : L(
                  `Applications each day, ${title}`,
                  `நாள்தோறும் விண்ணப்பங்கள், ${title}`,
                )
          }
        />
      </section>
      {m.services.length > 0 && (
        <div className="panel table-wrap">
          <table className="sums">
            <thead>
              <tr>
                <th>{L("Service", "சேவை")}</th>
                <th>{L("Applications", "விண்ணப்பங்கள்")}</th>
                <th>{L("Customers paid", "பெற்றது")}</th>
                <th>{L("Official fee", "அரசுக் கட்டணம்")}</th>
                <th>{L("Earned", "வருமானம்")}</th>
              </tr>
            </thead>
            <tbody>
              {m.services.map((s) => (
                <tr key={s.id}>
                  <td>{L(s.en, s.ta)}</td>
                  <td>{s.sent}</td>
                  <td>{rupees(s.paid)}</td>
                  <td>{rupees(s.fees)}</td>
                  <td>
                    <strong>{rupees(s.earned)}</strong>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Page>
  );
}
