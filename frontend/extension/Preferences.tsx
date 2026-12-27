import { Trash2 } from "lucide-react";
import type { Desk } from "./useDesk";

export function Preferences({ d }: { d: Desk }) {
  const { L, prefs, change } = d;
  const switches = [
    ["next", L("Press “Next” by itself", "“அடுத்து” தானாக அழுத்து")],
    [
      "submit",
      L("Submit after my CAPTCHA or OTP", "CAPTCHA அல்லது OTP-க்குப் பின் சமர்ப்பி"),
    ],
    [
      "hide",
      L("Hide Aadhaar, PAN and phone numbers", "ஆதார், PAN, கைபேசி எண்களை மறை"),
    ],
    ["slow", L("Slow portal, wait longer", "மெதுவான போர்டல், அதிகம் காத்திரு")],
    ["typing", L("Type letter by letter", "எழுத்து எழுத்தாக எழுது")],
  ] as const;
  return (
    <>
      <section className="card">
        <h2>{L("Settings", "அமைப்புகள்")}</h2>
        {switches.map(([key, name]) => (
          <label key={key} className="check">
            <input
              type="checkbox"
              checked={prefs[key]}
              onChange={(e) => void change({ [key]: e.target.checked })}
            />
            {name}
          </label>
        ))}
        <label className="field">
          {L("Put the customer away after", "வாடிக்கையாளரை மூடும் நேரம்")}
          <select
            value={prefs.forget}
            onChange={(e) => void change({ forget: Number(e.target.value) })}
          >
            {[10, 30, 60].map((m) => (
              <option key={m} value={m}>
                {L(`${m} minutes`, `${m} நிமிடம்`)}
              </option>
            ))}
            <option value={0}>{L("Never", "வேண்டாம்")}</option>
          </select>
        </label>
      </section>
      {d.forms.length > 0 && (
        <details className="card">
          <summary>
            {L(
              `Forms I know: ${d.forms.length}`,
              `தெரிந்த படிவங்கள்: ${d.forms.length}`,
            )}
          </summary>
          <ul className="jobs">
            {d.forms.map((f) => (
              <li key={f.id}>
                <span className="two">
                  <strong>{f.title}</strong>
                  <span>{new URL(f.origin).hostname}</span>
                </span>
                <button
                  className="btn icon quiet"
                  aria-label={L(`Forget ${f.title}`, `${f.title} மற`)}
                  onClick={() => void d.removeForm(f.id)}
                >
                  <Trash2 aria-hidden size={16} />
                </button>
              </li>
            ))}
          </ul>
        </details>
      )}
    </>
  );
}
