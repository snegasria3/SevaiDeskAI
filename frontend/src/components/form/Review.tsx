import { FileText } from "lucide-react";
import { FIELD, ROLE } from "../../lib/words";
import { useWorkspace } from "../../lib/workspace";
import { Applicant } from "../Applicant";
import { Info } from "../Info";
import { RuleNote } from "../RuleNote";
import { inLang } from "../../lib/lang";

const FIELDS = Object.keys(FIELD) as (keyof typeof FIELD)[];

const REASON = {
  two_readings: [
    "I could not read this clearly. What does the paper say?",
    "இதைத் தெளிவாகப் படிக்க முடியவில்லை. ஆவணத்தில் எது உள்ளது?",
  ],
  value: [
    "These do not match. Check the original papers.",
    "இவை பொருந்தவில்லை. அசல் ஆவணங்களைச் சரிபார்க்கவும்.",
  ],
  initials: [
    "Initials are written differently.",
    "முதலெழுத்துகள் வேறுவிதமாக உள்ளன.",
  ],
  spelling: [
    "The spelling is slightly different.",
    "எழுத்துக்கூட்டல் சற்று வேறுபடுகிறது.",
  ],
  script: [
    "One is in Tamil and one in English. Compare them yourself.",
    "ஒன்று தமிழிலும் மற்றொன்று ஆங்கிலத்திலும் உள்ளது. நீங்களே ஒப்பிடவும்.",
  ],
  date_order: [
    "The day and month may be swapped.",
    "நாளும் மாதமும் மாறியிருக்கலாம்.",
  ],
} as const;

export function Review() {
  const {
    L,
    lang,
    job,
    ai,
    conflicts,
    patchDoc,
    resolve,
    chooseReading,
    chooseValue,
    ignored,
    unsetDetail,
    readAgain,
    thinking,
  } = useWorkspace();
  const papers = job.docs.filter(
    (d) =>
      job.service?.requirements.find((r) => r.id === d.requirementId)?.media ===
      "document",
  );
  if (!papers.length)
    return (
      <p className="notice">
        {L(
          "Add documents first. Their names and dates are compared here.",
          "முதலில் ஆவணங்களைச் சேர்க்கவும். பெயர், தேதிகள் இங்கே ஒப்பிடப்படும்.",
        )}
      </p>
    );
  const title = (id: string) => {
    const d = job.docs.find((x) => x.id === id);
    const r = job.service?.requirements.find((x) => x.id === d?.requirementId);
    return r ? L(r.label_en, r.label_ta) : (d?.name ?? "");
  };
  const origin = {
    none: L("Not read yet", "இன்னும் படிக்கவில்லை"),
    pdf_text: L(
      "Read from the PDF text on this computer",
      "இந்தக் கணினியில் PDF எழுத்திலிருந்து படிக்கப்பட்டது",
    ),
    sarvam: L(
      "Read by Sarvam AI. Check it against the paper",
      "Sarvam AI படித்தது. ஆவணத்துடன் சரிபார்க்கவும்",
    ),
    typed: L("Typed by you", "நீங்கள் தட்டச்சு செய்தது"),
  };
  return (
    <>
      {conflicts.length > 0 ? (
        <ul className="conflicts">
          {conflicts.map((c) => {
            const ok = job.resolved.includes(c.id);
            return (
              <li key={c.id} className={ok ? "ok" : c.level}>
                <h3>
                  {inLang(lang, FIELD[c.field])}
                  <span className="tag">{inLang(lang, ROLE[c.role])}</span>
                </h3>
                {c.reason !== "two_readings" && (
                  <dl>
                    {c.items.map((i, n) => (
                      <div key={n}>
                        <dt>{title(i.docId)}</dt>
                        <dd>{i.value}</dd>
                      </div>
                    ))}
                  </dl>
                )}
                <p>
                  {L(REASON[c.reason][0], REASON[c.reason][1])}
                  {c.reason !== "two_readings" && (
                    <Info>
                      {L(
                        "If a paper is wrong, the customer must get it corrected by the office that issued it. If it was read wrongly, fix it below.",
                        "ஆவணம் தவறாக இருந்தால், வழங்கிய அலுவலகத்தில் வாடிக்கையாளர் திருத்த வேண்டும். தவறாகப் படிக்கப்பட்டிருந்தால் கீழே திருத்தவும்.",
                      )}
                    </Info>
                  )}
                </p>
                {c.id in job.hints && (
                  <p className="judged">
                    {job.hints[c.id] >= 0.8
                      ? L(
                          "AI opinion: probably the same person.",
                          "AI கருத்து: அநேகமாக ஒரே நபர்.",
                        )
                      : job.hints[c.id] <= 0.2
                        ? L(
                            "AI opinion: probably different people.",
                            "AI கருத்து: அநேகமாக வெவ்வேறு நபர்கள்.",
                          )
                        : L(
                            "AI opinion: not sure.",
                            "AI கருத்து: உறுதியில்லை.",
                          )}{" "}
                  </p>
                )}
                {c.role === "applicant" && <RuleNote conflict={c} />}
                {(c.reason === "two_readings" || c.role === "applicant") &&
                  !ok && (
                    <div className="row">
                      {c.items.map((i, n) => (
                        <button
                          key={n}
                          className="btn"
                          onClick={() =>
                            c.reason === "two_readings"
                              ? chooseReading(c, n)
                              : chooseValue(c, n)
                          }
                        >
                          {i.value}
                        </button>
                      ))}
                    </div>
                  )}
                {(c.role !== "applicant" || ok) && (
                  <label className="check">
                    <input
                      type="checkbox"
                      checked={ok}
                      onChange={(e) => {
                        resolve(c.id, e.target.checked);
                        if (!e.target.checked) unsetDetail(c.field);
                      }}
                    />
                    {L(
                      "Checked with the originals, this is fine",
                      "அசலுடன் பார்த்தேன், சரிதான்",
                    )}
                  </label>
                )}
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="notice">
          {papers.some((d) => d.fields.name || d.fields.date_of_birth)
            ? L(
                "No differences found in the details entered so far.",
                "இதுவரை உள்ள விவரங்களில் வேறுபாடு இல்லை.",
              )
            : L(
                "Read or type the names and dates to compare them.",
                "ஒப்பிட, பெயர் மற்றும் தேதிகளைப் படிக்கச் செய்யவும் அல்லது தட்டச்சு செய்யவும்.",
              )}
        </p>
      )}
      {ai === "live" && papers.some((d) => d.stage !== "read") && (
        <div>
          <button
            className="btn main"
            disabled={thinking}
            onClick={() =>
              void readAgain(
                papers.filter((d) => d.stage !== "read").map((d) => d.id),
              )
            }
          >
            <FileText aria-hidden size={17} />
            {L("Read these papers with AI", "இந்த ஆவணங்களை AI மூலம் படி")}
          </button>
        </div>
      )}
      <ul className="panel papers">
        {papers.map((d) => (
          <li key={d.id}>
            {d.thumb && <img src={d.cleanThumb ?? d.thumb} alt="" />}
            <div className="grow">
              <h3>{title(d.id)}</h3>
              <p className="spec">{origin[d.fieldSource]}</p>
              <div className="fields">
                <label>
                  {L("Whose document", "யாருடைய ஆவணம்")}
                  <select
                    value={d.role}
                    onChange={(e) => patchDoc(d.id, { role: e.target.value })}
                  >
                    {Object.entries(ROLE).map(([id, text]) => (
                      <option key={id} value={id}>
                        {inLang(lang, text)}
                      </option>
                    ))}
                  </select>
                </label>
                {FIELDS.map((key) => (
                  <label key={key}>
                    {inLang(lang, FIELD[key])}
                    <input
                      value={d.fields[key] ?? ""}
                      maxLength={120}
                      autoComplete="off"
                      onChange={(e) => {
                        // A corrected reading replaces what was chosen before.
                        if (d.role === "applicant") unsetDetail(key);
                        patchDoc(d.id, {
                          fields: { ...d.fields, [key]: e.target.value },
                          fieldSource: "typed",
                        });
                      }}
                    />
                  </label>
                ))}
              </div>
            </div>
          </li>
        ))}
      </ul>
      {ignored.length > 0 && (
        <div className="notice stack">
          {ignored.map((c) => (
            <div key={c.id}>
              <strong>{inLang(lang, FIELD[c.field])}:</strong>{" "}
              {c.items.map((i) => i.value).join(" / ")}
              <RuleNote conflict={c} />
            </div>
          ))}
        </div>
      )}
      <section>
        <h3>{L("Details for the form", "படிவத்திற்கான விவரங்கள்")}</h3>
        <Applicant service={job.service!} />
      </section>
    </>
  );
}
