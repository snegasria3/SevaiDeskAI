import type { ReactNode } from "react";
import { Link } from "../../components/Link";
import { Page } from "../../components/Page";
import { go, useRoute } from "../../lib/router";
import { useWorkspace } from "../../lib/workspace";
import { AgeTool } from "./AgeTool";
import { CardTool } from "./CardTool";
import { CompressTool } from "./CompressTool";
import { FixTool } from "./FixTool";
import { ImagesTool } from "./ImagesTool";
import { MergeTool } from "./MergeTool";
import { PhotoTool } from "./PhotoTool";
import { QrTool } from "./QrTool";
import { ScanTool } from "./ScanTool";
import { SheetTool } from "./SheetTool";
import { SplitTool } from "./SplitTool";
import { TOOL_LIST } from "./toolList";

const VIEWS: Record<string, () => ReactNode> = {
  fix: FixTool,
  photo: PhotoTool,
  sheet: SheetTool,
  merge: MergeTool,
  split: SplitTool,
  compress: CompressTool,
  scan: ScanTool,
  idcard: CardTool,
  images: ImagesTool,
  qr: QrTool,
  age: AgeTool,
};

export function Tools() {
  const { L, lang } = useWorkspace();
  const name = useRoute().split("/")[2];
  const current = TOOL_LIST.find((t) => t.id === name) ?? TOOL_LIST[0];
  const View = VIEWS[current.id];
  return (
    <Page
      title={L("Photo & PDF", "போட்டோ & PDF")}
      info={L(
        "Files stay in this tab. Nothing is uploaded.",
        "கோப்புகள் இந்தப் பக்கத்திலேயே இருக்கும். எதுவும் பதிவேற்றப்படாது.",
      )}
    >
      <div className="tools">
        <select
          className="tool-pick"
          aria-label={L("Tool", "கருவி")}
          value={current.id}
          onChange={(e) => go("/tools/" + e.target.value)}
        >
          {TOOL_LIST.map((t) => (
            <option key={t.id} value={t.id}>
              {t[lang]}
            </option>
          ))}
        </select>
        <nav aria-label={L("Tools", "கருவிகள்")}>
          {TOOL_LIST.map((t) => (
            <Link key={t.id} to={"/tools/" + t.id} current={t === current}>
              <t.icon aria-hidden size={18} />
              {t[lang]}
            </Link>
          ))}
        </nav>
        <section className="tool" aria-labelledby="tool-title">
          <h2 id="tool-title">{current[lang]}</h2>
          <View key={current.id} />
        </section>
      </div>
    </Page>
  );
}
