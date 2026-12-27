import {
  Download,
  ExternalLink,
  SquarePen,
  FolderArchive,
  Printer,
} from "lucide-react";
import { useState } from "react";
import { download, kb, outputName, reportHtml } from "../../lib/export";
import { toBlob } from "../../lib/image";
import { pagesText } from "../../lib/limits";
import type { Service } from "../../lib/types";
import { STATUS_TEXT } from "../../lib/words";
import { go } from "../../lib/router";
import { useWorkspace } from "../../lib/workspace";
import { usePackage } from "../Package";

export function Finish({ service }: { service: Service }) {
  const { L, lang, evaluation, openConflicts, newCase, handToPortal } =
    useWorkspace();
  const [nameless, setNameless] = useState(false);
  const { pack, outputs, save, busy } = usePackage();
  if (!evaluation || !pack) return null;
  const left = service.requirements.flatMap((r) => {
    const s = evaluation.requirements.find((x) => x.id === r.id)!;
    return ["missing", "fix", "question", "confirm"].includes(s.status)
      ? [{ r, s }]
      : [];
  });
  const ready =
    evaluation.state === "ready" || evaluation.state === "ready_historical";
  return (
    <>
      <div
        className={"notice stack " + (ready ? "good" : "warn")}
        role="status"
      >
        <strong>
          {evaluation.state === "ready"
            ? L(
                "Everything on the list is prepared.",
                "பட்டியலில் உள்ள அனைத்தும் தயார்.",
              )
            : evaluation.state === "ready_historical"
              ? L(
                  "Prepared for practice. This application is closed.",
                  "பயிற்சிக்குத் தயார். இந்த விண்ணப்பம் முடிந்துவிட்டது.",
                )
              : L(
                  "Not complete yet. You can still download what is ready.",
                  "இன்னும் முழுமையாகவில்லை. தயாரானவற்றைப் பதிவிறக்கலாம்.",
                )}
        </strong>
        {(left.length > 0 || openConflicts.length > 0) && (
          <ul>
            {left.map(({ r, s }) => (
              <li key={r.id}>
                {L(r.label_en, r.label_ta)}: {STATUS_TEXT[s.status][lang]}
              </li>
            ))}
            {openConflicts.length > 0 && (
              <li>
                {L(
                  `Differences to check: ${openConflicts.length}`,
                  `சரிபார்க்க வேண்டிய வேறுபாடுகள்: ${openConflicts.length}`,
                )}
              </li>
            )}
          </ul>
        )}
        <span>
          {L(
            "This does not guarantee acceptance. The issuing office decides.",
            "இது ஏற்கப்படும் என்ற உத்தரவாதம் அல்ல. வழங்கும் அலுவலகமே முடிவு செய்யும்.",
          )}
        </span>
      </div>
      {outputs.length > 0 && (
        <ul className="panel artifacts">
          {outputs.map((o) => (
            <li key={o.requirementId}>
              <span className="grow">
                <strong>{outputName(o, service)}</strong>
                <span className="spec">
                  {kb(o.blob.size)}
                  {o.width
                    ? ` · ${o.width}×${o.height} px`
                    : ` · ${pagesText(o.pages, L)}`}
                </span>
              </span>
              <a className="btn" href={o.url} download={outputName(o, service)}>
                <Download aria-hidden size={16} />
                {L("Save", "சேமி")}
              </a>
            </li>
          ))}
        </ul>
      )}
      <div className="row">
        <button
          className="btn main"
          disabled={!outputs.length || busy}
          onClick={() => void save()}
        >
          <FolderArchive aria-hidden size={18} />
          {L("Download all (ZIP)", "அனைத்தையும் பதிவிறக்கு (ZIP)")}
        </button>
        <button
          className="btn"
          onClick={() =>
            download(
              toBlob(
                new TextEncoder().encode(reportHtml(pack)),
                "text/html" as never,
              ),
              `sevaidesk-${service.id}-report.html`,
            )
          }
        >
          <Printer aria-hidden size={16} />
          {L("Save report to print", "அச்சிட அறிக்கையைச் சேமி")}
        </button>
        <button
          className="btn"
          disabled={openConflicts.length > 0}
          onClick={() =>
            void handToPortal().then((name) =>
              name ? go("/fill") : setNameless(true),
            )
          }
        >
          <SquarePen aria-hidden size={16} />
          {L("Fill the portal form", "போர்டல் படிவத்தை நிரப்பு")}
        </button>
        <a
          className="btn"
          href={service.official_url}
          target="_blank"
          rel="noopener noreferrer"
        >
          {L("Apply on the official site", "அதிகாரப்பூர்வ தளத்தில் விண்ணப்பி")}
          <ExternalLink aria-hidden size={16} />
        </a>
      </div>
      {nameless && (
        <p className="error" role="alert">
          {L(
            "Type the applicant's name under Check first.",
            "முதலில் சரிபார்ப்பில் விண்ணப்பதாரர் பெயரை எழுதவும்.",
          )}
        </p>
      )}
      <p className="step-next">
        <button className="btn quiet" onClick={() => void newCase()}>
          {L(
            "Finished? Start the next customer",
            "முடிந்ததா? அடுத்த வாடிக்கையாளரைத் தொடங்கு",
          )}
        </button>
      </p>
    </>
  );
}
