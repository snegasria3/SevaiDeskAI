import { AccessCode } from "../components/Ask";
import { useWorkspace } from "../lib/workspace";

export function About() {
  const { L, ai, catalogue } = useWorkspace();
  const checked = catalogue.filter(
    (s) => s.coverage !== "directory_only",
  ).length;
  const mode = {
    live: L("On", "இயக்கத்தில்"),
    locked: L("Needs an access code", "அணுகல் குறியீடு தேவை"),
    off: L("Off", "இல்லை"),
    budget: L("Spending limit reached", "செலவு வரம்பு முடிந்தது"),
  }[ai];
  return (
    <article className="prose">
      <h1>{L("Help and privacy", "உதவி மற்றும் தனியுரிமை")}</h1>
      <h2>{L("How to use it", "பயன்படுத்தும் முறை")}</h2>
      <ol>
        <li>
          {L(
            "Find the service and answer its short questions.",
            "சேவையைத் தேடி, சிறு கேள்விகளுக்குப் பதிலளிக்கவும்.",
          )}
        </li>
        <li>
          {L(
            "Add the customer's photo and documents as they are. Tilted or dark pages are cleaned for you.",
            "வாடிக்கையாளரின் புகைப்படம், ஆவணங்களை அப்படியே சேர்க்கவும். சாய்ந்த, இருண்ட பக்கங்கள் தானாகச் சீராகும்.",
          )}
        </li>
        <li>
          {L(
            "Check names and dates that do not match.",
            "பொருந்தாத பெயர், தேதிகளைச் சரிபார்க்கவும்.",
          )}
        </li>
        <li>
          {L(
            "Download the files and apply on the official site yourself.",
            "கோப்புகளைப் பதிவிறக்கி, அதிகாரப்பூர்வ தளத்தில் நீங்களே விண்ணப்பிக்கவும்.",
          )}
        </li>
      </ol>
      <h2>
        {L(
          "Where the customer's files go",
          "வாடிக்கையாளரின் கோப்புகள் எங்கே செல்கின்றன",
        )}
      </h2>
      <p>
        {L(
          "Files are opened, checked and resized inside this browser tab. They are not saved on any server. Without an account, they are gone when you clear the case or close the tab. If you sign in and keep cases, they are stored on this computer, encrypted with your password.",
          "கோப்புகள் இந்த உலாவிப் பக்கத்திலேயே திறக்கப்பட்டு, சரிபார்க்கப்பட்டு, அளவு மாற்றப்படும். எந்தச் சேவையகத்திலும் சேமிக்கப்படாது. கணக்கு இல்லையெனில், பணியை நீக்கினால் அல்லது பக்கத்தை மூடினால் அவை நீங்கிவிடும். உள்நுழைந்து பணிகளை வைத்தால், உங்கள் கடவுச்சொல்லால் குறியாக்கப்பட்டு இந்தக் கணினியில் இருக்கும்.",
        )}
      </p>
      <p>
        {L(
          "When the customer agrees to AI reading, the first page of each paper is sent to Sarvam. Sarvam keeps it until the period set in the Sarvam account that owns the key, and clearing this tab does not delete that copy. The account owner can set the period under Settings, Workspace, Data policy on indus.sarvam.ai.",
          "AI வாசிப்பிற்கு வாடிக்கையாளர் சம்மதித்தால், ஒவ்வொரு ஆவணத்தின் முதல் பக்கம் Sarvam-க்கு அனுப்பப்படும். விசையின் Sarvam கணக்கில் அமைத்த காலம் வரை அது வைக்கப்படும்; இங்கே நீக்கினாலும் அந்த நகல் நீங்காது. கணக்கு உரிமையாளர் indus.sarvam.ai-இல் Settings, Workspace, Data policy பகுதியில் காலத்தை அமைக்கலாம்.",
        )}
      </p>
      <h2>{L("What the lists are based on", "பட்டியல்களின் ஆதாரம்")}</h2>
      <p>
        {L(
          `${checked} of ${catalogue.length} services have a document list taken from official pages. The others only link to the official site, because we have not verified their documents. Each list shows its source and date. Fees and notices are read from the official sites while you work, and you see a warning if a page has changed since we reviewed it.`,
          `${catalogue.length} சேவைகளில் ${checked}-க்கு அதிகாரப்பூர்வ பக்கங்களிலிருந்து எடுத்த ஆவணப் பட்டியல் உள்ளது. மற்றவற்றின் ஆவணங்களை நாங்கள் சரிபார்க்கவில்லை; அதிகாரப்பூர்வ இணைப்பு மட்டும் உள்ளது. ஒவ்வொரு பட்டியலிலும் ஆதாரமும் தேதியும் உள்ளன. கட்டணமும் அறிவிப்புகளும் அதிகாரப்பூர்வ தளங்களிலிருந்து உடனடியாகப் படிக்கப்படும்; நாங்கள் சரிபார்த்த பிறகு பக்கம் மாறியிருந்தால் எச்சரிக்கை வரும்.`,
        )}
      </p>
      <h2>{L("Sarvam AI on this server", "இந்தச் சேவையகத்தில் Sarvam AI")}</h2>
      <p>{mode}</p>
      <AccessCode />
      <h2>{L("What it does not do", "இது செய்யாதவை")}</h2>
      <p>
        {L(
          "It does not log in, submit, pay, decide eligibility, or check whether a document is genuine. It is not connected to any government department.",
          "உள்நுழைவு, சமர்ப்பிப்பு, கட்டணம், தகுதி முடிவு, ஆவணம் உண்மையானதா என்ற சரிபார்ப்பு ஆகியவற்றை இது செய்யாது. எந்த அரசுத் துறையுடனும் இதற்குத் தொடர்பு இல்லை.",
        )}
      </p>
    </article>
  );
}
