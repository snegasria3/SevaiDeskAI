import { CircleCheck, Download, ExternalLink } from "lucide-react";
import { Info } from "../components/Info";
import { Link } from "../components/Link";
import { Page } from "../components/Page";
import { useWorkspace } from "../lib/workspace";

const PORTALS = [
  {
    to: "/practice/certificate.html",
    en: "Income certificate, one long page",
    ta: "வருமானச் சான்றிதழ், ஒரே பக்கம்",
  },
  {
    to: "/practice/scholarship.html",
    en: "Scholarship, three pages",
    ta: "கல்வி உதவித்தொகை, மூன்று பக்கங்கள்",
  },
  {
    to: "/practice/licence.html",
    en: "Shop licence, with sign-in and CAPTCHA",
    ta: "கடை உரிமம், உள்நுழைவு மற்றும் CAPTCHA",
  },
  {
    to: "/practice/customers.csv",
    en: "Three invented customers, to import",
    ta: "மூன்று கற்பனை வாடிக்கையாளர்கள், சேர்க்க",
  },
];

/** Where the extension comes from, and forms to practise on. */
export function Fill() {
  const { L, lang, extension, customers } = useWorkspace();
  const steps = [
    L("Download and unzip it.", "பதிவிறக்கி, ZIP-ஐப் பிரிக்கவும்."),
    L(
      "Open edge://extensions or chrome://extensions and turn on Developer mode.",
      "edge://extensions அல்லது chrome://extensions திறந்து Developer mode-ஐ இயக்கவும்.",
    ),
    L(
      "Press Load unpacked and choose the sevaidesk-extension folder. Do not open the assets folder inside it.",
      "Load unpacked அழுத்தி, sevaidesk-extension கோப்புறையைத் தேர்வு செய்யவும். அதனுள் உள்ள assets-ஐத் திறக்க வேண்டாம்.",
    ),
  ];
  return (
    <Page
      title={L("Fill forms", "படிவம் நிரப்பு")}
      info={L(
        "The extension opens beside a portal and fills its form from a customer's details. Passwords, OTP, CAPTCHA and Submit stay with you.",
        "நீட்டிப்பு போர்டலின் அருகில் திறந்து, வாடிக்கையாளர் விவரங்களால் படிவத்தை நிரப்பும். கடவுச்சொல், OTP, CAPTCHA, சமர்ப்பித்தல் உங்களுடையவை.",
      )}
    >
      {extension ? (
        <div className="notice good" role="status">
          <CircleCheck aria-hidden size={18} />
          <p className="grow">
            <strong>
              {L("The extension is connected.", "நீட்டிப்பு இணைக்கப்பட்டுள்ளது.")}
            </strong>{" "}
            {L(
              "Open a portal, then press the SevaiDesk button in the browser bar.",
              "போர்டலைத் திறந்து, உலாவியின் மேற்பட்டியில் SevaiDesk பொத்தானை அழுத்தவும்.",
            )}
          </p>
        </div>
      ) : (
        <section className="panel install">
          <h2>{L("Add the extension once", "நீட்டிப்பை ஒருமுறை சேர்க்கவும்")}</h2>
          <ol>
            {steps.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ol>
          <a className="btn main" href="/sevaidesk-extension.zip" download>
            <Download aria-hidden size={16} />
            {L("Download the extension", "நீட்டிப்பைப் பதிவிறக்கு")}
          </a>
        </section>
      )}
      {!customers.length && (
        <div className="notice">
          <p>
            {L("You need a customer first.", "முதலில் ஒரு வாடிக்கையாளர் தேவை.")}
          </p>
          <Link className="btn" to="/customers">
            {L("Add a customer", "வாடிக்கையாளரைச் சேர்")}
          </Link>
        </div>
      )}
      <section className="area">
        <h2>
          {L("Practice portals", "பயிற்சிப் போர்டல்கள்")}{" "}
          <Info>
            {L(
              "Invented forms. Nothing you enter there is sent anywhere.",
              "கற்பனைப் படிவங்கள். அங்கு எழுதுவது எங்கும் அனுப்பப்படாது.",
            )}
          </Info>
        </h2>
        <ul className="panel portals">
          {PORTALS.map((p) => (
            <li key={p.to}>
              <a href={p.to} target="_blank" rel="noopener">
                {p[lang]}
                <ExternalLink aria-hidden size={16} />
              </a>
            </li>
          ))}
        </ul>
      </section>
    </Page>
  );
}
