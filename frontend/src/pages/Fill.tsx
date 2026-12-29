import { CircleCheck, Download } from "lucide-react";
import { Page } from "../components/Page";
import { Practice } from "../components/Practice";
import { useWorkspace } from "../lib/workspace";

/** Where the extension comes from, and ten applications to practise. */
export function Fill() {
  const { L, extension, extensionOld } = useWorkspace();
  const steps = [
    ...(extensionOld
      ? [
          L(
            "Open edge://extensions or chrome://extensions and press Remove on the old one.",
            "edge://extensions அல்லது chrome://extensions திறந்து, பழையதில் Remove அழுத்தவும்.",
          ),
        ]
      : []),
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
        "The extension opens beside a portal and fills its form from a customer's details. It submits only after you typed the CAPTCHA or OTP and ticked the declaration. Passwords and payment stay with you.",
        "நீட்டிப்பு போர்டலின் அருகில் திறந்து, வாடிக்கையாளர் விவரங்களால் படிவத்தை நிரப்பும். நீங்கள் CAPTCHA அல்லது OTP எழுதி, உறுதிமொழியை டிக் செய்த பிறகே சமர்ப்பிக்கும். கடவுச்சொல்லும் கட்டணமும் உங்களுடையவை.",
      )}
    >
      {extension && !extensionOld ? (
        <div className="notice good" role="status">
          <CircleCheck aria-hidden size={18} />
          <p className="grow">
            <strong>
              {L("The extension is connected.", "நீட்டிப்பு இணைக்கப்பட்டுள்ளது.")}
            </strong>{" "}
            {L(
              "Choose a practice application below or open the extension beside your portal.",
              "கீழே ஒரு பயிற்சி விண்ணப்பத்தைத் தேர்வு செய்யவும் அல்லது உங்கள் போர்டலுக்கு அருகில் நீட்டிப்பைத் திறக்கவும்.",
            )}
          </p>
        </div>
      ) : (
        <section className="panel install">
          <h2>
            {extensionOld
              ? L("Update the extension", "நீட்டிப்பைப் புதுப்பிக்கவும்")
              : L("Add the extension once", "நீட்டிப்பை ஒருமுறை சேர்க்கவும்")}
          </h2>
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
      <Practice />
    </Page>
  );
}
