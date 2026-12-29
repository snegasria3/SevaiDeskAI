import { useState } from "react";
import { ageOn } from "../../lib/age";
import { useGivenValues, useInChat } from "../../lib/toolFeed";
import { useWorkspace } from "../../lib/workspace";

const today = () => new Date().toLocaleDateString("en-CA");

export function AgeTool() {
  const { L } = useWorkspace();
  const inChat = useInChat();
  const [birth, setBirth] = useState("");
  const [on, setOn] = useState(today);
  useGivenValues((v) => {
    if (v.date_of_birth) setBirth(v.date_of_birth);
    if (v.on) setOn(v.on);
  });
  const age = birth && on ? ageOn(birth, on) : null;
  return (
    <>
      {!inChat && (
        <div className="fields">
          <label>
            {L("Date of birth", "பிறந்த தேதி")}
            <input
              type="date"
              value={birth}
              onChange={(e) => setBirth(e.target.value)}
            />
          </label>
          <label>
            {L("Age on", "வயது கணக்கிடும் தேதி")}
            <input
              type="date"
              value={on}
              onChange={(e) => setOn(e.target.value)}
            />
          </label>
        </div>
      )}
      <div className="tool-result" aria-live="polite">
        {age && (
          <p className="result big">
            <strong>
              {L(
                `${age.years} years, ${age.months} months, ${age.days} days`,
                `${age.years} வயது, ${age.months} மாதம், ${age.days} நாள்`,
              )}
            </strong>
          </p>
        )}
        {birth && on && !age && (
          <p className="error" role="alert">
            {L("Check the two dates.", "இரண்டு தேதிகளையும் சரிபார்க்கவும்.")}
          </p>
        )}
      </div>
    </>
  );
}
