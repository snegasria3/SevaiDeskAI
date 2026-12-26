import {
  ArrowRight,
  Baby,
  BriefcaseBusiness,
  FileCheck2,
  GraduationCap,
  HandCoins,
  IdCard,
  IndianRupee,
  Landmark,
  MapPinned,
  PencilLine,
  ScrollText,
  ShieldCheck,
  Sprout,
  Store,
  Users,
  Vote,
  type LucideIcon,
} from "lucide-react";
import { useState } from "react";
import { Link } from "../App";
import { Assistant } from "../components/Assistant";
import { AskBox } from "../components/Ask";
import { FilePick } from "../components/FilePick";
import { Kolam } from "../components/Kolam";
import { coverageText, ServiceRow } from "../components/ServiceRow";
import { api } from "../lib/api";
import type { ServiceSummary } from "../lib/types";
import { errorCode, go, useWorkspace } from "../lib/workspace";
import { ERROR } from "../lib/words";
import { TOOL_LIST } from "./toolList";

const COMMON: [string, LucideIcon][] = [
  ["income", IndianRupee],
  ["community", Users],
  ["nativity", Landmark],
  ["first-graduate", GraduationCap],
  ["old-age", HandCoins],
  ["duplicate-sslc", ScrollText],
  ["pan-new", IdCard],
  ["voter-registration", Vote],
];
const AREA_ICONS: Record<string, LucideIcon> = {
  certificates: ScrollText,
  exams: PencilLine,
  welfare: HandCoins,
  education: GraduationCap,
  identity: IdCard,
  family: Baby,
  property: MapPinned,
  employment: BriefcaseBusiness,
  business: Store,
  agriculture: Sprout,
};

/** Shows once what the app does to a phone photo: find the page, straighten it, shrink it. */
function Demo() {
  return (
    <div className="demo" aria-hidden>
      <Kolam n={4} className="demo-kolam" />
      <div className="demo-paper">
        <b />
        <i />
        <i />
        <i />
        <i className="short" />
        <span />
      </div>
      <span className="demo-scan" />
      <span className="demo-size from">2.4 MB</span>
      <span className="demo-size to">
        <FileCheck2 size={18} /> 48 KB
      </span>
    </div>
  );
}

export function Home() {
  const {
    L,
    lang,
    ai,
    catalogue,
    categories,
    ask,
    thinking,
    messages,
    openService,
    setToolTarget,
    setIncoming,
  } = useWorkspace();
  const [found, setFound] = useState<ServiceSummary[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function keywords(text: string) {
    setBusy(true);
    setError(null);
    try {
      const result = await api.search(text);
      if (result.services.length === 1 && !result.tool)
        await openService(result.services[0].id);
      else if (result.tool && !result.services.length) {
        setToolTarget(result.tool.target_kb ?? null);
        go("/tools/" + result.tool.tool);
      } else setFound(result.services);
    } catch (e) {
      setError(errorCode(e));
    } finally {
      setBusy(false);
    }
  }
  async function submit(text: string) {
    setFound(null);
    // If AI cannot answer, plain search still gives the operator a way forward.
    if (ai !== "live" || (await ask(text))) await keywords(text);
  }
  const examples = [
    L("Income certificate", "வருமானச் சான்றிதழ்"),
    L("New PAN card", "புதிய பான் கார்டு"),
    L("Photo under 50 KB", "போட்டோ 50 KB"),
  ];
  return (
    <>
      <section className="hero">
        <div className="hero-text">
          <h1>
            {L(
              "Right papers, right size, the first time",
              "சரியான ஆவணம், சரியான அளவு, முதல் முறையிலேயே",
            )}
          </h1>
          <p className="lead">
            {L(
              "Say what the customer needs. Get the checklist, clean their papers, and catch mistakes before they apply.",
              "வாடிக்கையாளருக்கு என்ன வேண்டும் என்று சொல்லுங்கள். ஆவணப் பட்டியலைப் பெற்று, கோப்புகளைச் சீராக்கி, தவறுகளை முன்பே கண்டுபிடியுங்கள்.",
            )}
          </p>
          <AskBox
            busy={busy || thinking}
            onSubmit={(t) => void submit(t)}
            label={L("What do you need?", "என்ன வேண்டும்?")}
            placeholder={L("Which application?", "எந்த விண்ணப்பம்?")}
            submit={L("Find", "தேடு")}
          />
          <ul className="examples" aria-label={L("Examples", "உதாரணங்கள்")}>
            {examples.map((e) => (
              <li key={e}>
                <button
                  disabled={busy || thinking}
                  onClick={() => void submit(e)}
                >
                  {e}
                </button>
              </li>
            ))}
          </ul>
        </div>
        <Demo />
      </section>
      {error && (
        <p className="error" role="alert">
          {ERROR[error][lang]}
        </p>
      )}
      {(messages.length > 0 || ai === "locked") && <Assistant />}
      {found && (
        <div className="results" role="status">
          {found.length ? (
            <>
              <h2>{L("Which one do you mean?", "இவற்றில் எது?")}</h2>
              <ul className="service-list">
                {found.map((s) => (
                  <ServiceRow key={s.id} s={s} />
                ))}
              </ul>
            </>
          ) : (
            <p>
              {L("Nothing matched. ", "பொருத்தமான சேவை இல்லை. ")}
              <Link to="/services/official">
                {L(
                  "Search the full official e-Sevai list",
                  "முழு அதிகாரப்பூர்வ இ-சேவை பட்டியலில் தேடவும்",
                )}
              </Link>
            </p>
          )}
        </div>
      )}

      <section className="quick-fix" aria-labelledby="fix">
        <div>
          <h2 id="fix">
            {L("Just need a file fixed?", "கோப்பை மட்டும் சரிசெய்ய வேண்டுமா?")}
          </h2>
          <p className="lead">
            {L(
              "Drop any photo, scan or PDF. It is straightened, brightened and brought under the size limit on this computer.",
              "எந்தப் போட்டோ, ஸ்கேன், PDF-ஐயும் விடவும். நேராக்கி, வெளிச்சம் கூட்டி, அளவு வரம்பிற்குள் இந்தக் கணினியிலேயே கொண்டு வரும்.",
            )}
          </p>
        </div>
        <FilePick
          label={L("Fix my files", "கோப்புகளைச் சரிசெய்")}
          onFiles={(files) => {
            setIncoming(files);
            go("/tools/fix");
          }}
        />
      </section>

      <section aria-labelledby="common">
        <div className="section-head">
          <h2 id="common">{L("Often needed", "அடிக்கடி தேவைப்படுபவை")}</h2>
          <Link to="/services" className="more">
            {L("All services", "அனைத்து சேவைகள்")}
            <ArrowRight aria-hidden size={17} />
          </Link>
        </div>
        <ul className="cards">
          {COMMON.flatMap(([id, Icon]) => {
            const s = catalogue.find((x) => x.id === id);
            return s ? (
              <li key={id}>
                <button
                  className="card service"
                  onClick={() =>
                    openService(s.id).catch((e) => setError(errorCode(e)))
                  }
                >
                  <Icon aria-hidden size={24} />
                  <strong>{L(s.label_en, s.label_ta)}</strong>
                  <span>{s.official_code ?? coverageText(s, L)}</span>
                </button>
              </li>
            ) : (
              []
            );
          })}
        </ul>
      </section>

      <section aria-labelledby="quick">
        <div className="section-head">
          <h2 id="quick">
            {L("Photo and PDF tools", "போட்டோ மற்றும் PDF கருவிகள்")}
          </h2>
        </div>
        <ul className="tool-grid">
          {TOOL_LIST.filter((t) => t.id !== "fix").map((t) => (
            <li key={t.id}>
              <Link to={"/tools/" + t.id}>
                <t.icon aria-hidden size={22} />
                <span>{t[lang]}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="areas">
        <div className="section-head">
          <h2 id="areas">{L("Browse by area", "பிரிவு வாரியாக")}</h2>
        </div>
        <ul className="areas">
          {categories.map((c) => {
            const Icon = AREA_ICONS[c.id] ?? ScrollText;
            return (
              <li key={c.id}>
                <Link to={"/services/" + c.id}>
                  <Icon aria-hidden size={18} />
                  {L(c.label_en, c.label_ta)}
                </Link>
              </li>
            );
          })}
        </ul>
      </section>

      <section className="promise">
        <ShieldCheck aria-hidden size={28} />
        <p>
          <strong>
            {L(
              "The customer's files stay on this computer.",
              "வாடிக்கையாளரின் கோப்புகள் இந்தக் கணினியிலேயே இருக்கும்.",
            )}
          </strong>{" "}
          {L(
            "Only a page you choose to have read is sent, after you agree. You submit on the official site yourself.",
            "நீங்கள் சம்மதித்துத் தேர்ந்தெடுக்கும் பக்கம் மட்டுமே வாசிக்க அனுப்பப்படும். அதிகாரப்பூர்வ தளத்தில் நீங்களே சமர்ப்பிக்க வேண்டும்.",
          )}
        </p>
      </section>
    </>
  );
}
