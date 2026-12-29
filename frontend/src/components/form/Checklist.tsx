import { notesFor, questionsFor } from "../../lib/nextStep";
import { Copy, Volume2 } from "lucide-react";
import { useEffect, useState } from "react";
import { api } from "../../lib/api";
import { errorCode } from "../../lib/case";
import { customerList } from "../../lib/export";
import type { Requirement, Service, Status } from "../../lib/types";
import { ERROR, ROLE } from "../../lib/words";
import { useWorkspace } from "../../lib/workspace";
import { answersTo } from "../../lib/answers";

import { limitText } from "../../lib/limits";
import { StatusIcon } from "./StatusIcon";
import { inLang } from "../../lib/lang";
export function Checklist({ service }: { service: Service }) {
  const { L, lang, job, jobFacts, evaluation, setAnswer, toggleDone, ai } =
    useWorkspace();
  const [copied, setCopied] = useState("");
  const [voice, setVoice] = useState<{
    url?: string;
    busy?: boolean;
    error?: string;
  }>({});
  useEffect(() => setVoice({}), [jobFacts, lang]);
  useEffect(
    () => () => void (voice.url && URL.revokeObjectURL(voice.url)),
    [voice.url],
  );
  const status = (id: string) =>
    evaluation?.requirements.find((r) => r.id === id)?.status ?? "question";
  const group = (...kinds: Status[]) =>
    service.requirements.filter((r) => kinds.includes(status(r.id)));
  const groups: [string, Requirement[]][] = [
    [L("Bring these", "இவை தேவை"), group("missing", "fix", "done")],
    [L("Depends on your answers", "பதில்களைப் பொறுத்தது"), group("question")],
    [L("Confirm these yourself", "இவற்றை நீங்கள் உறுதி செய்யவும்"), group("confirm")],
    [L("Optional", "விருப்பத்திற்குரியவை"), group("optional")],
    [L("Needed later, not now", "பின்னர் தேவை, இப்போது அல்ல"), group("later")],
  ];
  return (
    <>
      {service.questions.length > 0 && (
        <div className="panel questions">
          {questionsFor(job).map((q) => {
            return (
              <fieldset key={q.id}>
                <legend>{L(q.label_en, q.label_ta)}</legend>
                <div className="choices">
                  {[
                    ...answersTo(q, lang),
                    { value: undefined, text: L("Not sure", "தெரியவில்லை") },
                  ].map((o) => (
                    <label key={String(o.value)}>
                      <input
                        type="radio"
                        name={q.id}
                        checked={job.answers[q.id] === o.value}
                        onChange={() => setAnswer(q.id, o.value)}
                      />
                      <span>{o.text}</span>
                    </label>
                  ))}
                </div>
                {notesFor(job)
                  .filter((n) => n.question.id === q.id)
                  .map(({ note }) => (
                    <p key={note.en} className={note.stop ? "warn" : "hint"}>
                      {inLang(lang, note)}
                    </p>
                  ))}
              </fieldset>
            );
          })}
        </div>
      )}
      {evaluation &&
        groups.map(
          ([title, items]) =>
            items.length > 0 && (
              <section key={title} className="req-group">
                <h3>{title}</h3>
                <ul className="panel reqs">
                  {items.map((r) => (
                    <li key={r.id} className={"req " + status(r.id)}>
                      <span className={"dot " + status(r.id)}>
                        <StatusIcon status={status(r.id)} />
                      </span>
                      <div>
                        <strong>{L(r.label_en, r.label_ta)}</strong>
                        {!["applicant", "applicant_or_family"].includes(
                          r.subject_role,
                        ) && (
                          <span className="tag">
                            {inLang(lang, ROLE[r.subject_role])}
                          </span>
                        )}
                        {r.alternatives.length > 0 && (
                          <p>
                            {L("Any one: ", "ஏதேனும் ஒன்று: ")}
                            {r.alternatives
                              .map((a) => inLang(lang, a))
                              .join(", ")}
                          </p>
                        )}
                        {r.notes_en && <p>{L(r.notes_en, r.notes_ta)}</p>}
                        {r.file_spec && (
                          <p className="spec">{limitText(r, L)}</p>
                        )}
                        {(r.kind === "manual_action" ||
                          r.kind === "unknown") && (
                          <label className="check">
                            <input
                              type="checkbox"
                              checked={job.done.includes(r.id)}
                              onChange={() => toggleDone(r.id)}
                            />
                            {r.kind === "unknown"
                              ? L(
                                  "I checked the portal for this",
                                  "இதைத் தளத்தில் சரிபார்த்தேன்",
                                )
                              : L("Done", "முடிந்தது")}
                          </label>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              </section>
            ),
        )}
      {evaluation && (
        <div className="row">
          <button
            className="btn"
            onClick={() =>
              navigator.clipboard
                .writeText(customerList(service, evaluation, lang))
                .then(
                  () =>
                    setCopied(
                      L(
                        "Copied. Paste it into WhatsApp.",
                        "நகலெடுக்கப்பட்டது. WhatsApp-இல் ஒட்டவும்.",
                      ),
                    ),
                  () => setCopied(L("Could not copy.", "நகலெடுக்க இயலவில்லை.")),
                )
            }
          >
            <Copy aria-hidden size={16} />
            {L("Copy list for the customer", "வாடிக்கையாளருக்கான பட்டியலை நகலெடு")}
          </button>
          {ai === "live" && jobFacts && (
            <button
              className="btn"
              disabled={voice.busy}
              onClick={async () => {
                setVoice({ busy: true });
                try {
                  setVoice({
                    url: URL.createObjectURL(await api.speak(jobFacts, lang)),
                  });
                } catch (e) {
                  setVoice({ error: errorCode(e) });
                }
              }}
            >
              <Volume2 aria-hidden size={16} />
              {voice.busy
                ? L("Preparing voice…", "குரல் தயாராகிறது…")
                : L("Read it aloud", "வாசித்துக் காட்டு")}
            </button>
          )}
          <span role="status">{copied}</span>
          {voice.url && <audio controls autoPlay src={voice.url} />}
          {voice.error && (
            <p className="error">{inLang(lang, ERROR[voice.error])}</p>
          )}
        </div>
      )}
      <Sources service={service} />
    </>
  );
}

function Sources({ service: s }: { service: Service }) {
  const { L } = useWorkspace();
  return (
    <details className="sources">
      <summary>
        {L(
          "Sources and limits of this list",
          "இந்தப் பட்டியலின் ஆதாரமும் வரம்புகளும்",
        )}
      </summary>
      <ul>
        {L(s.open_issues.join("\n"), s.open_issues_ta.join("\n"))
          .split("\n")
          .map((i) => (
            <li key={i}>{i}</li>
          ))}
      </ul>
      <ul>
        {s.sources.map((x) => (
          <li key={x.id}>
            <a href={x.url} target="_blank" rel="noopener noreferrer">
              {x.issuer}: {x.anchor}
            </a>
            <br />
            {x.note} {L("Published", "வெளியீடு")}:{" "}
            {x.publication_date ?? L("not stated", "குறிப்பிடவில்லை")}.{" "}
            {L("Read on", "பார்த்த நாள்")}: {x.retrieved_date}.
          </li>
        ))}
      </ul>
    </details>
  );
}
