import {
  Activity as ActivityIcon,
  Bot,
  CircleHelp,
  FolderOpen,
  Languages,
  LayoutList,
  Lock,
  LogIn,
  Plus,
  Settings as Gear,
  Trash2,
  WandSparkles,
  type LucideIcon,
} from "lucide-react";
import { useEffect, useRef, type ReactNode } from "react";
import { Kolam } from "./components/Kolam";
import { go, useRoute, useWorkspace } from "./lib/workspace";
import { ERROR } from "./lib/words";
import { About } from "./pages/About";
import { Activity } from "./pages/Activity";
import { Cases } from "./pages/Cases";
import { Services } from "./pages/Services";
import { SettingsPage } from "./pages/Settings";
import { SignIn } from "./pages/SignIn";
import { Tools } from "./pages/Tools";
import { Workspace } from "./pages/Workspace";

export function Link({
  to,
  children,
  className,
  current,
}: {
  to: string;
  children: ReactNode;
  className?: string;
  current?: boolean;
}) {
  return (
    <a
      href={to}
      className={className}
      aria-current={current ? "page" : undefined}
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
        e.preventDefault();
        go(to);
      }}
    >
      {children}
    </a>
  );
}

function ClearDialog() {
  const { L, askClear, setAskClear, clear } = useWorkspace();
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (askClear) dialog.current?.showModal();
    else dialog.current?.close();
  }, [askClear]);
  return (
    <dialog
      ref={dialog}
      onClose={() => setAskClear(false)}
      aria-labelledby="clear-title"
    >
      <h2 id="clear-title">
        {L("Clear this customer's work?", "இந்த வாடிக்கையாளரின் விவரங்களை நீக்கவா?")}
      </h2>
      <p>
        {L(
          "All files, answers and prepared copies in this tab will be removed. Files you already downloaded stay on your computer.",
          "இந்தப் பக்கத்தில் உள்ள கோப்புகள், பதில்கள், தயாரித்த நகல்கள் அனைத்தும் நீக்கப்படும். ஏற்கனவே பதிவிறக்கியவை உங்கள் கணினியில் இருக்கும்.",
        )}
      </p>
      <div className="row end">
        <button className="btn" onClick={() => setAskClear(false)}>
          {L("Keep working", "தொடர்ந்து வேலை செய்")}
        </button>
        <button
          className="btn danger"
          onClick={() => {
            clear();
            go("/");
          }}
        >
          {L("Clear everything", "அனைத்தையும் நீக்கு")}
        </button>
      </div>
    </dialog>
  );
}

function Rail({ path }: { path: string }) {
  const {
    L,
    lang,
    setLang,
    job,
    ai,
    session,
    saved,
    lock,
    newCase,
    setAskClear,
    openConflicts,
  } = useWorkspace();
  const busy = Boolean(job.service || job.docs.length);
  const at = (to: string) =>
    to === "/"
      ? path === "/" || path.startsWith("/prepare")
      : path.startsWith(to);
  const pages: [string, LucideIcon, string, string?][] = [
    ["/", Bot, L("Agent", "முகவர்")],
    ["/cases", FolderOpen, L("Cases", "பணிகள்")],
    ["/services", LayoutList, L("Services", "சேவைகள்")],
    ["/tools", WandSparkles, L("Photo & PDF", "போட்டோ & PDF")],
    ["/activity", ActivityIcon, L("Activity", "செயல்பாடு"), "later"],
    ["/settings", Gear, L("Settings", "அமைப்புகள்")],
    ["/about", CircleHelp, L("Help", "உதவி"), "later"],
  ];
  return (
    <header className="rail">
      <Link to="/" className="brand">
        <Kolam n={2} />
        <span>SevaiDesk AI</span>
      </Link>
      <button className="btn new-case" onClick={() => void newCase()}>
        <Plus aria-hidden size={18} />
        {L("New case", "புதிய பணி")}
      </button>
      <nav aria-label={L("Main", "முதன்மை")}>
        {pages.map(([to, Icon, text, extra]) => (
          <Link key={to} to={to} current={at(to)} className={extra}>
            <Icon aria-hidden size={19} />
            <span>{text}</span>
            {to === "/" && openConflicts.length > 0 && (
              <span className="count">{openConflicts.length}</span>
            )}
          </Link>
        ))}
      </nav>
      <div className="rail-end">
        {busy && (
          <div className="case-now">
            <strong>
              {job.service
                ? L(job.service.label_en, job.service.label_ta)
                : L("Papers only", "ஆவணங்கள் மட்டும்")}
            </strong>
            <span role="status">
              {saved === "off"
                ? L("In this tab only", "இந்தப் பக்கத்தில் மட்டும்")
                : saved === "failed"
                  ? L("Could not save", "சேமிக்க இயலவில்லை")
                  : saved === "saving"
                    ? L("Saving…", "சேமிக்கிறது…")
                    : L("Saved, encrypted", "குறியாக்கி சேமிக்கப்பட்டது")}
            </span>
            <button
              className="btn quiet small"
              onClick={() => setAskClear(true)}
            >
              <Trash2 aria-hidden size={15} />
              {L("Clear", "நீக்கு")}
            </button>
          </div>
        )}
        <Link to="/settings" className={"ai-now " + ai}>
          <i aria-hidden />
          {ai === "live"
            ? L("AI is on", "AI இயக்கத்தில்")
            : L("AI is off", "AI நிறுத்தத்தில்")}
        </Link>
        <div className="rail-row">
          {session ? (
            <button
              className="btn quiet"
              onClick={lock}
              aria-label={L(
                `Lock, ${session.account.name}`,
                `பூட்டு, ${session.account.name}`,
              )}
            >
              <Lock aria-hidden size={17} />
              <span className="who">{session.account.name}</span>
            </button>
          ) : (
            <Link to="/signin" className="btn quiet">
              <LogIn aria-hidden size={17} />
              {L("Sign in", "உள்நுழை")}
            </Link>
          )}
          <button
            className="btn quiet"
            lang={lang === "ta" ? "en" : "ta"}
            onClick={() => setLang(lang === "ta" ? "en" : "ta")}
          >
            <Languages aria-hidden size={17} />
            {lang === "ta" ? "English" : "தமிழ்"}
          </button>
        </div>
      </div>
    </header>
  );
}

export function App() {
  const { L, lang, loadError, load } = useWorkspace();
  const path = useRoute();
  const page = path.startsWith("/services") ? (
    <Services />
  ) : path.startsWith("/tools") ? (
    <Tools name={path.split("/")[2]} />
  ) : path.startsWith("/about") ? (
    <About />
  ) : path.startsWith("/cases") ? (
    <Cases />
  ) : path.startsWith("/activity") ? (
    <Activity />
  ) : path.startsWith("/settings") ? (
    <SettingsPage />
  ) : path.startsWith("/signin") ? (
    <SignIn />
  ) : null;
  const failed = loadError && (
    <div className="notice bad" role="alert">
      <p>{ERROR[loadError][lang]}</p>
      <button className="btn" onClick={() => void load()}>
        {L("Try again", "மீண்டும் முயல்க")}
      </button>
    </div>
  );
  return (
    <>
      <a className="skip" href="#main">
        {L("Skip to content", "உள்ளடக்கத்திற்குச் செல்")}
      </a>
      <Rail path={path} />
      <main id="main" className={page ? "page" : "work"} tabIndex={-1}>
        {failed}
        {page ?? <Workspace />}
        <footer className="foot">
          {L(
            "An independent preparation tool, not a government website. Always confirm on the official site.",
            "இது அரசு இணையதளம் அல்ல; சுயாதீனத் தயாரிப்புக் கருவி. அதிகாரப்பூர்வ தளத்தில் எப்போதும் சரிபார்க்கவும்.",
          )}
        </footer>
      </main>
      <ClearDialog />
    </>
  );
}
