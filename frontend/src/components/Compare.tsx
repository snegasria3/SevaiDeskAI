import { useState } from "react";
import { useWorkspace } from "../lib/workspace";

/** Drag the line to compare the original with the prepared copy. */
export function Compare({ before, after }: { before: string; after: string }) {
  const { L } = useWorkspace();
  const [at, setAt] = useState(50);
  return (
    <div className="compare" style={{ ["--at" as string]: `${at}%` }}>
      <img src={after} alt={L("After", "பின்")} />
      <img src={before} alt={L("Before", "முன்")} className="compare-before" />
      <span className="compare-tag left" aria-hidden>
        {L("Before", "முன்")}
      </span>
      <span className="compare-tag right" aria-hidden>
        {L("After", "பின்")}
      </span>
      <input
        type="range"
        min={0}
        max={100}
        value={at}
        aria-label={L("Compare before and after", "முன், பின் ஒப்பிடு")}
        onChange={(e) => setAt(Number(e.target.value))}
      />
    </div>
  );
}
