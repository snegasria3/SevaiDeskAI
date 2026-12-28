import {
  ArrowRight,
  Download,
  FolderOpen,
  MessageCircle,
  Plus,
  Printer,
  SearchX,
} from "lucide-react";
import { useState } from "react";
import { Empty } from "../components/Empty";
import { Link } from "../components/Link";
import { Page } from "../components/Page";
import { VoiceNote } from "../components/VoiceNote";
import {
  APP_STATUS,
  daySums,
  dayOf,
  onShelf,
  receiptHtml,
  registerCsv,
  STATUSES,
  statusMessage,
  waitsForYou,
  whatsAppLink,
  tone,
  type Application,
  type Shelf,
} from "../lib/applications";
import { plain } from "../lib/details";
import { download } from "../lib/export";
import { daysText } from "../lib/limits";
import { printWindow } from "../lib/print";
import { useDialog } from "../lib/useDialog";
import { useWorkspace } from "../lib/workspace";

const day = (iso: string) => iso.split("-").reverse().join("-");
const rupees = (n: number) => "₹" + n.toLocaleString("en-IN");
/** The register: every application, where it stands, and what is still owed. */
export function Applications() {
  const { L, lang, settings, keeps, applications, newCase } = useWorkspace();
  const [query, setQuery] = useState("");
  const [shelf, setShelf] = useState<Shelf>("todo");
  const [open, setOpen] = useState<string | null>(null);
  const today = dayOf(Date.now());
  const sums = daySums(applications, today);
  const shelves: [Shelf, string][] = [
    ["todo", L("To do", "செய்ய வேண்டியவை")],
    ["sent", L("Submitted", "சமர்ப்பித்தவை")],
    ["finished", L("Handed over", "வழங்கியவை")],
    ["all", L("All", "எல்லாம்")],
  ];
  const q = plain(query);
  const found = (a: Application) =>
    !q ||
    plain([a.person, a.label_en, a.label_ta, a.number].join(" ")).includes(q);
  const shown = applications.filter(
    (a) => (q ? true : onShelf(a, shelf, today)) && found(a),
  );
  const chosen = applications.find((a) => a.id === open);
  return (
    <Page
      title={L("Applications", "விண்ணப்பங்கள்")}
      info={L(
        `Encrypted on this computer. Papers of an application are deleted ${daysText(settings.keepDays, L)} after the last change. The line stays until you delete it.`,
        `இந்தக் கணினியில் மறையாக்கம் செய்து வைக்கப்படும். கடைசி மாற்றத்திற்கு ${settings.keepDays} நாட்களுக்குப் பிறகு ஆவணங்கள் நீக்கப்படும். பதிவு, நீங்கள் நீக்கும் வரை இருக்கும்.`,
      )}
      actions={
        <button className="btn main" onClick={() => void newCase()}>
          <Plus aria-hidden size={16} />
          <span className="roomy">{L("New application", "புதிய விண்ணப்பம்")}</span>
        </button>
      }
    >
      {!keeps ? (
        <Empty
          icon={FolderOpen}
          title={L(
            "Saving is off, so nothing is kept here.",
            "சேமிப்பு நிறுத்தத்தில் உள்ளதால் இங்கு எதுவும் இல்லை.",
          )}
        >
          <Link to="/settings" className="btn main">
            {L("Open settings", "அமைப்புகளைத் திற")}
          </Link>
        </Empty>
      ) : !applications.length ? (
        <Empty
          icon={FolderOpen}
          title={L(
            "Every application you start appears here.",
            "நீங்கள் தொடங்கும் ஒவ்வொரு விண்ணப்பமும் இங்கே வரும்.",
          )}
        >
          <button className="btn main" onClick={() => void newCase()}>
            <Plus aria-hidden size={17} />
            {L("Start the first one", "முதல் விண்ணப்பத்தைத் தொடங்கு")}
          </button>
        </Empty>
      ) : (
        <>
          <dl className="panel figures">
            <div>
              <dt>{L("To do now", "இப்போது செய்ய")}</dt>
              <dd>{sums.todo}</dd>
            </div>
            <div>
              <dt>{L("Submitted today", "இன்று சமர்ப்பித்தவை")}</dt>
              <dd>{sums.sent}</dd>
            </div>
            <div>
              <dt>{L("Received today", "இன்று பெற்ற தொகை")}</dt>
              <dd>{rupees(sums.taken)}</dd>
            </div>
            <div>
              <dt>{L("Still to receive", "வர வேண்டிய தொகை")}</dt>
              <dd>{rupees(sums.owed)}</dd>
            </div>
          </dl>
          <div className="toolbar">
            <div
              className="shelves"
              role="group"
              aria-label={L("Show", "காட்டு")}
            >
              {shelves.map(([id, name]) => (
                <button
                  key={id}
                  aria-pressed={shelf === id && !q}
                  onClick={() => {
                    setQuery("");
                    setShelf(id);
                  }}
                >
                  {name}
                  <span>
                    {applications.filter((a) => onShelf(a, id, today)).length}
                  </span>
                </button>
              ))}
            </div>
            <input
              type="search"
              aria-label={L("Search applications", "விண்ணப்பங்களில் தேடு")}
              placeholder={L("Name, service or number", "பெயர், சேவை, எண்")}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            <button
              className="btn quiet"
              onClick={() =>
                download(
                  new Blob([registerCsv(applications, lang)], {
                    type: "text/csv",
                  }),
                  `sevaidesk-register-${today}.csv`,
                )
              }
            >
              <Download aria-hidden size={16} />
              {L("Save as sheet", "தாளாகச் சேமி")}
            </button>
          </div>
          {shown.length ? (
            <div className="panel case-list">
              <div className="columns" aria-hidden>
                <span>{L("Customer", "வாடிக்கையாளர்")}</span>
                <span>{L("Number", "எண்")}</span>
                <span>{L("Status", "நிலை")}</span>
                <span>{L("Date", "தேதி")}</span>
              </div>
              <ul>
                {shown.slice(0, 200).map((a) => (
                  <Row key={a.id} a={a} onOpen={() => setOpen(a.id)} />
                ))}
              </ul>
            </div>
          ) : (
            <Empty
              icon={SearchX}
              title={L("Nothing here right now.", "இப்போது இங்கு எதுவும் இல்லை.")}
            />
          )}
        </>
      )}
      {chosen && (
        <Record key={chosen.id} a={chosen} onClose={() => setOpen(null)} />
      )}
    </Page>
  );
}

function Row({ a, onOpen }: { a: Application; onOpen: () => void }) {
  const { L, lang, openCase } = useWorkspace();
  const today = dayOf(Date.now());
  const ready = a.status === "open" && a.total > 0 && a.done === a.total;
  const late = a.status === "sent" && waitsForYou(a, today);
  return (
    <li>
      <button className="case-open" onClick={onOpen}>
        <span className="two-line">
          <strong>
            {a.person || L("No name yet", "பெயர் இன்னும் இல்லை")}
            {a.trial && <span className="tag">{L("Practice", "பயிற்சி")}</span>}
          </strong>
          <span>
            {L(a.label_en, a.label_ta) ||
              L("No service chosen", "சேவை தேர்வு செய்யவில்லை")}
          </span>
        </span>
        <span className="num">
          {a.number ??
            (a.status === "open" && a.total > 0
              ? L(
                  `${a.done} of ${a.total} ready`,
                  `${a.total}-இல் ${a.done} தயார்`,
                )
              : "–")}
        </span>
        <span>
          <span className={"tag" + (ready ? " good" : tone(a.status))}>
            {ready
              ? L("Ready to submit", "சமர்ப்பிக்கத் தயார்")
              : APP_STATUS[a.status][lang]}
          </span>
        </span>
        <span className={"quiet-text" + (late ? " late" : "")}>
          {a.status === "sent" && a.due
            ? L(`Ask on ${day(a.due)}`, `${day(a.due)} கேட்க`)
            : day(dayOf(a.sent ?? a.at))}
        </span>
      </button>
      {a.gone ? (
        <span />
      ) : (
        <button className="btn small" onClick={() => void openCase(a.id)}>
          {a.status === "open" ? L("Continue", "தொடர்") : L("Open", "திற")}
          <ArrowRight aria-hidden size={15} />
        </button>
      )}
    </li>
  );
}

/** One application: status, number, dates and money, and what to tell the customer. */
function Record({ a, onClose }: { a: Application; onClose: () => void }) {
  const {
    L,
    lang,
    session,
    customers,
    changeApplication,
    deleteApplication,
    startFor,
  } = useWorkspace();
  const [draft, setDraft] = useState(a);
  const [sure, setSure] = useState(false);
  const set = (part: Partial<Application>) => setDraft({ ...draft, ...part });
  const customer = customers.find((c) => c.id === a.customer);
  const shop =
    session?.account.centre || session?.account.name || "SevaiDesk AI";
  const text = statusMessage(draft, shop, lang);
  return (
    <dialog
      className="wide sheet"
      aria-labelledby="app-title"
      {...useDialog(onClose)}
    >
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault();
          void changeApplication(a.id, draft);
          onClose();
        }}
      >
        <header className="two-line">
          <h2 id="app-title">
            {a.person || L("No name yet", "பெயர் இன்னும் இல்லை")}
          </h2>
          <span>{L(a.label_en, a.label_ta)}</span>
        </header>
        <fieldset>
          <legend>{L("Where does it stand?", "எந்த நிலையில் உள்ளது?")}</legend>
          <div className="choices steps">
            {STATUSES.map((s) => (
              <label key={s}>
                <input
                  type="radio"
                  name="status"
                  checked={draft.status === s}
                  onChange={() => set({ status: s })}
                />
                {APP_STATUS[s][lang]}
              </label>
            ))}
          </div>
        </fieldset>
        <div className="fields">
          <label>
            {L("Application number", "விண்ணப்ப எண்")}
            <input
              autoComplete="off"
              maxLength={40}
              value={draft.number ?? ""}
              onChange={(e) => set({ number: e.target.value || undefined })}
            />
          </label>
          {draft.status !== "open" && (
            <label>
              {L("Ask the office again on", "அலுவலகத்தில் மீண்டும் கேட்க")}
              <input
                type="date"
                value={draft.due ?? ""}
                onChange={(e) => set({ due: e.target.value || undefined })}
              />
            </label>
          )}
          <label>
            {L("Your charge (₹)", "உங்கள் கட்டணம் (₹)")}
            <input
              inputMode="numeric"
              maxLength={6}
              value={draft.charge ?? ""}
              onChange={(e) =>
                set({
                  charge: +e.target.value.replace(/\D/g, "") || undefined,
                })
              }
            />
          </label>
          <label className="check">
            <input
              type="checkbox"
              disabled={!draft.charge}
              checked={Boolean(draft.paid)}
              onChange={(e) =>
                set({ paid: e.target.checked ? Date.now() : undefined })
              }
            />
            {L("Paid", "செலுத்தியாயிற்று")}
          </label>
        </div>
        <section className="tell">
          <p>{text}</p>
          <div className="row">
            <a
              className="btn small"
              href={whatsAppLink(text, customer?.fields.mobile)}
              target="_blank"
              rel="noopener noreferrer"
            >
              <MessageCircle aria-hidden size={15} />
              {L("Open in WhatsApp", "WhatsApp-இல் திற")}
            </a>
            <button
              type="button"
              className="btn small"
              onClick={() => printWindow().show(receiptHtml(draft, shop, lang))}
            >
              <Printer aria-hidden size={15} />
              {L("Print a receipt", "ரசீது அச்சிடு")}
            </button>
          </div>
          <VoiceNote application={draft} />
        </section>
        <div className="row end">
          {sure ? (
            <button
              type="button"
              className="btn danger"
              autoFocus
              onBlur={() => setSure(false)}
              onClick={() => {
                void deleteApplication(a.id);
                onClose();
              }}
            >
              {L("Delete for good", "நிரந்தரமாக நீக்கு")}
            </button>
          ) : (
            <button
              type="button"
              className="btn quiet"
              onClick={() => setSure(true)}
            >
              {L("Delete", "நீக்கு")}
            </button>
          )}
          {customer && (
            <button
              type="button"
              className="btn"
              onClick={() => {
                onClose();
                void startFor(customer);
              }}
            >
              {L("New for this customer", "இவருக்குப் புதியது")}
            </button>
          )}
          <button className="btn main">{L("Save", "சேமி")}</button>
        </div>
      </form>
    </dialog>
  );
}
