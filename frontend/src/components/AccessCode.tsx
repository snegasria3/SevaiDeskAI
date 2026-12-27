import { useState } from "react";
import { useWorkspace } from "../lib/workspace";

/** Opens AI on a shared site that is protected by a code. */
export function AccessCode() {
  const { L, ai, change, refreshAi } = useWorkspace();
  const [code, setCode] = useState("");
  const [wrong, setWrong] = useState(false);
  if (ai !== "locked") return null;
  return (
    <form
      className="access"
      onSubmit={async (e) => {
        e.preventDefault();
        change({ accessCode: code });
        setWrong((await refreshAi()) === "locked");
      }}
    >
      <label>
        {L("Access code for AI", "AI அணுகல் குறியீடு")}
        <input
          type="password"
          value={code}
          autoComplete="off"
          onChange={(e) => setCode(e.target.value)}
        />
      </label>
      <button className="btn" disabled={!code.trim()}>
        {L("Unlock", "திற")}
      </button>
      {wrong && (
        <p className="error" role="alert">
          {L("That code did not work.", "குறியீடு சரியில்லை.")}
        </p>
      )}
    </form>
  );
}
