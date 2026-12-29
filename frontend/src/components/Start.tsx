import { ArrowRight, Check, FileText, GraduationCap, Image, LayoutList, MonitorSmartphone } from "lucide-react";
import type { ReactNode } from "react";
import type { ToolName } from "../lib/api";
import { daySums, dayOf } from "../lib/applications";
import { useWorkspace } from "../lib/workspace";
import { TOOL_LIST } from "../pages/tools/toolList";
import { DropArea } from "./DropArea";
import { Kolam } from "./Kolam";
import { Link } from "./Link";
import { ServiceChips } from "./ServiceChips";
import { inLang } from "../lib/lang";

/** The photo and print jobs a counter gets most. */
const QUICK: ToolName[] = [
  "sheet",
  "newcard",
  "print",
  "compress",
  "cover",
  "letter",
];

/** The first screen of the day: ask, or press one of the usual things. */
export function Start({
  composer,
  onJob,
}: {
  composer: ReactNode;
  onJob: (tool: ToolName) => void;
}) {
  const { L, lang, applications } = useWorkspace();
  const sums = daySums(applications, dayOf(Date.now()));
  const real = applications.some((a) => !a.trial);
  return (
    <DropArea className="start">
      <div className="workspace-dashboard">
        <div className="dashboard-main">
          <div className="workspace-welcome">
            <div>
              <span className="eyebrow"><Kolam n={2} /> {L("Agent workspace", "முகவர் பணியிடம்")}</span>
              <h1>{L("What can I help you do today?", "இன்று உங்களுக்கு என்ன உதவி வேண்டும்?")}</h1>
              <p>{L("Guide an application, check documents or prepare a portal form in one clear flow.", "விண்ணப்பத்தை வழிநடத்துங்கள், ஆவணங்களைச் சரிபாருங்கள் அல்லது படிவத்தைத் தயாரியுங்கள்.")}</p>
            </div>
            <span className="operator-status"><i /> {L("Ready", "தயார்")}</span>
          </div>
          <div className="quick-actions" aria-label={L("Quick actions", "விரைவு செயல்கள்")}>
            <Link to="/services" className="quick-action green"><FileText aria-hidden /><strong>{L("Guide an application", "விண்ணப்பத்தை வழிநடத்து")}</strong><span>{L("Checklist and official sources", "பட்டியல் மற்றும் அதிகாரப்பூர்வ ஆதாரங்கள்")}</span></Link>
            <Link to="/fill" className="quick-action blue"><MonitorSmartphone aria-hidden /><strong>{L("Fill a portal form", "போர்ட்டல் படிவம் நிரப்பு")}</strong><span>{L("Operator-controlled practice flow", "ஆபரேட்டர் கட்டுப்பாட்டில் பயிற்சி")}</span></Link>
            <Link to="/tools" className="quick-action amber"><Image aria-hidden /><strong>{L("Work on documents", "ஆவணங்களில் வேலை செய்")}</strong><span>{L("Photo, PDF and print tools", "போட்டோ, PDF மற்றும் அச்சு")}</span></Link>
          </div>
          <div className="dashboard-composer">{composer}</div>
          <section className="usual dashboard-section">
            <div className="section-line"><h2>{L("Common applications", "பொதுவான விண்ணப்பங்கள்")}</h2><Link to="/services">{L("View all", "அனைத்தையும் பார்")}</Link></div>
            <ServiceChips grid />
          </section>
          <section className="usual dashboard-section">
            <div className="section-line"><h2>{L("Photo and PDF tools", "போட்டோ மற்றும் PDF கருவிகள்")}</h2><Link to="/tools">{L("View all", "அனைத்தையும் பார்")}</Link></div>
            <div className="replies grid jobs">
              {QUICK.map((id) => { const t = TOOL_LIST.find((x) => x.id === id)!; return <button key={id} className="btn" onClick={() => onJob(id)}><t.icon aria-hidden size={18} />{inLang(lang, t)}</button>; })}
            </div>
          </section>
        </div>
        <aside className="workspace-aside">
          <div className="side-card">
            <div className="side-title"><div><span className="side-kicker">{L("Today", "இன்று")}</span><h2>{L("Context & checklist", "சூழல் மற்றும் பட்டியல்")}</h2></div><LayoutList aria-hidden size={19} /></div>
            <ul className="check-list"><li><Check aria-hidden />{L("Collect required details", "தேவையான விவரங்களை சேகரி")}</li><li><span className="check-empty" />{L("Check document quality", "ஆவணத் தரத்தைச் சரிபார்")}</li><li><span className="check-empty" />{L("Prepare the application", "விண்ணப்பத்தைத் தயார் செய்")}</li><li><span className="check-empty" />{L("Review before submit", "சமர்ப்பிக்கும் முன் பார்")}</li></ul>
            <div className="next-action"><span>{L("Next action", "அடுத்த செயல்")}</span><strong>{L("Tell me what the customer needs", "வாடிக்கையாளருக்கு என்ன தேவை என்று சொல்லுங்கள்")}</strong><ArrowRight aria-hidden size={17} /></div>
          </div>
          <div className="side-card privacy-card"><span className="side-kicker">{L("Operator control", "ஆபரேட்டர் கட்டுப்பாடு")}</span><h2>{L("You stay in control", "கட்டுப்பாடு உங்களிடமே")}</h2><p>{L("The agent asks one question at a time and stops for OTP, CAPTCHA, declarations and payment.", "முகவர் ஒரு கேள்வியை மட்டும் கேட்கும்; OTP, CAPTCHA, உறுதிமொழி மற்றும் கட்டணத்தில் நிற்கும்.")}</p></div>
        </aside>
      </div>
      <Link to={real ? "/customers" : "/fill"} className="today dashboard-today">
        {real ? (
          <>
            <span>
              <strong>{sums.todo}</strong> {L("to do", "செய்ய வேண்டியவை")}
            </span>
            <span>
              <strong>{sums.sent}</strong>{" "}
              {L("submitted today", "இன்று சமர்ப்பித்தவை")}
            </span>
            {sums.earned > 0 && (
              <span>
                <strong>₹{sums.earned.toLocaleString("en-IN")}</strong>{" "}
                {L("earned today", "இன்றைய வருமானம்")}
              </span>
            )}
          </>
        ) : (
          <span className="first">
            <GraduationCap aria-hidden size={19} />
            {L(
              "New here? Practise 10 applications with invented customers.",
              "புதியவரா? கற்பனை வாடிக்கையாளர்களுடன் 10 விண்ணப்பங்களைப் பயிற்சி செய்யவும்.",
            )}
          </span>
        )}
        <ArrowRight aria-hidden size={17} />
      </Link>
      <p className="foot">
        {L("Not a government website.", "இது அரசு இணையதளம் அல்ல.")}
      </p>
    </DropArea>
  );
}
