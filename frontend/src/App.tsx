import {
  CircleHelp,
  FolderOpen,
  Languages,
  LayoutList,
  Trash2,
  WandSparkles,
} from "lucide-react";
import { useEffect, useRef, type ReactNode } from "react";
import { Kolam } from "./components/Kolam";
import { go, useRoute, useWorkspace } from "./lib/workspace";
import { ERROR } from "./lib/words";
import { About } from "./pages/About";
import { Home } from "./pages/Home";
import { Prepare } from "./pages/Prepare";
import { Services } from "./pages/Services";
import { Tools } from "./pages/Tools";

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

export function App() {
  const { L, lang, setLang, job, loadError, load, setAskClear } =
    useWorkspace();
  const path = useRoute();
  const busy = Boolean(job.service || job.docs.length);
  const page = path.startsWith("/services") ? (
    <Services />
  ) : path.startsWith("/prepare") ? (
    <Prepare />
  ) : path.startsWith("/tools") ? (
    <Tools name={path.split("/")[2]} />
  ) : path.startsWith("/about") ? (
    <About />
  ) : (
    <Home />
  );
  return (
    <>
      <a className="skip" href="#main">
        {L("Skip to content", "உள்ளடக்கத்திற்குச் செல்")}
      </a>
      <header className="top">
        <div className="wrap top-in">
          <Link to="/" className="brand">
            <Kolam n={2} />
            <span>SevaiDesk AI</span>
          </Link>
          <nav aria-label={L("Main", "முதன்மை")}>
            <Link to="/services" current={path.startsWith("/services")}>
              <LayoutList aria-hidden size={19} />
              {L("Services", "சேவைகள்")}
            </Link>
            <Link to="/tools" current={path.startsWith("/tools")}>
              <WandSparkles aria-hidden size={19} />
              {L("Photo & PDF", "போட்டோ & PDF")}
            </Link>
            <Link to="/about" current={path.startsWith("/about")}>
              <CircleHelp aria-hidden size={19} />
              {L("Help", "உதவி")}
            </Link>
            {job.service && (
              <Link to="/prepare" current={path.startsWith("/prepare")}>
                <FolderOpen aria-hidden size={19} />
                {L("Current work", "நடப்பு வேலை")}
              </Link>
            )}
          </nav>
          <div className="row">
            {busy && (
              <button className="btn quiet" onClick={() => setAskClear(true)}>
                <Trash2 aria-hidden size={17} />
                <span>{L("Clear", "நீக்கு")}</span>
              </button>
            )}
            <button
              className="btn"
              lang={lang === "ta" ? "en" : "ta"}
              onClick={() => setLang(lang === "ta" ? "en" : "ta")}
            >
              <Languages aria-hidden size={18} />
              {lang === "ta" ? "English" : "தமிழ்"}
            </button>
          </div>
        </div>
      </header>
      <main id="main" className="wrap" tabIndex={-1}>
        {loadError && (
          <div className="notice bad" role="alert">
            <p>{ERROR[loadError][lang]}</p>
            <button className="btn" onClick={() => void load()}>
              {L("Try again", "மீண்டும் முயல்க")}
            </button>
          </div>
        )}
        {page}
      </main>
      <footer className="foot">
        <div className="wrap">
          {L(
            "An independent preparation tool, not a government website. Always confirm on the official site.",
            "இது அரசு இணையதளம் அல்ல; சுயாதீனத் தயாரிப்புக் கருவி. அதிகாரப்பூர்வ தளத்தில் எப்போதும் சரிபார்க்கவும்.",
          )}
        </div>
      </footer>
      <ClearDialog />
    </>
  );
}
