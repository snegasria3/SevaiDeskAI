import { Download } from "lucide-react";
import { seconds } from "../components/Thread";
import { download } from "../lib/export";
import { useWorkspace } from "../lib/workspace";
import { TOOL } from "../lib/words";

/** What the agent did, with which model, how long it took and about what it cost. */
export function Activity() {
  const { L, lang, runs } = useWorkspace();
  const calls = runs.flatMap((r) => r.calls);
  const total = calls.reduce((n, c) => n + c.inr, 0);
  const models = [...new Set(calls.map((c) => c.model))]
    .map((model) => {
      const mine = calls.filter((c) => c.model === model);
      return {
        model,
        count: mine.length,
        inr: mine.reduce((n, c) => n + c.inr, 0),
        ms: mine.reduce((n, c) => n + c.ms, 0) / mine.length,
      };
    })
    .sort((a, b) => b.inr - a.inr);
  const time = new Intl.DateTimeFormat("en-IN", { timeStyle: "medium" });
  return (
    <>
      <div className="page-head">
        <h1>{L("Agent activity", "முகவர் செயல்பாடு")}</h1>
        {runs.length > 0 && (
          <button
            className="btn"
            onClick={() =>
              download(
                new Blob(
                  [
                    JSON.stringify(
                      runs.map((r) => ({
                        at: new Date(r.at).toISOString(),
                        state: r.state,
                        ms: r.ms,
                        steps: r.steps.map(({ tool, status, ms }) => ({
                          tool,
                          status,
                          ms,
                        })),
                        calls: r.calls,
                      })),
                      null,
                      2,
                    ),
                  ],
                  { type: "application/json" },
                ),
                "sevaidesk-activity.json",
              )
            }
          >
            <Download aria-hidden size={17} />
            {L("Export record", "பதிவை ஏற்றுமதி செய்")}
          </button>
        )}
      </div>
      <p className="lead">
        {L(
          "Every step and AI call for the open case. It holds no names, dates or message text when exported.",
          "திறந்துள்ள பணிக்கான ஒவ்வொரு படியும் AI அழைப்பும். ஏற்றுமதியில் பெயர், தேதி, செய்தி எதுவும் இருக்காது.",
        )}
      </p>
      {!runs.length ? (
        <p className="notice">
          {L(
            "Nothing yet. Ask the agent something or drop papers.",
            "இன்னும் எதுவும் இல்லை. முகவரிடம் கேளுங்கள் அல்லது ஆவணங்களை விடுங்கள்.",
          )}
        </p>
      ) : (
        <>
          <section aria-labelledby="by-model">
            <div className="section-head">
              <h2 id="by-model">{L("AI used", "பயன்படுத்திய AI")}</h2>
              <strong>
                {L("About", "சுமார்")} ₹{total.toFixed(2)}
              </strong>
            </div>
            <div className="scroll">
              <table className="data">
                <thead>
                  <tr>
                    <th>{L("Model", "மாதிரி")}</th>
                    <th className="num">{L("Calls", "அழைப்புகள்")}</th>
                    <th className="num">{L("Average time", "சராசரி நேரம்")}</th>
                    <th className="num">
                      {L("Estimated cost", "மதிப்பிட்ட செலவு")}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {models.map((m) => (
                    <tr key={m.model}>
                      <th scope="row">{m.model}</th>
                      <td className="num">{m.count}</td>
                      <td className="num">{seconds(m.ms)} s</td>
                      <td className="num">₹{m.inr.toFixed(2)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
          <section aria-labelledby="runs">
            <h2 id="runs">{L("Runs", "இயக்கங்கள்")}</h2>
            <ol className="runs">
              {runs.toReversed().map((r) => (
                <li key={r.id}>
                  <time>{time.format(r.at)}</time>
                  <ul>
                    {r.steps.map((s) => (
                      <li key={s.id} className={s.status}>
                        <span>{s.text ?? TOOL[s.tool]?.[lang] ?? s.tool}</span>
                        {s.ms !== undefined && s.ms > 50 && (
                          <span>{seconds(s.ms)} s</span>
                        )}
                      </li>
                    ))}
                    {!r.steps.length && (
                      <li>
                        {L(
                          "Answered without tools",
                          "கருவிகள் இல்லாமல் பதிலளித்தது",
                        )}
                      </li>
                    )}
                  </ul>
                  <span className="num">
                    ₹{r.calls.reduce((n, c) => n + c.inr, 0).toFixed(2)}
                  </span>
                </li>
              ))}
            </ol>
          </section>
        </>
      )}
    </>
  );
}
