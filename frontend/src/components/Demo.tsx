import {
  Check,
  Circle,
  CircleCheck,
  IdCard,
  RotateCcw,
  SquarePen,
} from "lucide-react";
import { useEffect, useState } from "react";
import { useWorkspace } from "../lib/workspace";
import { Kolam } from "./Kolam";

/** When each part of the example appears, in milliseconds. */
const BEATS = [500, 1500, 2600, 3500, 4500, 5900, 7300, 8500, 9500];
const END = BEATS.length;

const calm = () =>
  typeof matchMedia === "function" &&
  matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * One new PAN for an invented customer, as it goes in the app. It plays once. The kolam closes
 * with the last paper, as it does beside a real checklist.
 */
export function Demo({ still = false }: { still?: boolean }) {
  const { L } = useWorkspace();
  const [round, setRound] = useState(0);
  const [at, setAt] = useState(() => (still || calm() ? END : 0));
  useEffect(() => {
    if (still || calm()) return;
    setAt(0);
    const timers = BEATS.map((ms, i) => setTimeout(() => setAt(i + 1), ms));
    return () => timers.forEach(clearTimeout);
  }, [still, round]);

  const papers = [
    L("Proof of identity", "அடையாளச் சான்று"),
    L("Proof of address", "முகவரிச் சான்று"),
    L("Proof of date of birth", "பிறந்த தேதிச் சான்று"),
    L("Photo", "புகைப்படம்"),
    L("Signature", "கையொப்பம்"),
  ];
  const done = at >= 8 ? 5 : at >= 6 ? 2 : 0;
  return (
    <figure className="demo">
      <figcaption>
        <strong>{L("New PAN", "புதிய PAN")}</strong>
        <span className="tag">
          {L("Example, invented customer", "எடுத்துக்காட்டு, கற்பனை வாடிக்கையாளர்")}
        </span>
        {!still && at === END && (
          <button
            type="button"
            className="btn quiet icon small"
            aria-label={L("Play again", "மீண்டும் காட்டு")}
            title={L("Play again", "மீண்டும் காட்டு")}
            onClick={() => setRound(round + 1)}
          >
            <RotateCcw aria-hidden size={16} />
          </button>
        )}
      </figcaption>
      <div className="demo-body">
        <div className="demo-talk">
          {at >= 1 && (
            <p className="say you">
              {L("She needs a new PAN card", "இவருக்குப் புதிய PAN கார்டு வேண்டும்")}
            </p>
          )}
          {at >= 2 && (
            <p>
              {L(
                "Does the applicant already have a PAN?",
                "விண்ணப்பதாரரிடம் ஏற்கெனவே PAN உள்ளதா?",
              )}
            </p>
          )}
          {at >= 3 && <p className="say you">{L("No", "இல்லை")}</p>}
          {at >= 4 && (
            <p>
              {L(
                "Give me the papers. The photo of an Aadhaar is enough to start.",
                "ஆவணங்களைக் கொடுங்கள். தொடங்க ஆதாரின் புகைப்படம் போதும்.",
              )}
            </p>
          )}
          {at >= 5 && (
            <div className="demo-paper">
              <IdCard aria-hidden size={26} />
              <span className="two-line">
                <strong>{L("Aadhaar", "ஆதார்")}</strong>
                <span>
                  {at >= 6
                    ? L(
                        "Identity and address, both sides read",
                        "அடையாளம், முகவரி: இரு பக்கமும் படித்தது",
                      )
                    : L("Reading…", "படிக்கிறது…")}
                </span>
              </span>
              {at >= 6 && <Check aria-hidden size={18} />}
            </div>
          )}
          {at >= 7 && (
            <p>
              {L(
                "PAN does not take Aadhaar as proof of birth. A birth certificate or mark sheet works.",
                "பிறந்த தேதிக்கு PAN ஆதாரை ஏற்பதில்லை. பிறப்புச் சான்றிதழ் அல்லது மதிப்பெண் சான்றிதழ் போதும்.",
              )}
            </p>
          )}
          {at >= 9 && (
            <span className="demo-go">
              <SquarePen aria-hidden size={16} />
              {L("Fill on the portal", "போர்ட்டலில் நிரப்பு")}
            </span>
          )}
        </div>
        <div className="demo-list">
          <Kolam n={3} progress={done / papers.length} />
          <p className="num">
            {L(
              `${done} of ${papers.length} ready`,
              `${papers.length}-இல் ${done} தயார்`,
            )}
          </p>
          <ul>
            {papers.map((text, i) => (
              <li key={i} className={i < done ? "done" : ""}>
                {i < done ? (
                  <CircleCheck aria-hidden size={16} />
                ) : (
                  <Circle aria-hidden size={16} />
                )}
                {text}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </figure>
  );
}
