import { fromCase } from "../lib/customers";
import { detailName } from "../lib/details";
import { useWorkspace } from "../lib/workspace";

const SHOWN = ["name", "date_of_birth", "father_name", "address"];

/** What was read about the customer, in one glance, before it goes into a form. */
export function Applicant() {
  const { L, lang, job } = useWorkspace();
  const { fields } = fromCase(job.docs, {}, null, null);
  const shown = SHOWN.filter((k) => fields[k]);
  if (!shown.length) return null;
  return (
    <dl className="applicant" aria-label={L("Customer", "வாடிக்கையாளர்")}>
      {shown.map((key) => (
        <div key={key}>
          <dt>{detailName(key, lang)}</dt>
          <dd>
            {key === "date_of_birth"
              ? fields[key].split("-").reverse().join("-")
              : fields[key]}
          </dd>
        </div>
      ))}
    </dl>
  );
}
