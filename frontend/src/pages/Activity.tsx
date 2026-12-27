import {
  Activity as Pulse,
  Check,
  Download,
  TriangleAlert,
} from "lucide-react";
import { Empty } from "../components/Empty";
import { Link } from "../components/Link";
import { Page } from "../components/Page";
import { download } from "../lib/export";
import { TOOL } from "../lib/words";
import { useWorkspace } from "../lib/workspace";

const seconds = (ms: number) => (ms / 1000).toFixed(1);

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
  const figures = [
    [L("Runs", "இயக்கங்கள்"), runs.length],
    [L("AI calls", "AI அழைப்புகள்"), calls.length],
    [
      L("Working time", "வேலை நேரம்"),
      `${seconds(runs.reduce((n, r) => n + r.ms, 0))} s`,
    ],
    [L("Estimated cost", "மதிப்பிட்ட செலவு"), `₹${total.toFixed(2)}`],
  ] as const;
  const time = new Intl.DateTimeFormat("en-IN", { timeStyle: "medium" });
  return (
    <Page
      title={L("Activity", "செயல்பாடு")}
      info={L(
        "Every step and AI call for the open case. The export holds no names, dates or message text.",
        "திறந்துள்ள பணியின் ஒவ்வொரு படியும் AI அழைப்பும். ஏற்றுமதியில் பெயர், தேதி, செய்தி இருக்காது.",
      )}
      actions={
        runs.length > 0 && (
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
            <span className="roomy">
              {L("Export record", "பதிவை ஏற்றுமதி செய்")}
            </span>
          </button>
        )
      }
    >
      {!runs.length ? (
        <Empty
          icon={Pulse}
          title={L(
            "The agent has not worked on this case yet.",
            "இந்தப் பணியில் முகவர் இன்னும் வேலை செய்யவில்லை.",
          )}
        >
          <Link to="/" className="btn main">
            {L("Open the agent", "முகவரைத் திற")}
          </Link>
        </Empty>
      ) : (
        <>
          <dl className="panel figures">
            {figures.map(([name, value]) => (
              <div key={name}>
                <dt>{name}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
          {models.length > 0 && (
            <section className="area" aria-labelledby="by-model">
              <h2 id="by-model">{L("AI models", "AI மாதிரிகள்")}</h2>
              <div className="panel scroll">
                <table className="data">
                  <thead>
                    <tr>
                      <th>{L("Model", "மாதிரி")}</th>
                      <th className="num">{L("Calls", "அழைப்புகள்")}</th>
                      <th className="num">
                        {L("Average time", "சராசரி நேரம்")}
                      </th>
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
          )}
          <section className="area" aria-labelledby="runs">
            <h2 id="runs">{L("Timeline", "காலவரிசை")}</h2>
            <ol className="panel runs">
              {runs.toReversed().map((r) => (
                <li key={r.id}>
                  <time>{time.format(r.at)}</time>
                  <ul>
                    {r.steps.map((s) => (
                      <li key={s.id} className={s.status}>
                        {s.status === "failed" ? (
                          <TriangleAlert aria-hidden size={15} />
                        ) : (
                          <Check aria-hidden size={15} />
                        )}
                        <span>{s.text ?? TOOL[s.tool]?.[lang] ?? s.tool}</span>
                        {s.ms !== undefined && s.ms > 50 && (
                          <span className="num">{seconds(s.ms)} s</span>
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
    </Page>
  );
}
