import { useState } from "react";
import { detailName, DETAILS, isHidden } from "../lib/details";
import {
  CHOICES,
  detailsFor,
  missingDetails,
  SHAPE,
  tidyValue,
} from "../lib/formDetails";
import type { Service } from "../lib/types";
import { useWorkspace } from "../lib/workspace";
import { FilePick, PICTURES } from "./FilePick";

/** Asks once for everything the papers did not say, so the portal has nothing left to ask. */
export function Details({
  service,
  all = false,
  onDone,
}: {
  service: Service;
  /** Every detail, to correct one, instead of only the missing ones. */
  all?: boolean;
  onDone: (skipped: boolean) => void;
}) {
  const { L, lang, job, person, saveDetails, addPicture } = useWorkspace();
  // Fixed when the form opens, so a box does not vanish while someone types in it.
  const [keys] = useState(() =>
    all ? detailsFor(service) : missingDetails(service, person.fields),
  );
  const [typed, setTyped] = useState<Record<string, string>>(() =>
    all ? Object.fromEntries(keys.map((k) => [k, person.fields[k] ?? ""])) : {},
  );
  const [wrong, setWrong] = useState<string[]>([]);
  const [pictures] = useState(() =>
    (["photo", "signature"] as const).filter(
      (kind) =>
        !service.requirements.some(
          (r) => r.media === kind && job.outputs[r.id],
        ) && !person.files.some((f) => f.kind === kind),
    ),
  );
  const has = (kind: string) =>
    job.docs.some((d) => d.kind === kind || d.requirementId === kind);
  return (
    <form
      className="panel details-form"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        const next = Object.fromEntries(
          keys.map((k) => [k, tidyValue(k, typed[k] ?? "")]),
        );
        const bad = keys.filter(
          (k) => next[k] && SHAPE[k] && !SHAPE[k].test.test(next[k]),
        );
        setWrong(bad);
        if (bad.length) return document.getElementById("d-" + bad[0])?.focus();
        saveDetails(next, all);
        onDone(false);
      }}
    >
      <div className="fields">
        {keys.map((k) => {
          const type = DETAILS.find((d) => d.key === k)?.type;
          const props = {
            id: "d-" + k,
            value: typed[k] ?? "",
            "aria-invalid": wrong.includes(k) || undefined,
            onChange: (e: { target: { value: string } }) =>
              setTyped((t) => ({ ...t, [k]: e.target.value })),
          };
          return (
            <label key={k}>
              {detailName(k, lang)}
              {CHOICES[k] ? (
                <select {...props}>
                  <option value="">{L("Choose", "தேர்வு செய்")}</option>
                  {props.value &&
                    !CHOICES[k].some((o) => o.value === props.value) && (
                      <option>{props.value}</option>
                    )}
                  {CHOICES[k].map((o) => (
                    <option key={o.value} value={o.value}>
                      {L(o.value, o.ta)}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  {...props}
                  type={type === "date" ? "date" : "text"}
                  inputMode={
                    type === "tel" || type === "number" || k === "aadhaar"
                      ? "numeric"
                      : undefined
                  }
                  autoComplete="off"
                  maxLength={isHidden(k) ? 20 : 200}
                />
              )}
              {wrong.includes(k) && (
                <span className="error" role="alert">
                  {L(SHAPE[k].en, SHAPE[k].ta)}
                </span>
              )}
            </label>
          );
        })}
      </div>
      {pictures.length > 0 && (
        <div className="row">
          {pictures.map((kind) => (
            <FilePick
              key={kind}
              small
              multiple={false}
              accept={PICTURES}
              label={
                (kind === "photo"
                  ? L("Photo", "புகைப்படம்")
                  : L("Signature", "கையொப்பம்")) + (has(kind) ? " ✓" : "")
              }
              onFiles={(f) => void addPicture(f[0], kind)}
            />
          ))}
        </div>
      )}
      <div className="row end">
        <button
          type="button"
          className="btn quiet"
          onClick={() => onDone(true)}
        >
          {all ? L("Cancel", "ரத்து") : L("Skip for now", "இப்போது வேண்டாம்")}
        </button>
        <button className="btn main">
          {L("Save details", "விவரங்களைச் சேமி")}
        </button>
      </div>
    </form>
  );
}
