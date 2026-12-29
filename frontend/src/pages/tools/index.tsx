import { Link } from "../../components/Link";
import { Page } from "../../components/Page";
import { go, useRoute } from "../../lib/router";
import { useWorkspace } from "../../lib/workspace";
import { TOOL_GROUPS, TOOL_LIST } from "./toolList";
import { VIEWS } from "./views";
import { inLang } from "../../lib/lang";

export function Tools() {
  const { L, lang } = useWorkspace();
  const name = useRoute().split("/")[2];
  const current =
    TOOL_LIST.find((t) => t.id === name) ??
    TOOL_LIST.find((t) => t.id === "fix")!;
  const View = VIEWS[current.id];
  return (
    <Page
      title={L("Photo & PDF", "போட்டோ & PDF")}
      info={L(
        "Files stay in this tab. Nothing is uploaded. You can also ask the agent for any of these.",
        "கோப்புகள் இந்தப் பக்கத்திலேயே இருக்கும். எதுவும் பதிவேற்றப்படாது. இவற்றை முகவரிடமும் கேட்கலாம்.",
      )}
    >
      <div className="tools">
        <select
          className="tool-pick"
          aria-label={L("Tool", "கருவி")}
          value={current.id}
          onChange={(e) => go("/tools/" + e.target.value)}
        >
          {TOOL_GROUPS.map((g) => (
            <optgroup key={g.en} label={inLang(lang, g)}>
              {g.tools.map((t) => (
                <option key={t.id} value={t.id}>
                  {inLang(lang, t)}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
        <nav aria-label={L("Tools", "கருவிகள்")}>
          {TOOL_GROUPS.map((g) => (
            <section key={g.en} aria-label={inLang(lang, g)}>
              <h2>{inLang(lang, g)}</h2>
              {g.tools.map((t) => (
                <Link key={t.id} to={"/tools/" + t.id} current={t === current}>
                  <t.icon aria-hidden size={18} />
                  {inLang(lang, t)}
                </Link>
              ))}
            </section>
          ))}
        </nav>
        <section className="tool" aria-labelledby="tool-title">
          <h2 id="tool-title">{inLang(lang, current)}</h2>
          <View key={current.id} />
        </section>
      </div>
    </Page>
  );
}
