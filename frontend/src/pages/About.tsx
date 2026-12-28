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

const DAY: [string, string][] = [
  [
    "Open Agent and say what the customer needs. Attach their papers in the same message.",
    "முகவரைத் திறந்து, வாடிக்கையாளருக்கு என்ன வேண்டும் என்று சொல்லவும். ஆவணங்களை அதே செய்தியில் இணைக்கவும்.",
  ],
  [
    "Tap the answers and type what the papers do not say. The customer is saved by then.",
    "பதில்களைத் தட்டவும். ஆவணங்களில் இல்லாததை எழுதவும். வாடிக்கையாளர் தானாகச் சேமிக்கப்படுவார்.",
  ],
  [
    "Press Fill on the portal. Log in there yourself, and the extension fills each page.",
    "போர்டலில் நிரப்பு என்பதை அழுத்தவும். அங்கு நீங்களே உள்நுழையவும்; நீட்டிப்பு ஒவ்வொரு பக்கத்தையும் நிரப்பும்.",
  ],
  [
    "Type the OTP or CAPTCHA, tick the declaration and make the payment.",
    "OTP அல்லது CAPTCHA எழுதி, உறுதிமொழியை டிக் செய்து, கட்டணம் செலுத்தவும்.",
  ],
  [
    "The application number comes back to the chat, and the customer gets a call. Note your charge in Customers.",
    "விண்ணப்ப எண் உரையாடலுக்கு வரும்; வாடிக்கையாளருக்கு அழைப்பு போகும். உங்கள் கட்டணத்தை வாடிக்கையாளர் பக்கத்தில் குறிக்கவும்.",
  ],
  [
    "When the office decides, open its status page beside the extension or say it in the chat. The customer is called again.",
    "அலுவலகம் முடிவு செய்ததும், நீட்டிப்புடன் அதன் நிலைப் பக்கத்தைத் திறக்கவும் அல்லது உரையாடலில் சொல்லவும். வாடிக்கையாளருக்கு மீண்டும் அழைப்பு போகும்.",
  ],
];
const SAY: [string, string, string, string][] = [
  [
    "New PAN",
    "புதிய பான் கார்டு",
    "Opens the application and its checklist.",
    "விண்ணப்பத்தையும் பட்டியலையும் திறக்கும்.",
  ],
  [
    "Income certificate for Kavitha Selvam",
    "கவிதா செல்வம் வருமானச் சான்றிதழ்",
    "Brings back the papers of a saved customer.",
    "சேமித்த வாடிக்கையாளரின் ஆவணங்களைக் கொண்டு வரும்.",
  ],
  [
    "Make an ID card",
    "அடையாள அட்டை தயாரி",
    "Asks for the photo and name, then makes a card for a shop or school.",
    "போட்டோ, பெயர் கேட்டு, கடை அல்லது பள்ளிக்கு அட்டை தயாரிக்கும்.",
  ],
  [
    "Make this PDF under 200 KB",
    "இந்த PDF-ஐ 200 KB-க்குள் குறை",
    "Attach the file. The result comes back in the talk.",
    "கோப்பை இணைக்கவும். முடிவு உரையாடலிலேயே வரும்.",
  ],
  [
    "Meena Ravi's income certificate is approved",
    "மீனா ரவி வருமானச் சான்றிதழ் ஒப்புதல் ஆனது",
    "Notes it and calls the customer to collect it.",
    "அதைக் குறித்து, பெற்றுக்கொள்ள வாடிக்கையாளரை அழைக்கும்.",
  ],
  [
    "What is pending?",
    "நிலுவையில் என்ன?",
    "Shows the applications that wait for you.",
    "உங்களுக்காகக் காத்திருக்கும் விண்ணப்பங்களைக் காட்டும்.",
  ],
];

/** The website of Sarvam's calling agents is in English, so its words stay in English here. */
const CALLS: [string, string][] = [
  [
    "Sign in at indus.sarvam.ai and open Agents. Press Create from Scratch.",
    "indus.sarvam.ai-இல் உள்நுழைந்து Agents திறக்கவும். Create from Scratch அழுத்தவும்.",
  ],
  [
    "Here, open Settings, Calls to customers, Set up. Press Copy the agent's instructions and paste them into the agent's Instruction tab.",
    "இங்கே அமைப்புகள், வாடிக்கையாளர் அழைப்புகள், அமை என்பதைத் திறக்கவும். முகவரின் அறிவுரையை நகலெடுத்து, அங்குள்ள Instruction பகுதியில் ஒட்டவும்.",
  ],
  [
    "In the agent's Settings choose Tamil and English and a voice. Then press Commit agent.",
    "முகவரின் Settings-இல் Tamil, English, ஒரு குரலைத் தேர்வு செய்யவும். பிறகு Commit agent அழுத்தவும்.",
  ],
  [
    "Open Deploy, Phone Numbers, Add Connection, Rent from Sarvam. Sarvam asks for your business papers before it rents a number.",
    "Deploy, Phone Numbers, Add Connection, Rent from Sarvam திறக்கவும். எண் தரும் முன் உங்கள் தொழில் ஆவணங்களை Sarvam கேட்கும்.",
  ],
  [
    "Open Settings, API Key there and make a key for the workspace.",
    "அங்கே Settings, API Key திறந்து, பணியிடத்திற்கு ஒரு விசை உருவாக்கவும்.",
  ],
  [
    "Copy the IDs, the version, the number and the key into Settings here and press Save. Try it first with your own number.",
    "ID-கள், பதிப்பு, எண், விசை ஆகியவற்றை இங்குள்ள அமைப்புகளில் எழுதிச் சேமிக்கவும். முதலில் உங்கள் சொந்த எண்ணில் முயலவும்.",
  ],
];

export function About() {
  const { L, catalogue } = useWorkspace();
  const checked = catalogue.filter(
    (s) => s.coverage !== "directory_only",
  ).length;
  return (
    <Page title={L("Help", "உதவி")}>
      <section className="setting-group">
        <h2>{L("A day at the counter", "கவுண்டரில் ஒரு நாள்")}</h2>
        <ol className="panel help-steps">
          {DAY.map(([en, ta]) => (
            <li key={en}>{L(en, ta)}</li>
          ))}
        </ol>
      </section>
      <section className="setting-group">
        <h2>{L("What you can say", "இப்படிச் சொல்லலாம்")}</h2>
        <ul className="panel say-list">
          {SAY.map(([en, ta, does, doesTa]) => (
            <li key={en}>
              <strong>{L(`“${en}”`, `“${ta}”`)}</strong>
              <span>{L(does, doesTa)}</span>
            </li>
          ))}
        </ul>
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
                "They are prepared inside this browser tab and are not saved on our server. Customers and applications stay on this computer, encrypted, and open only after you sign in.",
                "இந்த உலாவிப் பக்கத்திலேயே தயாராகும்; எங்கள் சேவையகத்தில் சேமிக்கப்படாது. வாடிக்கையாளர்களும் விண்ணப்பங்களும் மறையாக்கம் செய்து இந்தக் கணினியில் இருக்கும்; நீங்கள் உள்நுழைந்த பிறகே திறக்கும்.",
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
              "How do I set up calls to customers?",
              "வாடிக்கையாளர் அழைப்புகளை எப்படி அமைப்பது?",
            )}
          >
            <ol className="help-steps plain">
              {CALLS.map(([en, ta]) => (
                <li key={en}>{L(en, ta)}</li>
              ))}
            </ol>
            <p>
              {L(
                "Sarvam charges about ₹4 for each minute and ₹59 a month for the number. Without this you can still call from your own phone, or make a voice note and send it on WhatsApp.",
                "ஒரு நிமிடத்திற்குச் சுமார் ₹4, எண்ணுக்கு மாதம் ₹59 Sarvam வசூலிக்கும். இது இல்லாமலும் உங்கள் போனில் அழைக்கலாம், அல்லது குரல் செய்தி தயாரித்து WhatsApp-இல் அனுப்பலாம்.",
              )}
            </p>
            <p>
              {L(
                "Tell customers at the counter that an AI voice will call, and stop when somebody does not want it. The voice never says a name, number or amount.",
                "AI குரல் அழைக்கும் என்று மையத்திலேயே சொல்லவும்; வேண்டாம் என்பவர்களை அழைக்க வேண்டாம். பெயர், எண், தொகை எதையும் குரல் சொல்லாது.",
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
                "It does not log in, type an OTP or CAPTCHA, tick a declaration or pay. Those are yours. It does not make government cards or certificates, decide eligibility, or check whether a paper is genuine. It is not connected to any government department.",
                "உள்நுழைவு, OTP, CAPTCHA, உறுதிமொழி, கட்டணம் ஆகியவை உங்களுடையவை. அரசு அட்டைகளையோ சான்றிதழ்களையோ இது தயாரிக்காது; தகுதியை முடிவு செய்யாது; ஆவணம் உண்மையானதா என்று சரிபார்க்காது. எந்த அரசுத் துறையுடனும் தொடர்பு இல்லை.",
              )}
            </p>
          </Topic>
        </div>
      </section>
    </Page>
  );
}
