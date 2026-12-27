import { Check } from "lucide-react";
import { useState } from "react";
import {
  customKeys,
  detailName,
  DETAILS,
  isHidden,
  masked,
} from "../src/lib/details";
import { rowValue, type Row } from "./matching";
import type { Desk } from "./useDesk";

const WHY = {
  changed: ["The portal shows something else", "போர்டலில் வேறு மதிப்பு உள்ளது"],
  no_option: ["Not in the portal's list", "போர்டலின் பட்டியலில் இல்லை"],
  too_long: ["Too long for this box", "இந்தக் கட்டத்துக்கு நீளம் அதிகம்"],
  missing: ["Not in the customer's details", "வாடிக்கையாளர் விவரத்தில் இல்லை"],
  unknown: ["Choose what goes here", "இங்கு வர வேண்டியதைத் தேர்வு செய்யவும்"],
} as const;
type Bad = keyof typeof WHY;
const isBad = (r: Row): boolean => r.state in WHY;

/** The boxes of the open page: what needs the operator first, the rest folded away. */
export function FormRows({ d }: { d: Desk }) {
  const { L, rows, person } = d;
  if (!rows.length || !person) return null;
  const bad = rows.filter(isBad);
  // Before filling, a missing detail is worth asking for only when the portal insists on it.
  const first = bad.filter(
    (r) => r.box.required || !["missing", "unknown"].includes(r.state),
  );
  const optional = bad.filter((r) => !first.includes(r));
  const good = rows.filter((r) => r.state === "filled");
  const waiting = rows.filter((r) => r.state === "waiting");
  // An edit while the autopilot writes would stop it halfway.
  const working = Boolean(d.busy && d.busy !== "waiting");
  return (
    <fieldset className="rows" disabled={working}>
      {first.length > 0 && (
        <section className="card" aria-label={L("Needs you", "உங்கள் கவனம் தேவை")}>
          <h2>
            {L("Needs you", "உங்கள் கவனம் தேவை")}{" "}
            <span className="count">{first.length}</span>
          </h2>
          <ul className="boxes">
            {first.map((r) => (
              <Fix key={r.box.id} d={d} r={r} />
            ))}
          </ul>
        </section>
      )}
      {optional.length > 0 && (
        <details className="card">
          <summary>
            {L(
              `Left empty, not required: ${optional.length}`,
              `காலியாக உள்ளவை, கட்டாயமில்லை: ${optional.length}`,
            )}
          </summary>
          <ul className="boxes">
            {optional.map((r) => (
              <Fix key={r.box.id} d={d} r={r} />
            ))}
          </ul>
        </details>
      )}
      {good.length > 0 && (
        <details className="card">
          <summary className="good">
            <Check aria-hidden size={16} />
            {L(
              `Filled and checked: ${good.length}`,
              `நிரப்பிச் சரிபார்த்தவை: ${good.length}`,
            )}
          </summary>
          <Plain d={d} rows={good} />
        </details>
      )}
      {waiting.length > 0 && (
        <details className="card">
          <summary>
            {L(
              `Ready to fill: ${waiting.length}`,
              `நிரப்பத் தயார்: ${waiting.length}`,
            )}
          </summary>
          <Plain d={d} rows={waiting} />
        </details>
      )}
    </fieldset>
  );
}

const nameOf = (r: Row) =>
  [r.box.mark.label || r.box.mark.hint, r.box.mark.section]
    .filter(Boolean)
    .join(", ");

function Plain({ d, rows }: { d: Desk; rows: Row[] }) {
  return (
    <ul className="boxes">
      {rows.map((r) => {
        const value = rowValue(r, d.person);
        return (
          <li key={r.box.id}>
            <button className="where" onClick={() => void d.showBox(r.box.id)}>
              {nameOf(r)}
              {r.how === "ai" && <span className="tag">AI</span>}
            </button>
            <span className="value">
              {d.prefs.hide && r.key && isHidden(r.key)
                ? masked(value)
                : value || "–"}
            </span>
            <Choose d={d} r={r} />
          </li>
        );
      })}
    </ul>
  );
}

function Fix({ d, r }: { d: Desk; r: Row }) {
  const { L } = d;
  const [text, setText] = useState("");
  const why = WHY[r.state as Bad];
  const file = r.box.type === "file";
  const store = r.state === "missing" && r.key && !r.key.startsWith("file:");
  const send = (value: string) =>
    store ? d.addDetail(r.key!, value) : d.setRow(r.box.id, { once: value });
  return (
    <li>
      <button className="where" onClick={() => void d.showBox(r.box.id)}>
        {nameOf(r)}
      </button>
      <span className="why">{L(why[0], why[1])}</span>
      {file ? (
        <button className="btn small" onClick={() => void d.openApp()}>
          {L("Add the file", "கோப்பைச் சேர்")}
        </button>
      ) : r.box.options.length ? (
        <select
          aria-label={nameOf(r)}
          value=""
          onChange={(e) => void send(e.target.value)}
        >
          <option value="">{L("Choose", "தேர்வு செய்")}</option>
          {r.box.options.map((o) => (
            <option key={o}>{o}</option>
          ))}
        </select>
      ) : (
        <form
          className="row tight"
          onSubmit={(e) => {
            e.preventDefault();
            if (text.trim()) void send(text.trim());
          }}
        >
          <input
            aria-label={nameOf(r)}
            value={text}
            maxLength={300}
            autoComplete="off"
            onChange={(e) => setText(e.target.value)}
          />
          <button
            className="btn icon"
            aria-label={L("Fill", "நிரப்பு")}
            disabled={!text.trim()}
          >
            <Check aria-hidden size={16} />
          </button>
        </form>
      )}
      <Choose d={d} r={r} />
    </li>
  );
}

/** Which detail belongs in this box. The form remembers the answer. */
function Choose({ d, r }: { d: Desk; r: Row }) {
  const { L, lang, person } = d;
  const file = r.box.type === "file";
  const keys = file
    ? person!.files.map((f) => "file:" + f.kind)
    : [...DETAILS.map((x) => x.key), ...customKeys(person!.fields)];
  if (r.key && !keys.includes(r.key)) keys.unshift(r.key);
  if (!keys.length) return null;
  return (
    <label className="with">
      <span>{L("Fill with", "நிரப்ப")}</span>
      <select
        value={r.key ?? ""}
        onChange={(e) =>
          void d.setRow(r.box.id, {
            key: e.target.value || null,
            part: r.part && e.target.value === r.key ? r.part : null,
            fixed: null,
            once: undefined,
          })
        }
      >
        <option value="">{L("Nothing", "எதுவும் வேண்டாம்")}</option>
        {keys.map((k) => (
          <option key={k} value={k}>
            {k.startsWith("file:")
              ? (person!.files.find((f) => "file:" + f.kind === k)?.name ??
                k.slice(5))
              : detailName(k, lang)}
          </option>
        ))}
      </select>
    </label>
  );
}
