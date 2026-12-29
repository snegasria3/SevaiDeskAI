import { CircleAlert, CircleCheck, Circle, LoaderCircle } from "lucide-react";
import { goButton } from "./work";
import type { Desk } from "./useDesk";

const YOURS = {
  captcha: ["Type the CAPTCHA", "CAPTCHA எழுதவும்"],
  password: ["Type the password", "கடவுச்சொல்லை எழுதவும்"],
  otp: ["Type the OTP", "OTP எழுதவும்"],
  payment: ["Pay on the portal", "போர்டலில் கட்டணம் செலுத்தவும்"],
  declaration: [
    "Read and tick the declaration",
    "உறுதிமொழியைப் படித்து டிக் செய்யவும்",
  ],
} as const;

/** What only the operator may do on this page, ticked off while they do it. */
export function YourTurn({ d }: { d: Desk }) {
  const { L, page, result, rows, turn } = d;
  if (!page || !result) return null;
  if (result.stop === "payment")
    return (
      <section className="bubble turn">
        <h2>{L("Payment is yours", "கட்டணம் உங்களுடையது")}</h2>
        <p>
          {L(
            "Check the amount and pay on the portal.",
            "தொகையைச் சரிபார்த்து போர்டலில் செலுத்தவும்.",
          )}
        </p>
      </section>
    );
  if (result.stop === "home")
    return (
      <section className="bubble turn">
        <h2>{L("Signed in", "உள்நுழைந்தாயிற்று")}</h2>
        <p>
          {L(
            "Open the application there. I fill it at once.",
            "அங்கு விண்ணப்பத்தைத் திறக்கவும். உடனே நிரப்புகிறேன்.",
          )}
        </p>
      </section>
    );
  if (!["yours", "submit", "next"].includes(result.stop)) return null;
  const yours = rows.filter((r) => r.state === "yours");
  const waiting = d.busy === "waiting";
  const isOpen = (id: string, empty: boolean) =>
    waiting ? turn.open.includes(id) : empty;
  return (
    <section className={"bubble" + (yours.length ? " turn" : "")}>
      <h2>
        {yours.length
          ? L("Your turn", "உங்கள் முறை")
          : L("Everything is filled", "எல்லாம் நிரம்பியது")}
      </h2>
      {yours.length > 0 && (
        <ul className="todo">
          {yours.map((r) => {
            const open = isOpen(r.box.id, r.box.empty);
            const [en, ta] = YOURS[r.box.yours!];
            return (
              <li key={r.box.id} className={open ? "" : "ticked"}>
                <button onClick={() => void d.showBox(r.box.id)}>
                  {open ? (
                    <Circle aria-hidden size={17} />
                  ) : (
                    <CircleCheck aria-hidden size={17} />
                  )}
                  {L(en, ta)}
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <GoOn d={d} />
    </section>
  );
}

/** The countdown, what the portal said, and the button that goes on now. */
export function GoOn({ d }: { d: Desk }) {
  const { L, turn, page, run } = d;
  const problems = turn.problems.length > 0 && (
    <div className="notice bad" role="alert">
      <CircleAlert aria-hidden size={18} />
      <p className="grow">
        {L(
          "The portal did not accept it. Correct it there and I try again.",
          "போர்டல் ஏற்கவில்லை. அங்கு திருத்தினால் மீண்டும் முயல்வேன்.",
        )}
        {turn.problems
          .filter((p) => p !== "–")
          .map((p) => (
            <span key={p} className="quote">
              {p}
            </span>
          ))}
      </p>
    </div>
  );
  const button = page && goButton(page);
  const name = !run && button ? `“${button.mark.label}”` : "";
  if (turn.count !== null)
    return (
      <>
        {problems}
        <div className="working" role="status">
          <LoaderCircle aria-hidden size={18} className="spin" />
          <span className="grow">
            {turn.count
              ? L(
                  `Pressing ${name || "the button"} in ${turn.count}`,
                  `${turn.count} நொடியில் ${name || "பொத்தானை"} அழுத்துகிறேன்`,
                )
              : L("Checking and sending", "சரிபார்த்து அனுப்புகிறது")}
          </span>
          {turn.count > 0 && (
            <button className="btn small" onClick={d.hold}>
              {L("Wait", "காத்திரு")}
            </button>
          )}
        </div>
      </>
    );
  if (run) return problems || null;
  if (!button)
    return (
      <>
        {problems}
        <p className="hint">
          {L(
            "Check the form, then finish it on the portal.",
            "படிவத்தைச் சரிபார்த்து, போர்டலில் முடிக்கவும்.",
          )}
        </p>
      </>
    );
  if (turn.open.length)
    return (
      <>
        {problems}
        {d.prefs.submit && (
          <p className="hint">
            {L(
              `Then I check the form and press ${name}.`,
              `பிறகு சரிபார்த்து ${name} அழுத்துவேன்.`,
            )}
          </p>
        )}
      </>
    );
  return (
    <>
      {problems}
      <button className="btn main wide" onClick={() => void d.submitNow()}>
        {L(`Check and press ${name}`, `சரிபார்த்து ${name} அழுத்து`)}
      </button>
    </>
  );
}
