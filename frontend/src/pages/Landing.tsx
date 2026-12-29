import { ArrowRight, Check, FileText, Image, MessageCircle, ShieldCheck, Sparkles, Workflow } from "lucide-react";
import { Kolam } from "../components/Kolam";
import { LanguageMenu } from "../components/LanguageMenu";
import { useWorkspace } from "../lib/workspace";

const features = [
  [FileText, "Applications", "Guide a customer from papers to a checked application."],
  [Image, "Photo & PDF", "Prepare photos, signatures and PDFs to portal limits."],
  [Workflow, "Portal filling", "Fill practice portals and stop for operator-only work."],
  [MessageCircle, "One agent", "Type or speak in Tamil or English for one next step."],
] as const;

export function Landing() {
  const { L } = useWorkspace();
  return (
    <div className="landing">
      <header className="landing-nav">
        <a className="brand" href="/"><Kolam n={2} /><span>SevaiDesk AI</span></a>
        <nav aria-label={L("Public navigation", "பொது வழிசெலுத்தல்")}><a href="#features">{L("Features", "வசதிகள்")}</a><a href="#trust">{L("Trust", "நம்பிக்கை")}</a></nav>
        <div className="landing-actions"><LanguageMenu /><a className="btn" href="/signin">{L("Sign in", "உள்நுழை")}</a><a className="btn main" href="/signin">{L("Get started", "தொடங்கு")} <ArrowRight aria-hidden size={16} /></a></div>
      </header>
      <main>
        <section className="landing-hero">
          <div className="landing-copy">
            <span className="eyebrow"><Sparkles aria-hidden size={15} /> {L("Operator workspace · Tamil Nadu", "ஆபரேட்டர் பணியிடம் · தமிழ்நாடு")}</span>
            <h1>{L("One calm workspace for every customer at the counter.", "கவுண்டரில் வரும் ஒவ்வொரு வாடிக்கையாளருக்கும் ஒரே தெளிவான பணியிடம்.")}</h1>
            <p>{L("Speak, verify, prepare and apply without jumping between portals, photo tools and paper lists.", "பேசுங்கள், சரிபாருங்கள், தயாரியுங்கள், விண்ணப்பியுங்கள் — பல தளங்களிலும் கருவிகளிலும் மாறாமல்.")}</p>
            <div className="landing-cta"><a className="btn main" href="/signin">{L("Start at the counter", "கவுண்டரில் தொடங்கு")} <ArrowRight aria-hidden size={17} /></a><a className="text-link" href="#how">{L("See how it works", "எப்படி செயல்படுகிறது")}</a></div>
            <div className="landing-proof"><ShieldCheck aria-hidden size={17} /><span>{L("Encrypted on the operator's device · Official sources shown", "ஆபரேட்டரின் சாதனத்தில் மறையாக்கம் · அதிகாரப்பூர்வ ஆதாரங்கள் காட்டப்படும்")}</span></div>
          </div>
          <div className="landing-preview" aria-label={L("Agent workspace preview", "முகவர் பணியிடம் முன்னோட்டம்")}>
            <div className="preview-top"><span className="preview-brand"><Kolam n={2} /> SevaiDesk AI</span><span className="status-dot">Online</span></div>
            <div className="preview-body"><div className="preview-title"><span className="spark">✦</span><strong>{L("What does the customer need?", "வாடிக்கையாளருக்கு என்ன தேவை?")}</strong><small>Agent workspace</small></div><div className="preview-actions"><span>Guide an application</span><span>Work on documents</span><span>Photo / PDF tools</span></div><div className="preview-chat"><div className="preview-avatar">S</div><div><strong>SevaiDesk AI</strong><p>{L("I will ask the required questions one at a time.", "தேவையான கேள்விகளை ஒவ்வொன்றாகக் கேட்கிறேன்.")}</p></div></div><div className="preview-composer">{L("Type, speak or add papers", "தட்டச்சு, பேசு அல்லது ஆவணங்கள் சேர்")}<span>↑</span></div></div>
          </div>
        </section>
        <section id="features" className="landing-section"><div className="section-heading"><span className="eyebrow">01 · {L("Everything in one place", "எல்லாம் ஒரே இடத்தில்")}</span><h2>{L("Less retyping. Fewer mistakes. A clearer hand-off.", "குறைந்த தட்டச்சு. குறைந்த தவறுகள். தெளிவான அடுத்த படி.")}</h2></div><div className="feature-grid">{features.map(([Icon, title, body]) => <article className="feature-card" key={title}><span className="feature-icon"><Icon aria-hidden size={20} /></span><h3>{L(title, title)}</h3><p>{L(body, body)}</p></article>)}</div></section>
        <section id="how" className="landing-section how"><div className="section-heading"><span className="eyebrow">02 · {L("How it works", "எப்படி செயல்படுகிறது")}</span><h2>{L("From a request to a checked submission.", "கோரிக்கையிலிருந்து சரிபார்க்கப்பட்ட விண்ணப்பம் வரை.")}</h2></div><div className="steps-public"><div><b>01</b><strong>{L("Speak", "பேசு")}</strong><span>{L("Tell the agent what the customer needs.", "வாடிக்கையாளருக்கு என்ன தேவை என்று சொல்லுங்கள்.")}</span></div><div><b>02</b><strong>{L("Verify", "சரிபார்")}</strong><span>{L("Read papers, compare differences and review the checklist.", "ஆவணங்களைப் படித்து, வேறுபாடுகளை ஒப்பிட்டு, பட்டியலைப் பாருங்கள்.")}</span></div><div><b>03</b><strong>{L("Apply", "விண்ணப்பி")}</strong><span>{L("Fill the portal and take over for OTP, CAPTCHA and payment.", "போர்ட்டலை நிரப்பி, OTP, CAPTCHA, கட்டணம் ஆகியவற்றை நீங்களே செய்யுங்கள்.")}</span></div></div></section>
        <section id="trust" className="trust-strip"><ShieldCheck aria-hidden size={22} /><div><strong>{L("Built for operator control", "ஆபரேட்டர் கட்டுப்பாட்டிற்காக உருவாக்கப்பட்டது")}</strong><span>{L("AI never clears a mismatch or handles passwords, OTPs, CAPTCHAs, declarations or payments. Practice portals are clearly invented.", "AI வேறுபாட்டைத் தானாக நீக்காது; கடவுச்சொல், OTP, CAPTCHA, அறிவிப்பு, கட்டணம் ஆகியவற்றை கையாளாது. பயிற்சி போர்ட்டல்கள் கற்பனையானவை என்று தெளிவாகக் காட்டப்படும்.")}</span></div><Check aria-hidden size={19} /></section>
      </main>
      <footer className="landing-footer">{L("SevaiDesk AI · Not a government website.", "SevaiDesk AI · இது அரசு இணையதளம் அல்ல.")}</footer>
    </div>
  );
}
