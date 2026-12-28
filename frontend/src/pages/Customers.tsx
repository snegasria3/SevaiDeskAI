import {
  ArrowRight,
  ClipboardPaste,
  Download,
  FileSpreadsheet,
  Pencil,
  Plus,
  SearchX,
  SquarePen,
  Users,
} from "lucide-react";
import { useState } from "react";
import { Empty } from "../components/Empty";
import { Info } from "../components/Info";
import { Link } from "../components/Link";
import { Page } from "../components/Page";
import { Record } from "../components/Record";
import {
  APP_STATUS,
  daySums,
  dayOf,
  registerCsv,
  tone,
  waitsForYou,
  type Application,
  type Shelf,
} from "../lib/applications";
import { clientsOf, shownClients, type Client } from "../lib/clients";
import {
  fromRows,
  readExcel,
  readRows,
  sameCustomer,
  toCsv,
} from "../lib/customers";
import {
  CUSTOM,
  customKeys,
  detailName,
  DETAILS,
  isHidden,
  masked,
  type Customer,
} from "../lib/details";
import { download } from "../lib/export";
import { go } from "../lib/router";
import { useDialog } from "../lib/useDialog";
import { useWorkspace } from "../lib/workspace";

const day = (iso: string) => iso.split("-").reverse().join("-");
const rupees = (n: number) => "₹" + n.toLocaleString("en-IN");
const FIRST = ["name", "father_name", "mobile", "date_of_birth", "gender"];
const fresh = (): Customer => ({
  id: crypto.randomUUID(),
  at: Date.now(),
  fields: {},
  files: [],
});

/** Everyone the centre works for, and where their applications stand. */
export function Customers() {
  const { L, lang, customers, applications, keeps, newCase } = useWorkspace();
  const [query, setQuery] = useState("");
  const [shelf, setShelf] = useState<Shelf>("all");
  const [editing, setEditing] = useState<Customer | null>(null);
  const [opened, setOpened] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);
  const today = dayOf(Date.now());
  const sums = daySums(applications, today);
  const all = clientsOf(customers, applications, today);
  const shown = shownClients(all, shelf, query, today);
  const chosen = applications.find((a) => a.id === opened);
  const shelves: [Shelf, string][] = [
    ["all", L("All", "எல்லாம்")],
    ["todo", L("To do", "செய்ய வேண்டியவை")],
    ["sent", L("Submitted", "சமர்ப்பித்தவை")],
    ["finished", L("Handed over", "வழங்கியவை")],
  ];
  const save = (text: string, name: string) =>
    download(new Blob([text], { type: "text/csv" }), name);
  const figures: [string, string, string?][] = [
    [L("To do now", "இப்போது செய்ய"), String(sums.todo)],
    [
      L("Submitted today", "இன்று சமர்ப்பித்தவை"),
      String(sums.sent),
      sums.practised
        ? L(`and ${sums.practised} for practice`, `பயிற்சி ${sums.practised}`)
        : undefined,
    ],
    [L("Received today", "இன்று பெற்ற தொகை"), rupees(sums.taken)],
    [L("Still to receive", "வர வேண்டிய தொகை"), rupees(sums.owed)],
  ];
  return (
    <Page
      title={L("Customers", "வாடிக்கையாளர்கள்")}
      info={L(
        "Customers and their applications, encrypted on this computer until you delete them. The extension uses them to fill forms while you are signed in.",
        "வாடிக்கையாளர்களும் அவர்களின் விண்ணப்பங்களும், நீங்கள் நீக்கும் வரை இந்தக் கணினியில் மறையாக்கம் செய்து வைக்கப்படும். நீங்கள் உள்நுழைந்திருக்கும் போது நீட்டிப்பு இவற்றைக் கொண்டு படிவம் நிரப்பும்.",
      )}
      actions={
        <>
          <button className="btn" onClick={() => setImporting(true)}>
            <FileSpreadsheet aria-hidden size={16} />
            <span className="roomy">
              {L("Import a sheet", "தாளிலிருந்து சேர்")}
            </span>
          </button>
          <button className="btn main" onClick={() => setEditing(fresh())}>
            <Plus aria-hidden size={16} />
            <span className="roomy">
              {L("Add customer", "வாடிக்கையாளரைச் சேர்")}
            </span>
          </button>
        </>
      }
    >
      {!keeps && (
        <p className="notice warn">
          <span className="grow">
            {L(
              "Saving is off. This list is gone when you close the page.",
              "சேமிப்பு நிறுத்தத்தில் உள்ளது. பக்கத்தை மூடினால் இந்தப் பட்டியல் போய்விடும்.",
            )}
          </span>
          <Link to="/settings">{L("Settings", "அமைப்புகள்")}</Link>
        </p>
      )}
      {!all.length ? (
        <Empty
          icon={Users}
          title={L(
            "Customers come here by themselves when you start an application.",
            "விண்ணப்பம் தொடங்கியதும் வாடிக்கையாளர்கள் தாமாகவே இங்கு வருவார்கள்.",
          )}
        >
          <button className="btn main" onClick={() => void newCase()}>
            <Plus aria-hidden size={17} />
            {L("Start an application", "விண்ணப்பத்தைத் தொடங்கு")}
          </button>
        </Empty>
      ) : (
        <>
          {applications.length > 0 && (
            <dl className="panel figures">
              {figures.map(([name, value, small]) => (
                <div key={name}>
                  <dt>{name}</dt>
                  <dd>
                    {value} {small && <small>{small}</small>}
                  </dd>
                </div>
              ))}
            </dl>
          )}
          <div className="toolbar">
            <div
              className="shelves"
              role="group"
              aria-label={L("Show", "காட்டு")}
            >
              {shelves.map(([id, name]) => (
                <button
                  key={id}
                  aria-pressed={shelf === id && !query}
                  onClick={() => {
                    setQuery("");
                    setShelf(id);
                  }}
                >
                  {name}
                  <span>{shownClients(all, id, "", today).length}</span>
                </button>
              ))}
            </div>
            <input
              type="search"
              aria-label={L("Search customers", "வாடிக்கையாளரைத் தேடு")}
              placeholder={L(
                "Name, mobile, service or number",
                "பெயர், கைபேசி, சேவை, எண்",
              )}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            <span className="row tight">
              <button
                className="btn quiet"
                onClick={() =>
                  save(
                    toCsv(customers, (k) => detailName(k, lang)),
                    "sevaidesk-customers.csv",
                  )
                }
              >
                <Download aria-hidden size={16} />
                {L("Back up", "காப்பு நகல்")}
              </button>
              <button
                className="btn quiet"
                onClick={() =>
                  save(
                    registerCsv(applications, lang),
                    `sevaidesk-register-${today}.csv`,
                  )
                }
              >
                <FileSpreadsheet aria-hidden size={16} />
                {L("Register", "பதிவேடு")}
              </button>
              <Info>
                {L(
                  "Back up saves the customers, Register saves the applications with money, both as sheets. They are not encrypted, so keep them safe.",
                  "காப்பு நகல் வாடிக்கையாளர்களையும், பதிவேடு விண்ணப்பங்களையும் தொகையையும் தாளாகச் சேமிக்கும். இவை மறையாக்கம் செய்யப்படாதவை, பாதுகாப்பாக வைக்கவும்.",
                )}
              </Info>
            </span>
          </div>
          {shown.length ? (
            <div className="panel client-list">
              <div className="columns" aria-hidden>
                <span>{L("Customer", "வாடிக்கையாளர்")}</span>
                <span>{L("Application", "விண்ணப்பம்")}</span>
                <span>{L("Status", "நிலை")}</span>
                <span>{L("Date", "தேதி")}</span>
              </div>
              <ul>
                {shown.slice(0, 200).map((c) => (
                  <Row
                    key={c.id}
                    c={c}
                    today={today}
                    onOpen={() =>
                      c.customer
                        ? setEditing(c.customer)
                        : setOpened(c.apps[0].id)
                    }
                    onRecord={() => setOpened(c.apps[0].id)}
                  />
                ))}
              </ul>
            </div>
          ) : (
            <Empty
              icon={SearchX}
              title={
                query
                  ? L("No customer matches.", "பொருத்தமான வாடிக்கையாளர் இல்லை.")
                  : L("Nothing here right now.", "இப்போது இங்கு எதுவும் இல்லை.")
              }
            />
          )}
        </>
      )}
      {editing && (
        <Editor
          key={editing.id}
          c={editing}
          onClose={() => setEditing(null)}
          onRecord={(id) => {
            setEditing(null);
            setOpened(id);
          }}
        />
      )}
      {chosen && (
        <Record key={chosen.id} a={chosen} onClose={() => setOpened(null)} />
      )}
      {importing && <Import onClose={() => setImporting(false)} />}
    </Page>
  );
}

/** One person. The name opens their record, the status opens the application. */
function Row({
  c,
  today,
  onOpen,
  onRecord,
}: {
  c: Client;
  today: string;
  onOpen: () => void;
  onRecord: () => void;
}) {
  const { L, lang, startFor, openCase } = useWorkspace();
  const a = c.apps[0] as Application | undefined;
  const more = c.apps.length - 1;
  const practice = c.customer?.trial ?? a?.trial;
  const ready = a?.status === "open" && a.total > 0 && a.done === a.total;
  const late = a?.status === "sent" && waitsForYou(a, today);
  const unfinished = a && !a.gone && a.status === "open";
  return (
    <li>
      <button className="case-open" onClick={onOpen}>
        <span className="two-line">
          <strong>
            {c.name || L("No name yet", "பெயர் இன்னும் இல்லை")}
            {practice && <span className="tag">{L("Practice", "பயிற்சி")}</span>}
          </strong>
          <span className="num">
            {c.customer?.fields.mobile || c.customer?.fields.village}
          </span>
        </span>
      </button>
      {a ? (
        <button className="case-open app" onClick={onRecord}>
          <span className="two-line">
            <span className="what">
              {L(a.label_en, a.label_ta) ||
                L("No service chosen", "சேவை தேர்வு செய்யவில்லை")}
              {more > 0 && (
                <span className="tag">{L(`+${more} more`, `+${more}`)}</span>
              )}
            </span>
            <span className="num">
              {a.number ??
                (a.status === "open" && a.total > 0
                  ? L(
                      `${a.done} of ${a.total} ready`,
                      `${a.total}-இல் ${a.done} தயார்`,
                    )
                  : "")}
            </span>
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
      ) : (
        <span className="quiet-text no-app">
          {L("No application yet", "விண்ணப்பம் இன்னும் இல்லை")}
        </span>
      )}
      {unfinished ? (
        <button className="btn small" onClick={() => void openCase(a.id)}>
          {L("Continue", "தொடர்")}
          <ArrowRight aria-hidden size={15} />
        </button>
      ) : c.customer ? (
        <button
          className="btn small"
          onClick={() => void startFor(c.customer!)}
        >
          <Plus aria-hidden size={15} />
          {L("New", "புதியது")}
        </button>
      ) : (
        <span />
      )}
    </li>
  );
}

function Editor({
  c,
  onClose,
  onRecord,
}: {
  c: Customer;
  onClose: () => void;
  onRecord: (application: string) => void;
}) {
  const {
    L,
    lang,
    customers,
    saveCustomers,
    removeCustomer,
    chooseCustomer,
    applications,
  } = useWorkspace();
  const [sure, setSure] = useState(false);
  const mine = applications.filter((a) => a.customer === c.id);
  const [fields, setFields] = useState(c.fields);
  const [files, setFiles] = useState(c.files);
  const [title, setTitle] = useState("");
  const [open, setOpen] = useState<string[]>([]);
  const known = customers.some((x) => x.id === c.id);
  const set = (key: string, value: string) =>
    setFields((f) => ({ ...f, [key]: value }));
  const twin = known ? null : sameCustomer(customers, { ...c, fields });
  const input = (key: string) => {
    const d = DETAILS.find((x) => x.key === key);
    const hide = isHidden(key) && !open.includes(key) && Boolean(fields[key]);
    return (
      <label key={key}>
        {detailName(key, lang)}
        {hide ? (
          <button
            type="button"
            className="btn hidden-value"
            onClick={() => setOpen((o) => [...o, key])}
          >
            {masked(fields[key])}
          </button>
        ) : (
          <input
            type={d?.type === "date" ? "date" : "text"}
            inputMode={
              d?.type === "tel" || d?.type === "number" ? "numeric" : undefined
            }
            autoComplete="off"
            maxLength={300}
            required={key === "name"}
            value={fields[key] ?? ""}
            onChange={(e) => set(key, e.target.value)}
          />
        )}
      </label>
    );
  };
  const rest = DETAILS.map((d) => d.key).filter((k) => !FIRST.includes(k));
  return (
    <dialog
      className="wide sheet"
      aria-labelledby="client-title"
      {...useDialog(onClose)}
    >
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault();
          const kept = Object.fromEntries(
            Object.entries(fields).flatMap(([k, v]) =>
              v.trim() ? [[k, v.trim()]] : [],
            ),
          );
          const guessed = c.guessed?.filter((k) => kept[k] === c.fields[k]);
          void saveCustomers([
            { ...c, at: Date.now(), fields: kept, files, guessed },
          ]);
          onClose();
        }}
      >
        <h2 id="client-title">
          {known ? c.fields.name : L("New customer", "புதிய வாடிக்கையாளர்")}
        </h2>
        {twin && (
          <p className="notice warn">
            {L(
              "This customer is already in your list.",
              "இந்த வாடிக்கையாளர் ஏற்கனவே பட்டியலில் உள்ளார்.",
            )}
          </p>
        )}
        {mine.length > 0 && (
          <ul className="mine">
            {mine.slice(0, 12).map((a) => (
              <li key={a.id}>
                <button type="button" onClick={() => onRecord(a.id)}>
                  <span className="grow">{L(a.label_en, a.label_ta)}</span>
                  <span className="num">{a.number}</span>
                  <span className={"tag" + tone(a.status)}>
                    {APP_STATUS[a.status][lang]}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
        <div className="fields">{FIRST.map(input)}</div>
        <details open={known}>
          <summary>{L("Address and more", "முகவரி மற்றும் பிற")}</summary>
          <div className="fields">
            {[...rest, ...customKeys(fields)].map(input)}
          </div>
          <div className="row">
            <input
              className="grow"
              aria-label={L("Name of another detail", "வேறு விவரத்தின் பெயர்")}
              placeholder={L(
                "Another detail, such as Shop ID",
                "வேறு விவரம், எ.கா. கடை எண்",
              )}
              maxLength={60}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
            <button
              type="button"
              className="btn"
              disabled={!title.trim()}
              onClick={() => {
                set(CUSTOM + title.trim(), "");
                setTitle("");
              }}
            >
              <Plus aria-hidden size={16} />
              {L("Add", "சேர்")}
            </button>
          </div>
        </details>
        {files.length > 0 && (
          <ul className="file-chips">
            {files.map((f) => (
              <li key={f.id} className="tag">
                {f.name}
                <button
                  type="button"
                  aria-label={L(`Remove ${f.name}`, `${f.name} நீக்கு`)}
                  onClick={() => setFiles((all) => all.filter((x) => x !== f))}
                >
                  ×
                </button>
              </li>
            ))}
          </ul>
        )}
        <AddFile
          onAdd={(f) =>
            setFiles((all) => [...all.filter((x) => x.name !== f.name), f])
          }
        />
        <div className="row end">
          {known && (
            <button
              type="button"
              className={"btn " + (sure ? "danger" : "quiet")}
              onBlur={() => setSure(false)}
              onClick={() => {
                if (!sure) return setSure(true);
                void removeCustomer(c.id);
                onClose();
              }}
            >
              {sure
                ? L("Delete for good", "நிரந்தரமாக நீக்கு")
                : L("Delete", "நீக்கு")}
            </button>
          )}
          {known && (
            <button
              type="button"
              className="btn"
              onClick={() => {
                void chooseCustomer(c.id);
                go("/fill");
              }}
            >
              <SquarePen aria-hidden size={15} />
              {L("Fill a form", "படிவம் நிரப்பு")}
            </button>
          )}
          <button type="button" className="btn" onClick={onClose}>
            {L("Cancel", "ரத்து")}
          </button>
          <button className="btn main" disabled={!fields.name?.trim()}>
            {known ? (
              <Pencil aria-hidden size={16} />
            ) : (
              <Plus aria-hidden size={16} />
            )}
            {L("Save customer", "வாடிக்கையாளரைச் சேமி")}
          </button>
        </div>
      </form>
    </dialog>
  );
}

function AddFile({ onAdd }: { onAdd: (f: Customer["files"][number]) => void }) {
  const { L, kindName } = useWorkspace();
  const [kind, setKind] = useState("photo");
  const [big, setBig] = useState(false);
  const kinds = [
    "photo",
    "signature",
    "address_proof",
    "aadhaar",
    "ration_card",
    "income_certificate",
    "community_certificate",
    "birth_certificate",
    "mark_sheet",
    "bank_passbook",
  ];
  return (
    <div className="row">
      <select
        className="grow"
        aria-label={L("Kind of file", "கோப்பின் வகை")}
        value={kind}
        onChange={(e) => setKind(e.target.value)}
      >
        {kinds.map((k) => (
          <option key={k} value={k}>
            {kindName(k)}
          </option>
        ))}
      </select>
      <span className="pick-small">
        <input
          id="client-file"
          className="file-input"
          type="file"
          accept="image/jpeg,image/png,application/pdf"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            setBig(Boolean(file && file.size > 2_500_000));
            if (!file || file.size > 2_500_000) return;
            const end = file.name.split(".").pop()!.toLowerCase();
            onAdd({
              id: `${kind}-${file.size}`,
              name: `${kind}.${end}`,
              kind,
              blob: file,
            });
          }}
        />
        <label className="btn" htmlFor="client-file">
          {L("Add a file", "கோப்பைச் சேர்")}
        </label>
      </span>
      {big && (
        <p className="error" role="alert">
          {L(
            "Over 2.5 MB. Make it smaller in Photo & PDF first.",
            "2.5 MB-க்கு மேல் உள்ளது. முதலில் போட்டோ & PDF-இல் சிறிதாக்கவும்.",
          )}
        </p>
      )}
    </div>
  );
}

function Import({ onClose }: { onClose: () => void }) {
  const { L, lang, customers, saveCustomers } = useWorkspace();
  const [found, setFound] = useState<ReturnType<typeof fromRows> | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const take = (rows: string[][]) => {
    const result = fromRows(rows.slice(0, 5_001));
    setFailed(!result.customers.length);
    setFound(result.customers.length ? result : null);
  };
  async function open(file: File) {
    setFailed(false);
    try {
      take(
        /\.xlsx$/i.test(file.name)
          ? await readExcel(new Uint8Array(await file.arrayBuffer()))
          : readRows(await file.text()),
      );
    } catch {
      setFound(null);
      setFailed(true);
    }
  }
  async function add() {
    setBusy(true);
    // A customer who is already here gets the new details instead of a second entry.
    await saveCustomers(
      found!.customers.map((c) => {
        const old = sameCustomer(customers, c);
        return old
          ? { ...old, at: Date.now(), fields: { ...old.fields, ...c.fields } }
          : c;
      }),
    );
    onClose();
  }
  return (
    <dialog
      className="wide sheet"
      aria-labelledby="import-title"
      {...useDialog(onClose)}
    >
      <h2 id="import-title">
        {L("Import a sheet", "தாளிலிருந்து சேர்")}{" "}
        <Info>
          {L(
            "The first row must name the columns, such as Name, Mobile, District. From Google Sheets, select the cells, copy, and paste here.",
            "முதல் வரிசையில் பெயர், கைபேசி, மாவட்டம் போன்ற தலைப்புகள் இருக்க வேண்டும். Google Sheets-இல் கட்டங்களைத் தேர்ந்து நகலெடுத்து இங்கே ஒட்டவும்.",
          )}
        </Info>
      </h2>
      {!found ? (
        <>
          <span className="pick-small">
            <input
              id="sheet-file"
              className="file-input"
              type="file"
              accept=".csv,.tsv,.xlsx,text/csv"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (file) void open(file);
              }}
            />
            <label className="btn main" htmlFor="sheet-file">
              <FileSpreadsheet aria-hidden size={16} />
              {L("Choose Excel or CSV", "Excel அல்லது CSV")}
            </label>
          </span>
          <label className="paste">
            <span>
              <ClipboardPaste aria-hidden size={16} />
              {L(
                "Or paste rows from Google Sheets",
                "அல்லது Google Sheets வரிசைகளை ஒட்டவும்",
              )}
            </span>
            <textarea
              rows={4}
              value=""
              onChange={() => undefined}
              onPaste={(e) => {
                e.preventDefault();
                take(readRows(e.clipboardData.getData("text/plain")));
              }}
            />
          </label>
          {failed && (
            <p className="error" role="alert">
              {L(
                "No customers found. The first row needs a Name column.",
                "வாடிக்கையாளர்கள் இல்லை. முதல் வரிசையில் பெயர் தலைப்பு தேவை.",
              )}
            </p>
          )}
        </>
      ) : (
        <>
          <p role="status">
            <strong>
              {L(
                `${found.customers.length} customers found.`,
                `${found.customers.length} வாடிக்கையாளர்கள் கிடைத்தனர்.`,
              )}
            </strong>
          </p>
          <ul className="file-chips">
            {found.columns.map((c) => (
              <li
                key={c.key}
                className={"tag" + (c.key.startsWith(CUSTOM) ? "" : " good")}
              >
                {c.key.startsWith(CUSTOM)
                  ? c.title
                  : `${c.title} → ${detailName(c.key, lang)}`}
              </li>
            ))}
          </ul>
          {found.refused.length > 0 && (
            <p className="notice warn">
              {L(
                `Left out: ${found.refused.join(", ")}. SevaiDesk never keeps passwords.`,
                `சேர்க்கப்படவில்லை: ${found.refused.join(", ")}. SevaiDesk கடவுச்சொற்களை வைத்திருக்காது.`,
              )}
            </p>
          )}
        </>
      )}
      <div className="row end">
        <button className="btn" onClick={onClose}>
          {L("Cancel", "ரத்து")}
        </button>
        {found && (
          <button
            className="btn main"
            disabled={busy}
            onClick={() => void add()}
          >
            {L("Add them", "சேர்")}
          </button>
        )}
      </div>
    </dialog>
  );
}
