import { useState } from "react";

/** A side panel cannot show the browser's microphone question, so a tab asks it once. */
export function MicPage() {
  const [state, setState] = useState<"ask" | "yes" | "no">("ask");
  async function ask() {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach((t) => t.stop());
      setState("yes");
    } catch {
      setState("no");
    }
  }
  return (
    <main className="mic-page">
      <h1>மைக் அனுமதி / Microphone</h1>
      {state === "ask" && (
        <button className="btn main" onClick={() => void ask()}>
          மைக்கை அனுமதி / Allow microphone
        </button>
      )}
      {state === "yes" && (
        <p role="status">
          தயார். இந்தப் பக்கத்தை மூடலாம். / Ready. You can close this tab.
        </p>
      )}
      {state === "no" && (
        <p role="alert" className="error">
          உலாவி மைக்கைத் தடுத்துள்ளது. முகவரிப் பட்டியில் அனுமதிக்கவும். / The browser
          blocked the microphone. Allow it in the address bar.
        </p>
      )}
    </main>
  );
}
