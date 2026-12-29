import type { ReactNode } from "react";
import { CallBar } from "./components/CallBar";
import { ClearDialog } from "./components/ClearDialog";
import { Rail } from "./components/Rail";
import { useRoute } from "./lib/router";
import { ERROR } from "./lib/words";
import { useWorkspace } from "./lib/workspace";
import { About } from "./pages/About";
import { Agent } from "./pages/Agent";
import { Customers } from "./pages/Customers";
import { Earnings } from "./pages/Earnings";
import { Fill } from "./pages/Fill";
import { Form } from "./pages/Form";
import { Services } from "./pages/Services";
import { SettingsPage } from "./pages/Settings";
import { SignIn } from "./pages/SignIn";
import { Landing } from "./pages/Landing";
import { Tools } from "./pages/tools";
import { inLang } from "./lib/lang";

const PAGES: Partial<Record<string, () => ReactNode>> = {
  prepare: Form,
  customers: Customers,
  earnings: Earnings,
  fill: Fill,
  services: Services,
  tools: Tools,
  about: About,
  // Its lines are part of the customers page now. Old bookmarks still work.
  applications: Customers,
  settings: SettingsPage,
};

export function App() {
  const { L, lang, loadError, load, session } = useWorkspace();
  const path = useRoute();
  const page = path.split("/")[1];
  if (!session) return path === "/signin" ? <SignIn /> : <Landing />;
  const Page = PAGES[page] ?? Agent;
  return (
    <>
      <a className="skip" href="#main">
        {L("Skip to content", "உள்ளடக்கத்திற்குச் செல்")}
      </a>
      <Rail path={path} />
      <main id="main" tabIndex={-1}>
        {loadError && (
          <div className="notice bad" role="alert">
            <p>{inLang(lang, ERROR[loadError])}</p>
            <button className="btn" onClick={() => void load()}>
              {L("Try again", "மீண்டும் முயல்க")}
            </button>
          </div>
        )}
        <Page />
      </main>
      <CallBar />
      <ClearDialog />
    </>
  );
}
