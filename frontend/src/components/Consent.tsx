import { useWorkspace } from "../lib/workspace";
import { Info } from "./Info";

/** Nothing goes to Sarvam before the customer agrees. */
export function Consent({ count }: { count: number }) {
  const { L, giveConsent } = useWorkspace();
  return (
    <section className="next consent" aria-labelledby="consent-title">
      <p className="say ai" id="consent-title">
        {L(
          `Read ${count} ${count === 1 ? "paper" : "papers"} with Sarvam AI? Ask the customer first.`,
          `${count} ஆவணங்களை Sarvam AI மூலம் படிக்கவா? முதலில் வாடிக்கையாளரிடம் கேட்கவும்.`,
        )}
        <Info>
          {L(
            "The pages are sent to Sarvam AI to find names and dates. Sarvam keeps them for the period set in your Sarvam account.",
            "பெயர், தேதிகளைக் கண்டறிய பக்கங்கள் Sarvam AI-க்கு அனுப்பப்படும். உங்கள் Sarvam கணக்கில் அமைத்த காலம் வரை அங்கு இருக்கும்.",
          )}
        </Info>
      </p>
      <div className="replies">
        <button
          className="btn main"
          autoFocus
          onClick={() => giveConsent(true)}
        >
          {L("Yes, read them", "ஆம், படிக்கவும்")}
        </button>
        <button className="btn" onClick={() => giveConsent(false)}>
          {L("No, keep them here", "வேண்டாம்")}
        </button>
      </div>
    </section>
  );
}
