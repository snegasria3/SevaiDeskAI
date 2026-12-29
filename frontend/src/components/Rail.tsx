import {
  Bot,
  CircleHelp,
  LayoutList,
  Lock,
  LogOut,
  Plus,
  Settings,
  SquarePen,
  Trash2,
  Users,
  Wallet,
  WandSparkles,
  type LucideIcon,
} from "lucide-react";
import { dayOf, waitsForYou } from "../lib/applications";
import { useWorkspace } from "../lib/workspace";
import { Kolam } from "./Kolam";
import { LanguageMenu } from "./LanguageMenu";
import { ThemeButton } from "./ThemeButton";
import { Link } from "./Link";

/** Main navigation: a side bar, or a bar at the bottom of a phone. */
export function Rail({ path }: { path: string }) {
  const {
    L,
    job,
    ai,
    session,
    door,
    saved,
    lock,
    newCase,
    setAskClear,
    isSent,
    openConflicts,
    applications,
  } = useWorkspace();
  const today = dayOf(Date.now());
  // Dates that have come. Open work is not counted, because it is on the first page.
  const due = applications.filter(
    (a) => a.status !== "open" && !a.trial && waitsForYou(a, today),
  ).length;
  const busy = Boolean(job.service || job.docs.length);
  const at = (to: string) =>
    to === "/"
      ? path === "/" || path.startsWith("/prepare")
      : path.startsWith(to) ||
        (to === "/customers" && path.startsWith("/applications"));
  const pages: [string, LucideIcon, string, string?][] = [
    ["/", Bot, L("Agent", "முகவர்")],
    ["/customers", Users, L("Customers", "வாடிக்கையாளர்")],
    ["/earnings", Wallet, L("Earnings", "வருமானம்")],
    ["/fill", SquarePen, L("Fill forms", "படிவம் நிரப்பு")],
    ["/services", LayoutList, L("Services", "சேவைகள்")],
    ["/tools", WandSparkles, L("Photo & PDF", "போட்டோ & PDF")],
    ["/settings", Settings, L("Settings", "அமைப்புகள்"), "apart"],
    ["/about", CircleHelp, L("Help", "உதவி"), "later"],
  ];
  return (
    <header className="rail">
      <Link to="/" className="brand">
        <Kolam n={2} />
        <span>
          <strong>SevaiDesk AI</strong>
          <small>{L("CSC Command Centre", "CSC கட்டுப்பாட்டு மையம்")}</small>
        </span>
      </Link>
      <button className="btn new-case" onClick={() => void newCase()}>
        <Plus aria-hidden size={17} />
        {L("New application", "புதிய விண்ணப்பம்")}
      </button>
      <nav aria-label={L("Main", "முதன்மை")}>
        {pages.map(([to, Icon, text, extra]) => (
          <Link key={to} to={to} current={at(to)} className={extra}>
            <Icon aria-hidden size={18} />
            <span>{text}</span>
            {to === "/" && openConflicts.length > 0 && (
              <span className="count">{openConflicts.length}</span>
            )}
            {to === "/customers" && due > 0 && (
              <span className="count">{due}</span>
            )}
          </Link>
        ))}
      </nav>
      <div className="rail-end">
        {busy && (
          <div className="case-now">
            <Link to={job.service ? "/prepare" : "/"}>
              {job.service
                ? L(job.service.label_en, job.service.label_ta)
                : L("Papers only", "ஆவணங்கள் மட்டும்")}
            </Link>
            <span role="status">
              {!saved
                ? L("Not saved", "சேமிக்கவில்லை")
                : saved === "failed"
                  ? L("Could not save", "சேமிக்க இயலவில்லை")
                  : saved === "saving"
                    ? L("Saving…", "சேமிக்கிறது…")
                    : L("Saved", "சேமிக்கப்பட்டது")}
            </span>
            <button
              className="btn quiet small"
              onClick={() => setAskClear(true)}
            >
              <Trash2 aria-hidden size={15} />
              {isSent ? L("Close", "மூடு") : L("Delete", "நீக்கு")}
            </button>
          </div>
        )}
        <Link
          to="/settings"
          className={"ai-now" + (ai === "live" ? " on" : "")}
        >
          <i aria-hidden />
          {ai === "live"
            ? L("AI is on", "AI இயக்கத்தில்")
            : L("AI is off", "AI நிறுத்தத்தில்")}
        </Link>
        <div className="rail-row">
          {session && (
            <button
              className="btn quiet"
              onClick={lock}
              aria-label={
                door === "cloud"
                  ? L(
                      `Sign out, ${session.account.name}`,
                      `வெளியேறு, ${session.account.name}`,
                    )
                  : L(
                      `Lock, ${session.account.name}`,
                      `பூட்டு, ${session.account.name}`,
                    )
              }
            >
              {door === "cloud" ? (
                <LogOut aria-hidden size={17} />
              ) : (
                <Lock aria-hidden size={17} />
              )}
              <span className="who">{session.account.name}</span>
            </button>
          )}
          <span className="look">
            <LanguageMenu />
            <ThemeButton />
          </span>
        </div>
      </div>
    </header>
  );
}
