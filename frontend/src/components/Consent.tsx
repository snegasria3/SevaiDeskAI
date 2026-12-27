import { ShieldCheck } from "lucide-react";
import { useWorkspace } from "../lib/workspace";
import { Info } from "./Info";

/** Rupees to read one page, as shown in Settings. */
const PRICE = { careful: 1.1, quick: 0.1 };

/** Nothing goes to Sarvam before the customer agrees. Shows the plan first. */
export function Consent({ count }: { count: number }) {
  const { L, giveConsent, settings } = useWorkspace();
  const plan = [
    [
      L("Steps", "படிகள்"),
      L(
        "Straighten, read, compare names and dates",
        "நேராக்கி, படித்து, பெயர், தேதிகளை ஒப்பிடும்",
      ),
    ],
    [
      L("Sent to Sarvam", "Sarvam-க்குச் செல்வது"),
      L("First page of each paper", "ஒவ்வொரு ஆவணத்தின் முதல் பக்கம்"),
    ],
    [
      L("Reading cost", "படிக்கும் செலவு"),
      L("About ", "சுமார் ") +
        `₹${(count * PRICE[settings.reading]).toFixed(2)}`,
    ],
  ];
  return (
    <section className="next consent panel" aria-labelledby="consent-title">
      <header>
        <ShieldCheck aria-hidden size={18} />
        <strong id="consent-title">
          {L(
            `Read ${count} ${count === 1 ? "paper" : "papers"} with Sarvam AI?`,
            `${count} ஆவணங்களை Sarvam AI மூலம் படிக்கவா?`,
          )}
        </strong>
        <Info>
          {L(
            "Sarvam keeps the pages for the period set in your Sarvam account.",
            "உங்கள் Sarvam கணக்கில் அமைத்த காலம் வரை பக்கங்கள் Sarvam-இல் இருக்கும்.",
          )}
        </Info>
      </header>
      <dl className="facts">
        {plan.map(([name, value]) => (
          <div key={name}>
            <dt>{name}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      <footer>
        <span className="quiet-text">
          {L("Ask the customer first.", "முதலில் வாடிக்கையாளரிடம் கேட்கவும்.")}
        </span>
        <button className="btn" onClick={() => giveConsent(false)}>
          {L("No, keep them here", "வேண்டாம்")}
        </button>
        <button
          className="btn main"
          autoFocus
          onClick={() => giveConsent(true)}
        >
          {L("Yes, read them", "ஆம், படிக்கவும்")}
        </button>
      </footer>
    </section>
  );
}
