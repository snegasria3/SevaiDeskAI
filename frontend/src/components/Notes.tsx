import { detailName } from "../lib/details";
import { detailsFor } from "../lib/formDetails";
import { limitText } from "../lib/limits";
import { holds, answersOf, isOwn, neededFor } from "../lib/rules";
import type { Requirement, Service } from "../lib/types";
import { useOfficial } from "../lib/useOfficial";
import { FIELD, ROLE } from "../lib/words";
import { useWorkspace } from "../lib/workspace";
import { LiveBadge, rupees } from "./Official";
import { inLang, textIn, type Lang } from "../lib/lang";

/** Everything to know before the papers are collected: which ones count, the cost, time and rules. */
export function Notes({ service: s }: { service: Service }) {
  const { L, lang, job } = useWorkspace();
  const known = answersOf(s, job.answers);
  const papers = neededFor(s, job.answers);
  const shared = sharedPapers(papers, lang);
  return (
    <article className="panel notes" aria-labelledby="notes-title">
      <h2 id="notes-title">
        {L(`Notes for ${s.label_en}`, `${s.label_ta}: குறிப்புகள்`)}
      </h2>
      <section>
        <h3>{L("Papers to bring", "கொண்டு வர வேண்டிய ஆவணங்கள்")}</h3>
        <ol>
          {papers.map((r) => (
            <li key={r.id}>
              <strong>{L(r.label_en, r.label_ta)}</strong>
              {!isOwn(r) && (
                <span className="tag">
                  {inLang(lang, ROLE[r.subject_role])}
                </span>
              )}
              {(r.kind === "optional" ||
                holds(r.condition, known) === null) && (
                <span className="tag">
                  {r.kind === "optional"
                    ? L("Optional", "விருப்பத்திற்குரியது")
                    : L("Depends on an answer", "பதிலைப் பொறுத்தது")}
                </span>
              )}
              {r.alternatives.length > 0 && (
                <p>
                  {L("Any one of these: ", "இவற்றில் ஏதேனும் ஒன்று: ")}
                  {r.alternatives.map((a) => inLang(lang, a)).join(", ")}
                </p>
              )}
              {r.notes_en && <p>{L(r.notes_en, r.notes_ta)}</p>}
              {r.file_spec && <p className="spec">{limitText(r, L)}</p>}
            </li>
          ))}
        </ol>
        {shared.map(({ names, wanted }) => (
          <p key={names.join()} className="tip">
            {L(
              `${names.join(" or ")} alone covers: ${wanted.join(", ")}.`,
              `${names.join(" அல்லது ")} மட்டும் போதும்: ${wanted.join(", ")}.`,
            )}
          </p>
        ))}
      </section>
      <CostAndTime service={s} />
      <Matching service={s} />
      <section>
        <h3>{L("Details the form usually asks", "படிவம் வழக்கமாகக் கேட்பவை")}</h3>
        <p>
          {detailsFor(s)
            .map((k) => detailName(k, lang))
            .join(", ")}
        </p>
      </section>
      <footer>
        {s.open_issues.length > 0 && (
          <p>{L(s.open_issues.join(" "), s.open_issues_ta.join(" "))}</p>
        )}
        <p>
          {L("Official pages: ", "அதிகாரப்பூர்வ பக்கங்கள்: ")}
          {s.sources.map((x, i) => (
            <span key={x.id}>
              {i > 0 && " · "}
              <a href={x.url} target="_blank" rel="noopener noreferrer">
                {x.anchor}
              </a>
            </span>
          ))}
        </p>
        <p>
          {L("Checked on", "சரிபார்த்த நாள்")}:{" "}
          {s.last_checked.split("-").reverse().join("-")}
        </p>
      </footer>
    </article>
  );
}

/** Papers that serve more than one line of the list, largest help first. */
function sharedPapers(papers: Requirement[], lang: Lang) {
  const own = papers.filter((r) => isOwn(r) && r.alternatives.length);
  const groups = new Map<string, { names: string[]; wanted: string[] }>();
  const done = new Set<string>();
  for (const a of own.flatMap((r) => r.alternatives)) {
    const all = own.filter((r) => r.alternatives.some((x) => x.en === a.en));
    if (all.length < 2 || done.has(a.en)) continue;
    done.add(a.en);
    const key = all.map((r) => r.id).join();
    const group = groups.get(key) ?? {
      names: [],
      wanted: all.map((r) => textIn(lang, r.label_en, r.label_ta)),
    };
    group.names.push(inLang(lang, a));
    groups.set(key, group);
  }
  return [...groups.values()].sort((a, b) => b.wanted.length - a.wanted.length);
}

function CostAndTime({ service: s }: { service: Service }) {
  const { L } = useWorkspace();
  const { info, failed } = useOfficial(s.id);
  const rows = info?.rows ?? [];
  const days = [...new Set(rows.map((r) => r.days).filter(Boolean))];
  const unknown = L(
    "The official pages I read do not say. Ask on the portal.",
    "நான் படித்த அதிகாரப்பூர்வ பக்கங்களில் இல்லை. தளத்தில் பார்க்கவும்.",
  );
  const wait = L(
    "Reading the official page…",
    "அதிகாரப்பூர்வ பக்கத்தைப் படிக்கிறது…",
  );
  const loading = !info && !failed;
  return (
    <section>
      <h3>
        {L("Cost and time", "செலவும் காலமும்")}
        {info && rows.length > 0 && (
          <LiveBadge live={info.live} at={info.checked_at} />
        )}
      </h3>
      <dl className="cost">
        {s.fees.map((f, i) => (
          <div key={f.label_en}>
            <dt>{L(f.label_en, f.label_ta)}</dt>
            <dd>
              {f.inr ? `₹${f.inr}` : L("Free", "இலவசம்")}
              {info?.fees?.[i] === "changed" && (
                <span className="tag bad">
                  {L("The page changed, check it", "பக்கம் மாறியுள்ளது, பார்க்கவும்")}
                </span>
              )}
              {info?.fees?.[i] === "same" && (
                <span className="tag good">
                  {L("Checked just now", "இப்போது சரிபார்த்தது")}
                </span>
              )}
            </dd>
          </div>
        ))}
        {rows.map((r) => (
          <div key={r.department + r.name}>
            <dt>
              {L("e-Sevai service charge", "இ-சேவை கட்டணம்")}
              {rows.length > 1 && <span lang="en">: {r.name}</span>}
            </dt>
            <dd>
              {rupees(r.service_charge, L)}
              {/^[1-9]\d*$/.test(r.application_fee) &&
                ` + ${rupees(r.application_fee, L)} ${L("department fee", "துறைக் கட்டணம்")}`}
            </dd>
          </div>
        ))}
        {!s.fees.length && !rows.length && (
          <div>
            <dt>{L("Fee", "கட்டணம்")}</dt>
            <dd className="soft">{loading ? wait : unknown}</dd>
          </div>
        )}
        <div>
          <dt>{L("Time", "காலம்")}</dt>
          <dd className={days.length ? "" : "soft"}>
            {days.join(", ") || (loading ? wait : unknown)}
          </dd>
        </div>
      </dl>
    </section>
  );
}

function Matching({ service: s }: { service: Service }) {
  const { L, lang } = useWorkspace();
  const rules = new Map<string, string[]>();
  for (const m of s.matching) {
    const note = L(m.note_en, m.note_ta);
    rules.set(note, [...(rules.get(note) ?? []), inLang(lang, FIELD[m.field])]);
  }
  return (
    <section>
      <h3>{L("If papers differ", "ஆவணங்கள் வேறுபட்டால்")}</h3>
      {[...rules].map(([note, fields]) => (
        <p key={note}>
          <strong>{fields.join(", ")}:</strong> {note}
        </p>
      ))}
      {!rules.size && (
        <p>
          {L(
            "The official pages I read give no rule. I show each difference, and you decide with the original papers.",
            "நான் படித்த அதிகாரப்பூர்வ பக்கங்களில் விதி இல்லை. ஒவ்வொரு வேறுபாட்டையும் காட்டுவேன்; அசலைப் பார்த்து நீங்கள் முடிவு செய்யலாம்.",
          )}
        </p>
      )}
    </section>
  );
}
