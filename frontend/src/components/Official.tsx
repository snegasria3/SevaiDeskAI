import { ExternalLink, FileText, TriangleAlert } from "lucide-react";
import { useEffect, useState } from "react";
import {
  api,
  type OfficialList,
  type OfficialRow,
  type OfficialService,
} from "../lib/api";
import type { Service } from "../lib/types";
import { useWorkspace } from "../lib/workspace";

type Say = (en: string, ta: string) => string;

/** Official amounts are shown as printed. Plain numbers get a rupee sign. */
export const rupees = (value: string, L: Say) =>
  /^\d+$/.test(value)
    ? `₹${value}`
    : value === "NA" || !value
      ? L("not listed", "குறிப்பிடவில்லை")
      : value;

export function LiveBadge({ live, at }: { live: boolean; at: string }) {
  const { L, lang } = useWorkspace();
  const when = new Date(at);
  const place = lang === "ta" ? "ta-IN" : "en-IN";
  return (
    <span className={"live" + (live ? "" : " saved")}>
      <i aria-hidden />
      {live
        ? L(
            `Live · read at ${when.toLocaleTimeString(place, { hour: "numeric", minute: "2-digit" })}`,
            `நேரலை · ${when.toLocaleTimeString(place, { hour: "numeric", minute: "2-digit" })}`,
          )
        : L(
            `Saved copy from ${when.toLocaleDateString(place)}`,
            `${when.toLocaleDateString(place)} அன்று சேமித்த நகல்`,
          )}
    </span>
  );
}

function Amounts({ row }: { row: OfficialRow }) {
  const { L } = useWorkspace();
  const facts = [
    [L("Service charge", "சேவைக் கட்டணம்"), rupees(row.service_charge, L)],
    [L("Department fee", "துறைக் கட்டணம்"), rupees(row.application_fee, L)],
    [L("Time", "காலம்"), row.days],
  ].filter(([, v]) => v);
  return (
    <dl className="amounts">
      {facts.map(([k, v]) => (
        <div key={k}>
          <dt>{k}</dt>
          <dd>{v}</dd>
        </div>
      ))}
    </dl>
  );
}

function Papers({ row }: { row: OfficialRow }) {
  const { L } = useWorkspace();
  if (!row.documents.length) return null;
  return (
    <details>
      <summary>
        {L(
          `Papers named on the official list (${row.documents.length})`,
          `அதிகாரப்பூர்வ பட்டியலில் உள்ள ஆவணங்கள் (${row.documents.length})`,
        )}
      </summary>
      <ol lang="en">
        {row.documents.map((d) => (
          <li key={d}>{d}</li>
        ))}
      </ol>
    </details>
  );
}

/** What the official sites say right now, beside our reviewed checklist. */
export function OfficialPanel({ service }: { service: Service }) {
  const { L } = useWorkspace();
  const [info, setInfo] = useState<OfficialService | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let current = true;
    setInfo(null);
    setFailed(false);
    api.officialService(service.id).then(
      (i) => current && setInfo(i),
      () => current && setFailed(true),
    );
    return () => void (current = false);
  }, [service.id]);
  if (failed) return null;
  if (!info)
    return (
      <div className="official loading" role="status">
        <span className="live">
          <i aria-hidden />
          {L("Reading the official pages…", "அதிகாரப்பூர்வ பக்கங்களைப் படிக்கிறது…")}
        </span>
        <span className="skeleton" />
      </div>
    );
  const changed = info.sources.filter((s) => s.state === "changed");
  const moved = info.rows.some((r) => r.changed);
  if (!info.rows.length && !info.notices.length && !info.sources.length)
    return info.site === "unreachable" ? (
      <p className="official hint">
        {L(
          "The official site did not answer just now. Try its link in a moment.",
          "அதிகாரப்பூர்வ தளம் இப்போது பதிலளிக்கவில்லை. சிறிது நேரம் கழித்து இணைப்பைத் திறக்கவும்.",
        )}
      </p>
    ) : null;
  return (
    <section className="official" aria-labelledby="official-title">
      <div className="official-head">
        <h2 id="official-title">
          {L("From the official pages", "அதிகாரப்பூர்வ பக்கங்களிலிருந்து")}
        </h2>
        <LiveBadge live={info.live} at={info.checked_at} />
      </div>
      {(changed.length > 0 || moved) && (
        <div className="notice warn">
          <TriangleAlert aria-hidden size={18} />
          <div>
            <p>
              {L(
                "An official page has changed since we reviewed this checklist. Read it before you rely on the list.",
                "இந்தப் பட்டியலைச் சரிபார்த்த பிறகு அதிகாரப்பூர்வ பக்கம் மாறியுள்ளது. முதலில் அதைப் படிக்கவும்.",
              )}
            </p>
            {changed.map((c) => {
              const source = service.sources.find((s) => s.id === c.id);
              return (
                source && (
                  <a
                    key={c.id}
                    href={source.url}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {source.anchor}
                  </a>
                )
              );
            })}
          </div>
        </div>
      )}
      {info.rows.map((row) => (
        <div key={row.department + row.name} className="official-row">
          {(info.rows.length > 1 || !service.requirements.length) && (
            <h3 lang="en">
              {row.name} <span className="spec">{row.department}</span>
            </h3>
          )}
          <Amounts row={row} />
          <Papers row={row} />
        </div>
      ))}
      {info.notices.length > 0 && (
        <>
          <h3>
            {L("Links on the official site now", "தளத்தில் இப்போது உள்ள இணைப்புகள்")}
          </h3>
          <ul className="notices">
            {info.notices.map((n) => (
              <li key={n.url}>
                <a href={n.url} target="_blank" rel="noopener noreferrer">
                  <FileText aria-hidden size={16} />
                  <span>{n.text}</span>
                </a>
              </li>
            ))}
          </ul>
        </>
      )}
      <p className="hint">
        {info.rows.length > 0 && (
          <>
            <a href={info.list_url} target="_blank" rel="noopener noreferrer">
              {L("Official e-Sevai list", "அதிகாரப்பூர்வ இ-சேவை பட்டியல்")}
            </a>
            {info.page_updated &&
              L(
                `, which says it was last updated on ${info.page_updated}. `,
                `. அந்தப் பக்கம் கடைசியாகப் புதுப்பிக்கப்பட்டது: ${info.page_updated}. `,
              )}
          </>
        )}
        {info.sources.some((s) => s.state === "same") &&
          !changed.length &&
          L(
            "The pages behind our checklist have not changed since we reviewed them.",
            "எங்கள் பட்டியலின் ஆதாரப் பக்கங்கள் மாறவில்லை.",
          )}
      </p>
    </section>
  );
}

/** Every service on the official e-Sevai list, read live and searchable. */
export function OfficialServices() {
  const { L } = useWorkspace();
  const [list, setList] = useState<OfficialList | null>(null);
  const [failed, setFailed] = useState(false);
  const [query, setQuery] = useState("");
  const [again, setAgain] = useState(0);
  useEffect(() => {
    setFailed(false);
    api.official().then(setList, () => setFailed(true));
  }, [again]);
  if (failed)
    return (
      <div className="notice bad" role="alert">
        <p>{L("The list could not be loaded.", "பட்டியலைத் திறக்க இயலவில்லை.")}</p>
        <button className="btn" onClick={() => setAgain((n) => n + 1)}>
          {L("Try again", "மீண்டும் முயல்க")}
        </button>
      </div>
    );
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const shown = list?.rows.filter((r) => {
    const text = `${r.name} ${r.department}`.toLowerCase();
    return words.every((w) => text.includes(w));
  });
  return (
    <>
      <div className="filters">
        <input
          type="search"
          aria-label={L(
            "Search the official list",
            "அதிகாரப்பூர்வ பட்டியலில் தேடு",
          )}
          placeholder={L(
            "Name or department in English",
            "ஆங்கிலத்தில் பெயர் அல்லது துறை",
          )}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        {list && <LiveBadge live={list.live} at={list.checked_at} />}
      </div>
      <p className="hint">
        {L(
          "Read from the official e-Sevai page. Charges are as printed there.",
          "அதிகாரப்பூர்வ இ-சேவை பக்கத்திலிருந்து படிக்கப்பட்டது. கட்டணங்கள் அங்கு உள்ளபடி.",
        )}{" "}
        {list && (
          <>
            {list.page_updated &&
              L(
                `The page says it was last updated on ${list.page_updated}. `,
                `அந்தப் பக்கம் கடைசியாகப் புதுப்பிக்கப்பட்டது: ${list.page_updated}. `,
              )}
            <a href={list.url} target="_blank" rel="noopener noreferrer">
              {L("Open it", "திற")} <ExternalLink aria-hidden size={14} />
            </a>
          </>
        )}
      </p>
      {!shown ? (
        <ul className="service-list" aria-busy>
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <li key={n} className="service">
              <span className="skeleton" />
            </li>
          ))}
        </ul>
      ) : (
        <>
          <p role="status">
            {L(`${shown.length} services`, `${shown.length} சேவைகள்`)}
          </p>
          <ul className="service-list official-list">
            {shown.map((r, i) => (
              <li key={i}>
                <div className="grow">
                  <strong lang="en">{r.name}</strong>
                  <p className="spec" lang="en">
                    {r.department}
                    {r.days && ` · ${r.days}`}
                  </p>
                  <Papers row={r} />
                </div>
                <span className="charge">
                  {rupees(r.service_charge, L)}
                  {/^[1-9]\d*$/.test(r.application_fee) && (
                    <small>
                      +{rupees(r.application_fee, L)} {L("fee", "கட்டணம்")}
                    </small>
                  )}
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}
