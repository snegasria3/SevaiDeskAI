import { useMemo, useState } from "react";
import { Link } from "../components/Link";
import { OfficialServices } from "../components/Official";
import { ServiceRow } from "../components/ServiceRow";
import { useRoute } from "../lib/router";
import { useWorkspace } from "../lib/workspace";

export function Services() {
  const { L, catalogue, categories } = useWorkspace();
  const area = useRoute().split("/")[2] ?? "";
  const [query, setQuery] = useState("");
  const [only, setOnly] = useState(false);
  const shown = useMemo(() => {
    const words = query
      .normalize("NFC")
      .toLowerCase()
      .split(/\s+/)
      .filter(Boolean);
    return catalogue.filter((s) => {
      const text = [
        s.label_en,
        s.label_ta,
        s.official_code,
        s.authority,
        ...s.aliases,
      ]
        .join(" ")
        .normalize("NFC")
        .toLowerCase();
      return (
        (!area || s.category === area) &&
        (!only || s.coverage !== "directory_only") &&
        words.every((w) => text.includes(w))
      );
    });
  }, [catalogue, query, area, only]);
  const official = area === "official";
  const head = (
    <>
      <h1>{L("Services", "சேவைகள்")}</h1>
      <nav className="tabs" aria-label={L("Lists", "பட்டியல்கள்")}>
        <Link to="/services" current={!official}>
          {L("Prepared here", "இங்கு தயாரிப்பவை")}
        </Link>
        <Link to="/services/official" current={official}>
          {L("Full official e-Sevai list", "முழு இ-சேவை பட்டியல்")}
        </Link>
      </nav>
    </>
  );
  if (official)
    return (
      <>
        {head}
        <OfficialServices />
      </>
    );
  return (
    <>
      {head}
      <div className="filters">
        <input
          type="search"
          aria-label={L("Search services", "சேவைகளைத் தேடு")}
          placeholder={L(
            "Search in Tamil or English",
            "தமிழ் அல்லது ஆங்கிலத்தில் தேடவும்",
          )}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <label className="check">
          <input
            type="checkbox"
            checked={only}
            onChange={(e) => setOnly(e.target.checked)}
          />
          {L("Only with a checked document list", "ஆவணப் பட்டியல் உள்ளவை மட்டும்")}
        </label>
      </div>
      <nav className="chips" aria-label={L("Areas", "பிரிவுகள்")}>
        <Link to="/services" current={!area}>
          {L("All", "அனைத்தும்")}
        </Link>
        {categories.map((c) => (
          <Link key={c.id} to={"/services/" + c.id} current={area === c.id}>
            {L(c.label_en, c.label_ta)}
          </Link>
        ))}
      </nav>
      <p className="hint" role="status">
        {L(`${shown.length} services`, `${shown.length} சேவைகள்`)}
      </p>
      {categories.map((c) => {
        const items = shown.filter((s) => s.category === c.id);
        return (
          items.length > 0 && (
            <section key={c.id} aria-labelledby={"area-" + c.id}>
              <h2 id={"area-" + c.id}>{L(c.label_en, c.label_ta)}</h2>
              <ul className="service-list two">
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
