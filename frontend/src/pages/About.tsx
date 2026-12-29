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
    "Press Fill on the portal. The portal opens with the extension beside it. Log in there yourself.",
    "போர்டலில் நிரப்பு என்பதை அழுத்தவும். போர்டலும் அதன் அருகில் நீட்டிப்பும் திறக்கும். அங்கு நீங்களே உள்நுழையவும்.",
  ],
  [
    "The extension fills each page and asks by voice or text for what is missing. OTP, CAPTCHA, the declaration and the payment are yours.",
    "நீட்டிப்பு ஒவ்வொரு பக்கத்தையும் நிரப்பும். இல்லாததைக் குரலிலோ எழுத்திலோ கேட்கும். OTP, CAPTCHA, உறுதிமொழி, கட்டணம் உங்களுடையவை.",
  ],
  [
    "After it is submitted, say what the customer paid and what the official fee was. Send the ready WhatsApp message, or give a missed call.",
    "சமர்ப்பித்ததும், வாடிக்கையாளர் கொடுத்த தொகையையும் அரசுக் கட்டணத்தையும் சொல்லவும். தயாராக உள்ள WhatsApp செய்தியை அனுப்பவும், அல்லது மிஸ்டு கால் கொடுக்கவும்.",
  ],
  [
    "In the evening, open Earnings. It shows what you earned and how many applications you did, by day and by month.",
    "மாலையில் வருமானம் பக்கத்தைத் திறக்கவும். நாள், மாதம் வாரியாக வருமானமும் விண்ணப்பங்களும் தெரியும்.",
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
    "Notes it and offers a message to the customer.",
    "அதைக் குறித்து, வாடிக்கையாளருக்குச் செய்தி அனுப்ப உதவும்.",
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
  const { L, offered } = useWorkspace();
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
              "How does it know that an application was submitted or approved?",
              "விண்ணப்பம் சமர்ப்பிக்கப்பட்டது, ஒப்புதல் ஆனது எப்படித் தெரியும்?",
            )}
          >
            <p>
              {L(
                "Submitted: the extension reads the portal's own receipt and its number, in the tab where it worked. It sees only the sites that you allowed.",
                "சமர்ப்பித்தது: தான் வேலை செய்த பக்கத்தில், போர்டல் காட்டும் ரசீதையும் எண்ணையும் நீட்டிப்பு படிக்கும். நீங்கள் அனுமதித்த தளங்களை மட்டுமே அது பார்க்கும்.",
              )}
            </p>
            <p>
              {L(
                "Approved: no department tells us. Open the status page of the portal beside the extension and it reads the decision, or say it in the chat. The date to ask again is noted for you.",
                "ஒப்புதல்: எந்தத் துறையும் எங்களுக்குத் தெரிவிப்பதில்லை. நீட்டிப்புடன் போர்டலின் நிலைப் பக்கத்தைத் திறந்தால் அது முடிவைப் படிக்கும், அல்லது உரையாடலில் சொல்லவும். மீண்டும் கேட்க வேண்டிய தேதி குறிக்கப்படும்.",
              )}
            </p>
          </Topic>
          <Topic
            title={L(
              "Do I have to save customers?",
              "வாடிக்கையாளர்களைச் சேமிக்க வேண்டுமா?",
            )}
          >
            <p>
              {L(
                "No. Forms are filled without it. Saving helps when somebody comes back, when you want to tell them the news, and for your earnings. You can turn it off in Settings.",
                "இல்லை. சேமிக்காமலும் படிவம் நிரப்பலாம். ஒருவர் மீண்டும் வரும்போதும், செய்தி சொல்லவும், வருமானக் கணக்குக்கும் சேமிப்பது உதவும். அமைப்புகளில் நிறுத்தலாம்.",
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
                `${offered.length} services have a list here, each taken from official pages with its source and date. Some belong to one state only. For all others, use the portal of your state. You see a warning if an official page has changed since we reviewed it.`,
                `${offered.length} சேவைகளுக்கு இங்கே பட்டியல் உள்ளது. ஒவ்வொன்றும் அதிகாரப்பூர்வ பக்கங்களிலிருந்து, ஆதாரம் மற்றும் தேதியுடன். சில ஒரு மாநிலத்திற்கு மட்டும். மற்றவற்றுக்கு உங்கள் மாநிலத்தின் போர்டலைப் பயன்படுத்தவும். நாங்கள் சரிபார்த்த பிறகு பக்கம் மாறியிருந்தால் எச்சரிக்கை வரும்.`,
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
