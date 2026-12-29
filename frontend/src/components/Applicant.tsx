import { SquarePen } from "lucide-react";
import { useState } from "react";
import { detailName, isHidden, masked, valueOf } from "../lib/details";
import { ADDRESS, detailsFor, missingDetails } from "../lib/formDetails";
import type { Service } from "../lib/types";
import { useWorkspace } from "../lib/workspace";
import { Details } from "./Details";

const FIRST = ["name", "date_of_birth", "father_name"];

/** Everything known about the customer, in one glance, and the way to correct it. */
export function Applicant({
  service,
  readOnly = false,
}: {
  service: Service | null;
  readOnly?: boolean;
}) {
  const { L, lang, person } = useWorkspace();
  const [editing, setEditing] = useState(false);
  const more = service
    ? detailsFor(service).filter(
        (k) => !FIRST.includes(k) && !ADDRESS.includes(k),
      )
    : [];
  const show = (key: string) => {
    const value = valueOf(person.fields, key);
    return key === "date_of_birth"
      ? value.split("-").reverse().join("-")
      : isHidden(key) && value
        ? masked(value)
        : value;
  };
  const shown = [...FIRST, ...more, "address"].filter(show);
  const empty = service ? missingDetails(service, person.fields) : [];
  if (service && editing && !readOnly)
    return <Details service={service} all onDone={() => setEditing(false)} />;
  if (!service && !shown.length) return null;
  return (
    <div className="customer">
      {shown.length > 0 && (
        <dl className="applicant" aria-label={L("Customer", "வாடிக்கையாளர்")}>
          {shown.map((key) => (
            <div key={key} className={key === "address" ? "wide" : ""}>
              <dt>{detailName(key, lang)}</dt>
              <dd>{show(key)}</dd>
            </div>
          ))}
        </dl>
      )}
      {service && !readOnly && (
        <div className="row">
          <button className="btn" onClick={() => setEditing(true)}>
            <SquarePen aria-hidden size={16} />
            {empty.length
              ? L("Add or correct details", "விவரங்களைச் சேர் / திருத்து")
              : L("Correct details", "விவரங்களைத் திருத்து")}
          </button>
          {empty.length > 0 && (
            <span className="quiet-text">
              {L("Still empty: ", "இன்னும் காலி: ")}
              {empty.map((k) => detailName(k, lang)).join(", ")}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
