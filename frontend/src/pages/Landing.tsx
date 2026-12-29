import {
  ArrowRight,
  Crop,
  FileSearch,
  ListChecks,
  LockKeyhole,
  MonitorSmartphone,
  ShieldCheck,
  UserRoundCheck,
} from "lucide-react";
import type { ReactNode } from "react";
import { Demo } from "../components/Demo";
import { Kolam } from "../components/Kolam";
import { LanguageMenu } from "../components/LanguageMenu";
import { Link } from "../components/Link";
import { ThemeButton } from "../components/ThemeButton";
import { LANGS } from "../lib/lang";
import { useWorkspace } from "../lib/workspace";

/** The mark and the two names of the app. */
export function Brand() {
  const { L } = useWorkspace();
  return (
    <Link to="/" className="brand">
      <Kolam n={2} />
      <span>
        <strong>SevaiDesk AI</strong>
        <small>{L("CSC Command Centre", "CSC கட்டுப்பாட்டு மையம்")}</small>
      </span>
    </Link>
  );
}

/** What the app is, for somebody who has not signed in yet. */
export function Landing() {
  const { L, lang, change, catalogue } = useWorkspace();
  const checked = catalogue
    .filter((s) => s.coverage !== "directory_only")
    // What works in every state comes first.
    .sort((a, b) => Number(Boolean(a.state)) - Number(Boolean(b.state)));
  const jobs: [ReactNode, string, string][] = [
    [
      <ListChecks />,
      L("Applications", "விண்ணப்பங்கள்"),
      L(
        "Asks the right questions first, then lists the papers, the cost and the steps.",
        "முதலில் தேவையான கேள்விகள். பிறகு ஆவணங்கள், கட்டணம், படிகள்.",
      ),
    ],
    [
      <FileSearch />,
      L("Documents", "ஆவணங்கள்"),
      L(
        "Reads every paper and shows a name or date that does not match.",
        "ஒவ்வோர் ஆவணத்தையும் படித்து, பொருந்தாத பெயரையும் தேதியையும் காட்டும்.",
      ),
    ],
    [
      <Crop />,
      L("Photo & PDF", "போட்டோ & PDF"),
      L(
        "Cuts photos and signatures and fits them to the size of the portal.",
        "புகைப்படம், கையொப்பத்தை வெட்டி, போர்ட்டல் கேட்கும் அளவுக்கு மாற்றும்.",
      ),
    ],
    [
      <MonitorSmartphone />,
      L("Portal filling", "போர்ட்டல் நிரப்புதல்"),
      L(
        "Fills the form beside you in the browser and waits for the OTP.",
        "உலாவியில் உங்கள் அருகிலேயே படிவத்தை நிரப்பி, OTP-க்குக் காத்திருக்கும்.",
      ),
    ],
  ];
  const steps = [
    [
      L("Say what the customer needs", "வாடிக்கையாளருக்குத் தேவையானதைச் சொல்லுங்கள்"),
      L(
        "Type or speak, in Tamil, English or both.",
        "தமிழ், ஆங்கிலம் அல்லது இரண்டும் கலந்து எழுதலாம், பேசலாம்.",
      ),
    ],
    [
      L("Answer two or three questions", "இரண்டு மூன்று கேள்விகளுக்குப் பதில்"),
      L(
        "Age, an earlier card, a registration. The checklist depends on them.",
        "வயது, முந்தைய அட்டை, பதிவு. பட்டியல் இவற்றைப் பொறுத்தது.",
      ),
    ],
    [
      L("Add the papers in any order", "ஆவணங்களை எந்த வரிசையிலும் சேர்க்கவும்"),
      L(
        "They are read, straightened and fitted. You decide about every difference.",
        "அவை படிக்கப்பட்டு, நேராக்கப்பட்டு, அளவாக்கப்படும். வேறுபாடுகளை நீங்களே முடிவு செய்வீர்கள்.",
      ),
    ],
    [
      L("Check, pay and submit", "சரிபார்த்து, கட்டணம் செலுத்தி, சமர்ப்பிக்கவும்"),
      L(
        "The form is filled. Password, OTP, CAPTCHA and payment stay with you.",
        "படிவம் நிரம்பியிருக்கும். கடவுச்சொல், OTP, CAPTCHA, கட்டணம் உங்களிடமே.",
      ),
    ],
  ];
  const promises: [ReactNode, string, string][] = [
    [
      <LockKeyhole />,
      L("Customers stay on your computer", "வாடிக்கையாளர் விவரம் உங்கள் கணினியில்"),
      L(
        "They are encrypted there. Our server keeps nothing about them.",
        "அங்கேயே மறையாக்கம் செய்யப்படும். எங்கள் சர்வர் எதையும் சேமிக்காது.",
      ),
    ],
    [
      <ShieldCheck />,
      L("Every rule has its source", "ஒவ்வொரு விதிக்கும் ஆதாரம்"),
      L(
        "Rules come from official pages, with a link and the date we checked.",
        "விதிகள் அதிகாரப்பூர்வ பக்கங்களிலிருந்து. இணைப்பும், சரிபார்த்த தேதியும் இருக்கும்.",
      ),
    ],
    [
      <UserRoundCheck />,
      L("You decide", "முடிவு உங்களுடையது"),
      L(
        "AI points out a difference. Only you can settle it.",
        "AI வேறுபாட்டைக் காட்டும். அதை முடிவு செய்வது நீங்கள் மட்டுமே.",
      ),
    ],
  ];
  return (
    <div className="landing">
      <header className="landing-nav">
        <Brand />
        <nav aria-label={L("On this page", "இந்தப் பக்கத்தில்")}>
          <a href="#features">{L("Features", "வசதிகள்")}</a>
          <a href="#how">{L("How it works", "செயல்படும் விதம்")}</a>
          <a href="#services">{L("Services", "சேவைகள்")}</a>
          <a href="#trust">{L("Trust & privacy", "நம்பிக்கை & தனியுரிமை")}</a>
        </nav>
        <div className="landing-actions">
          <ThemeButton />
          <LanguageMenu />
          <Link className="btn" to="/signin">
            {L("Sign in", "உள்நுழை")}
          </Link>
        </div>
      </header>
      <main>
        <section className="hero">
          <div>
            <h1>
              {L(
                "One workspace for every CSC centre.",
                "ஒவ்வொரு CSC மையத்திற்கும் ஒரே பணியிடம்.",
              )}
            </h1>
            <p>
              {L(
                "An AI agent for e-Sevai and CSC operators. It asks, reads the papers, prepares the files and fills the portal. You check and submit.",
                "இ-சேவை, CSC ஆபரேட்டர்களுக்கான AI முகவர். கேட்கும், ஆவணங்களைப் படிக்கும், கோப்புகளைத் தயாரிக்கும், போர்ட்டலை நிரப்பும். நீங்கள் சரிபார்த்துச் சமர்ப்பிக்கலாம்.",
              )}
            </p>
            <div className="hero-actions">
              <Link className="btn main big" to="/signin">
                {L("Get started", "தொடங்கு")}
                <ArrowRight aria-hidden size={18} />
              </Link>
              <a className="btn big" href="#how">
                {L("See how it works", "எப்படிச் செயல்படுகிறது")}
              </a>
            </div>
            <div
              className="langs"
              role="group"
              aria-label={L("Language of this page", "இந்தப் பக்கத்தின் மொழி")}
            >
              {LANGS.map((l) => (
                <button
                  key={l.id}
                  type="button"
                  lang={l.id}
                  aria-pressed={lang === l.id}
                  onClick={() => change({ lang: l.id })}
                >
                  {l.name}
                </button>
              ))}
            </div>
          </div>
          <Demo />
        </section>
        <section id="features" className="jobs-strip">
          <h2 className="unseen">{L("Features", "வசதிகள்")}</h2>
          <ul>
            {jobs.map(([icon, title, text]) => (
              <li key={title}>
                {icon}
                <h3>{title}</h3>
                <p>{text}</p>
              </li>
            ))}
          </ul>
        </section>
        <section id="how" className="part">
          <h2>
            {L(
              "One application, from the first question to the submit button",
              "ஒரு விண்ணப்பம்: முதல் கேள்வியிலிருந்து சமர்ப்பிப்பு வரை",
            )}
          </h2>
          <ol className="path">
            {steps.map(([title, text]) => (
              <li key={title}>
                <h3>{title}</h3>
                <p>{text}</p>
              </li>
            ))}
          </ol>
        </section>
        <section id="services" className="part services-part">
          <div>
            <h2>{L("Checked services", "சரிபார்த்த சேவைகள்")}</h2>
            <p>
              {L(
                "Each has a checklist from its official page. For the others, the app opens the official site of your state.",
                "ஒவ்வொன்றுக்கும் அதிகாரப்பூர்வ பக்கத்திலிருந்து பட்டியல் உண்டு. மற்றவற்றுக்கு உங்கள் மாநிலத்தின் அதிகாரப்பூர்வ தளம் திறக்கும்.",
              )}
            </p>
          </div>
          <ul>
            {checked.map((s) => (
              <li key={s.id}>
                {L(s.label_en, s.label_ta)}
                <span>
                  {s.state === "TN"
                    ? L("Tamil Nadu", "தமிழ்நாடு")
                    : L("All India", "இந்தியா முழுவதும்")}
                </span>
              </li>
            ))}
          </ul>
        </section>
        <section id="trust" className="trust">
          <h2>{L("Trust & privacy", "நம்பிக்கை & தனியுரிமை")}</h2>
          <ul>
            {promises.map(([icon, title, text]) => (
              <li key={title}>
                {icon}
                <h3>{title}</h3>
                <p>{text}</p>
              </li>
            ))}
          </ul>
        </section>
        <section className="last-call">
          <h2>
            {L(
              "Try it with ten invented customers",
              "பத்து கற்பனை வாடிக்கையாளர்களுடன் பயிற்சி செய்யுங்கள்",
            )}
          </h2>
          <Link className="btn main big" to="/signin">
            {L("Get started", "தொடங்கு")}
            <ArrowRight aria-hidden size={18} />
          </Link>
        </section>
      </main>
      <footer className="landing-foot">
        <span>SevaiDesk AI</span>
        <span>
          {L(
            "Not a government website. Made for operators.",
            "இது அரசு இணையதளம் அல்ல. ஆபரேட்டர்களுக்காக உருவாக்கப்பட்டது.",
          )}
        </span>
        <span>{L("Runs on Sarvam AI", "Sarvam AI-இல் இயங்குகிறது")}</span>
      </footer>
    </div>
  );
}
