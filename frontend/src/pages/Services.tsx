import { ExternalLink, SearchX } from "lucide-react";
import { useMemo, useState } from "react";
import { Empty } from "../components/Empty";
import { Link } from "../components/Link";
import { OfficialServices } from "../components/Official";
import { Page } from "../components/Page";
import { ServiceRow } from "../components/ServiceRow";
import { go, useRoute } from "../lib/router";
import { useWorkspace } from "../lib/workspace";

const plain = (text: string) => text.normalize("NFC").toLowerCase();

export function Services() {
  const { L, region } = useWorkspace();
  // The live list belongs to Tamil Nadu. Every other state has its own portal.
  const own = region?.id === "TN";
  const official = useRoute() === "/services/official" && own;
  return (
    <Page title={L("Services", "சேவைகள்")}>
      <nav className="tabs" aria-label={L("Lists", "பட்டியல்கள்")}>
        <Link to="/services" current={!official}>
          {L("SevaiDesk services", "எங்கள் சேவைகள்")}
        </Link>
        {own ? (
          <Link to="/services/official" current={official}>
            {L("Official e-Sevai list", "அதிகாரப்பூர்வ பட்டியல்")}
          </Link>
        ) : (
          region?.portal && (
            <a
              href={region.portal.url}
              target="_blank"
              rel="noopener noreferrer"
            >
              {L(`Portal of ${region.en}`, `${region.ta} மாநிலத்தின் போர்டல்`)}
              <ExternalLink aria-hidden size={14} />
            </a>
          )
        )}
      </nav>
      {official ? <OfficialServices /> : <Catalogue />}
    </Page>
  );
}

function Catalogue() {
  const { L, offered, categories, region } = useWorkspace();
  const area = useRoute().split("/")[2] ?? "";
  const [query, setQuery] = useState("");
  const shown = useMemo(() => {
    const words = plain(query).split(/\s+/).filter(Boolean);
    return offered.filter((s) => {
      const text = plain(
        [
          s.label_en,
          s.label_ta,
          s.official_code,
          s.authority,
          ...s.aliases,
        ].join(" "),
      );
      return (
        (!area || s.category === area) && words.every((w) => text.includes(w))
      );
    });
  }, [offered, query, area]);
  const used = categories.filter((c) =>
    offered.some((s) => s.category === c.id),
  );
  return (
    <>
      <div className="toolbar">
        <input
          type="search"
          aria-label={L("Search services", "சேவைகளைத் தேடு")}
          placeholder={L("Search services", "சேவைகளைத் தேடு")}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <select
          aria-label={L("Category", "பிரிவு")}
          value={area}
          onChange={(e) =>
            go(e.target.value ? "/services/" + e.target.value : "/services")
          }
        >
          <option value="">{L("All categories", "எல்லாப் பிரிவுகளும்")}</option>
          {used.map((c) => (
            <option key={c.id} value={c.id}>
              {L(c.label_en, c.label_ta)}
            </option>
          ))}
        </select>
        <span className="quiet-text" role="status">
          {L(
            `${shown.length} ${shown.length === 1 ? "service" : "services"}`,
            `${shown.length} சேவைகள்`,
          )}
        </span>
      </div>
      {!shown.length && offered.length > 0 && (
        <Empty
          icon={SearchX}
          title={L("No service matches.", "பொருத்தமான சேவை இல்லை.")}
        >
          {region?.id === "TN" && (
            <Link className="btn" to="/services/official">
              {L("Search the official list", "அதிகாரப்பூர்வ பட்டியலில் தேடு")}
            </Link>
          )}
        </Empty>
      )}
      {used.map((c) => {
        const items = shown.filter((s) => s.category === c.id);
        return (
          items.length > 0 && (
            <section key={c.id} className="area" aria-labelledby={"in-" + c.id}>
              <h2 id={"in-" + c.id}>
                {L(c.label_en, c.label_ta)} <span>{items.length}</span>
              </h2>
              <ul className="panel service-list">
                {items.map((s) => (
                  <ServiceRow key={s.id} s={s} />
                ))}
              </ul>
            </section>
          )
        );
      })}
    </>
  );
}
