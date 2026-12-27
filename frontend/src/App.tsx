import type { ReactNode } from "react";
import { ClearDialog } from "./components/ClearDialog";
import { Rail } from "./components/Rail";
import { useRoute } from "./lib/router";
import { ERROR } from "./lib/words";
import { useWorkspace } from "./lib/workspace";
import { About } from "./pages/About";
import { Activity } from "./pages/Activity";
import { Agent } from "./pages/Agent";
import { Cases } from "./pages/Cases";
import { Form } from "./pages/Form";
import { Services } from "./pages/Services";
import { SettingsPage } from "./pages/Settings";
import { SignIn } from "./pages/SignIn";
import { Tools } from "./pages/tools";

const PAGES: Partial<Record<string, () => ReactNode>> = {
  prepare: Form,
  services: Services,
  tools: Tools,
  about: About,
  cases: Cases,
  activity: Activity,
  settings: SettingsPage,
  signin: SignIn,
};

export function App() {
  const { L, lang, loadError, load } = useWorkspace();
  const path = useRoute();
  const Page = PAGES[path.split("/")[1]];
  return (
    <>
      <a className="skip" href="#main">
        {L("Skip to content", "உள்ளடக்கத்திற்குச் செல்")}
      </a>
      <Rail path={path} />
      <main id="main" className={Page ? "page" : "work"} tabIndex={-1}>
        {loadError && (
          <div className="notice bad" role="alert">
            <p>{ERROR[loadError][lang]}</p>
            <button className="btn" onClick={() => void load()}>
              {L("Try again", "மீண்டும் முயல்க")}
            </button>
          </div>
        )}
        {Page ? <Page /> : <Agent />}
        <footer className="foot">
          {L("Not a government website.", "இது அரசு இணையதளம் அல்ல.")}
        </footer>
      </main>
      <ClearDialog />
    </>
  );
}
