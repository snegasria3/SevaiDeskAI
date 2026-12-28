import { ExternalLink, SquarePen } from "lucide-react";
import { useState } from "react";
import { practiceFor } from "../lib/portals";
import { go } from "../lib/router";
import type { Service } from "../lib/types";
import { useWorkspace } from "../lib/workspace";

/** Saves the customer, then opens the portal with the assistant beside it. */
export function ToPortal({
  service,
  main,
}: {
  service: Service;
  main?: boolean;
}) {
  const { L, job, openConflicts, extension, fillOnPortal } = useWorkspace();
  const [nameless, setNameless] = useState(false);
  const [busy, setBusy] = useState(false);
  const start = async (url: string) => {
    // Without the extension the operator first sees how to add it.
    setBusy(true);
    const name = await fillOnPortal(extension ? url : null);
    setBusy(false);
    setNameless(!name);
    if (name && !extension) go("/fill");
  };
  const stopped = busy || openConflicts.length > 0;
  const real = service.apply_url || service.official_url;
  // An invented customer is filled into the practice portal only. The real one can be looked at.
  if (job.trial)
    return (
      <>
        <button
          className={"btn" + (main ? " main" : "")}
          disabled={stopped}
          onClick={() => void start(practiceFor(service))}
        >
          <SquarePen aria-hidden size={16} />
          {extension
            ? L("Fill the practice portal", "பயிற்சி போர்டலை நிரப்பு")
            : L("Add the extension first", "முதலில் நீட்டிப்பைச் சேர்")}
        </button>
        <a
          className="btn"
          href={real}
          target="_blank"
          rel="noopener noreferrer"
        >
          <ExternalLink aria-hidden size={16} />
          {L("See the real portal", "உண்மையான போர்டலைப் பார்")}
        </a>
      </>
    );
  return (
    <>
      <button
        className={"btn" + (main ? " main" : "")}
        disabled={stopped}
        onClick={() => void start(real)}
      >
        <SquarePen aria-hidden size={16} />
        {L("Fill on the portal", "போர்டலில் நிரப்பு")}
      </button>
      {extension && (
        <button
          className="btn quiet"
          disabled={stopped}
          onClick={() => void start(practiceFor(service))}
        >
          {L("Practice portal", "பயிற்சி போர்டல்")}
        </button>
      )}
      {nameless && (
        <p className="error" role="alert">
          {L(
            "Type the applicant's name under Check first.",
            "முதலில் சரிபார்ப்பில் விண்ணப்பதாரர் பெயரை எழுதவும்.",
          )}
        </p>
      )}
    </>
  );
}
