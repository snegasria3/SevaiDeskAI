import { Check } from "lucide-react";
import { useState } from "react";
import { InfoBox } from "../src/components/InfoBox";
import {
  customKeys,
  detailName,
  DETAILS,
  isHidden,
  masked,
} from "../src/lib/details";
import { fileFrom } from "./files";
import { rowValue, type Row } from "./matching";
import type { Desk } from "./useDesk";

const WHY = {
  changed: ["The portal shows something else", "போர்டலில் வேறு மதிப்பு உள்ளது"],
  no_option: ["Not in the portal's list", "போர்டலின் பட்டியலில் இல்லை"],
  too_long: ["Too long for this box", "இந்தக் கட்டத்துக்கு நீளம் அதிகம்"],
  missing: ["Not in the customer's details", "வாடிக்கையாளர் விவரத்தில் இல்லை"],
  unknown: ["Choose what goes here", "இங்கு வர வேண்டியதைத் தேர்வு செய்யவும்"],
  too_big: [
    "This file cannot meet the portal's limit",
    "இந்தக் கோப்பு போர்டலின் அளவுக்குப் பொருந்தாது",
  ],
  waiting: ["Is this right?", "இது சரியா?"],
} as const;
type Bad = keyof typeof WHY;
const isBad = (r: Row): boolean =>
  r.state === "waiting" ? Boolean(r.unsure) : r.state in WHY;
/** Before filling, a missing detail is worth asking for only when the portal insists on it. */
const isUrgent = (r: Row) =>
  isBad(r) && (r.box.required || !["missing", "unknown"].includes(r.state));

/** Only the boxes that cannot be filled without the operator. */
export function NeedsYou({ d }: { d: Desk }) {
  const { L, person } = d;
  const rows = person ? d.rows.filter(isUrgent) : [];
  if (!rows.length) return null;
  return (
    <fieldset disabled={Boolean(d.busy && d.busy !== "waiting")}>
      <section className="card" aria-label={L("Needs you", "உங்கள் கவனம் தேவை")}>
        <h2>
          {L("Needs you", "உங்கள் கவனம் தேவை")}{" "}
          <span className="count">{rows.length}</span>
        </h2>
        <ul className="boxes">
          {rows.map((r) => (
            <Fix key={r.box.id} d={d} r={r} />
          ))}
        </ul>
      </section>
    </fieldset>
  );
}

/** Every other box, in one place for whoever wants to look. */
export function AllBoxes({ d }: { d: Desk }) {
  const { L, rows } = d;
  const known = (r: Row) =>
    r.state === "waiting" && !r.unsure && rowValue(r, d.person);
  const optional = rows.filter(
    (r) => !isUrgent(r) && (isBad(r) || (r.state === "waiting" && !known(r))),
  );
  const filled = rows.filter((r) => r.state === "filled");
  const waiting = rows.filter(known);
  const parts = [
    [L("Filled", "நிரம்பியவை"), filled],
    [L("Ready to fill", "நிரப்பத் தயார்"), waiting],
  ] as const;
  return (
    <details className="card">
      <summary>{L("All boxes", "எல்லாக் கட்டங்களும்")}</summary>
      {parts.map(
        ([name, list]) =>
          list.length > 0 && (
            <section key={name}>
              <h3>
                {name} <span className="count">{list.length}</span>
              </h3>
              <Plain d={d} rows={list} />
            </section>
          ),
      )}
      {optional.length > 0 && (
        <section>
          <h3>
            {L("Empty, not required", "காலியானவை, கட்டாயமில்லை")}{" "}
            <span className="count">{optional.length}</span>
          </h3>
          <ul className="boxes">
            {optional.map((r) => (
              <Fix key={r.box.id} d={d} r={r} />
            ))}
          </ul>
        </section>
      )}
      <PutHere d={d} />
    </details>
  );
}

/** For portals nobody can match: click a box there, then a detail here. */
function PutHere({ d }: { d: Desk }) {
  const { L, person, lang } = d;
  const list = Object.entries(person!.fields).filter(([, v]) => v);
  return (
    <details>
      <summary>
        {L("Put one detail in a box", "ஒரு விவரத்தை மட்டும் எழுது")}{" "}
        <InfoBox label={L("More information", "மேலும் விவரம்")}>
          {L(
            "Click a box on the portal, then choose the detail here.",
            "போர்டலில் ஒரு கட்டத்தைச் சொடுக்கி, இங்கே விவரத்தைத் தேர்வு செய்யவும்.",
          )}
        </InfoBox>
      </summary>
      <ul className="details-list">
        {list.map(([key, value]) => (
          <li key={key}>
            <button onClick={() => void d.putHere(key)}>
              <span>{detailName(key, lang)}</span>
              <strong>
                {d.prefs.hide && isHidden(key) ? masked(value) : value}
              </strong>
            </button>
          </li>
        ))}
      </ul>
    </details>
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
              {r.made && <span className="tag">{r.made}</span>}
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
  const why =
    WHY[r.state === "waiting" && !r.unsure ? "missing" : (r.state as Bad)];
  const file = r.box.type === "file";
  const guess = Boolean(r.key && d.person?.guessed?.includes(r.key));
  const store =
    (r.state === "missing" || (r.unsure && guess)) && r.key && !file;
  const send = (value: string) =>
    store ? d.addDetail(r.key!, value) : d.setRow(r.box.id, { once: value });
  return (
    <li>
      <button className="where" onClick={() => void d.showBox(r.box.id)}>
        {nameOf(r)}
      </button>
      <span className="why">{L(why[0], why[1])}</span>
      {r.unsure && (
        <button
          className="btn small"
          onClick={() => void d.setRow(r.box.id, {})}
        >
          <Check aria-hidden size={15} />
          {detailName(r.key!, d.lang)}: {rowValue(r, d.person)}
        </button>
      )}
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
    ? [...new Set(person!.files.map((f) => "file:" + (f.need ?? f.kind)))]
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
              ? (fileFrom(person, k)?.name ?? k.slice(5).replaceAll("_", " "))
              : detailName(k, lang)}
          </option>
        ))}
      </select>
    </label>
  );
}
