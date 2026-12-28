import type { ReactNode } from "react";
import { Page } from "../components/Page";
import { useWorkspace } from "../lib/workspace";

function Topic({ title, children }: { title: string; children: ReactNode }) {
  return (
    <details className="answer">
      <summary>{title}</summary>
      {children}
    </details>
  );
}

export function About() {
  const { L, catalogue } = useWorkspace();
  const checked = catalogue.filter(
    (s) => s.coverage !== "directory_only",
  ).length;
  return (
    <Page title={L("Help", "உதவி")}>
      <section className="setting-group">
        <h2>{L("How it works", "பயன்படுத்தும் முறை")}</h2>
        <ol className="panel help-steps">
          <li>
            {L(
              "Tell the agent what the customer needs.",
              "வாடிக்கையாளருக்கு என்ன வேண்டும் என்று முகவரிடம் சொல்லவும்.",
            )}
          </li>
          <li>
            {L(
              "Add all the papers, and tap the answers.",
              "எல்லா ஆவணங்களையும் சேர்த்து, பதில்களைத் தட்டவும்.",
            )}
          </li>
          <li>
            {L(
              "Check everything once in the form, and download.",
              "படிவத்தில் ஒருமுறை சரிபார்த்து, பதிவிறக்கவும்.",
            )}
          </li>
          <li>
            {L(
              "Apply on the official site yourself.",
              "அதிகாரப்பூர்வ தளத்தில் நீங்களே விண்ணப்பிக்கவும்.",
            )}
          </li>
        </ol>
      </section>
      <section className="setting-group">
        <h2>{L("Questions", "கேள்விகள்")}</h2>
        <div className="panel">
          <Topic
            title={L(
              "Where do the customer's papers go?",
              "வாடிக்கையாளரின் ஆவணங்கள் எங்கே செல்கின்றன?",
            )}
          >
            <p>
              {L(
                "They are prepared inside this browser tab and are not saved on our server. If you keep cases, they stay on this computer, encrypted, and open only after you sign in.",
                "இந்த உலாவிப் பக்கத்திலேயே தயாராகும்; எங்கள் சேவையகத்தில் சேமிக்கப்படாது. பணிகளை வைத்தால், குறியாக்கப்பட்டு இந்தக் கணினியில் இருக்கும்; நீங்கள் உள்நுழைந்த பிறகே திறக்கும்.",
              )}
            </p>
            <p>
              {L(
                "While AI reading is on, the first page of each paper you add goes to Sarvam AI to be read. You can turn it off in Settings. Sarvam keeps it for the period set in the Sarvam account (indus.sarvam.ai: Settings, Workspace, Data policy). Clearing this tab does not delete that copy.",
                "AI படிப்பது இயக்கத்தில் இருந்தால், நீங்கள் சேர்க்கும் ஒவ்வொரு ஆவணத்தின் முதல் பக்கம் Sarvam AI-க்குச் செல்லும். அமைப்புகளில் இதை அணைக்கலாம். Sarvam கணக்கில் அமைத்த காலம் வரை அங்கு இருக்கும் (indus.sarvam.ai: Settings, Workspace, Data policy). இங்கே நீக்கினாலும் அந்த நகல் நீங்காது.",
              )}
            </p>
          </Topic>
          <Topic
            title={L(
              "Where do the lists come from?",
              "பட்டியல்கள் எங்கிருந்து வருகின்றன?",
            )}
          >
            <p>
              {L(
                `${checked} of ${catalogue.length} services have a list taken from official pages, with its source and date. For the others we only link to the official site. You see a warning if an official page has changed since we reviewed it.`,
                `${catalogue.length} சேவைகளில் ${checked}-க்கு அதிகாரப்பூர்வ பக்கங்களிலிருந்து எடுத்த பட்டியல், ஆதாரம் மற்றும் தேதியுடன் உள்ளது. மற்றவற்றுக்கு அதிகாரப்பூர்வ இணைப்பு மட்டும் உள்ளது. நாங்கள் சரிபார்த்த பிறகு பக்கம் மாறியிருந்தால் எச்சரிக்கை வரும்.`,
              )}
            </p>
          </Topic>
          <Topic title={L("What does it not do?", "இது எதைச் செய்யாது?")}>
            <p>
              {L(
                "It does not log in, submit, pay, decide eligibility, or check whether a paper is genuine. It is not connected to any government department.",
                "உள்நுழைவு, சமர்ப்பிப்பு, கட்டணம், தகுதி முடிவு, ஆவணம் உண்மையானதா என்ற சரிபார்ப்பு ஆகியவற்றைச் செய்யாது. எந்த அரசுத் துறையுடனும் தொடர்பு இல்லை.",
              )}
            </p>
          </Topic>
        </div>
      </section>
    </Page>
  );
}
