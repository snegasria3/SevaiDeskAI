import type { ReactNode } from "react";
import { Info } from "../../components/Info";
import { Link } from "../../components/Link";
import { useRoute } from "../../lib/router";
import { useWorkspace } from "../../lib/workspace";
import { CardTool } from "./CardTool";
import { CompressTool } from "./CompressTool";
import { FixTool } from "./FixTool";
import { ImagesTool } from "./ImagesTool";
import { MergeTool } from "./MergeTool";
import { PhotoTool } from "./PhotoTool";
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
};

export function Tools() {
  const { L, lang } = useWorkspace();
  const name = useRoute().split("/")[2];
  const current = TOOL_LIST.find((t) => t.id === name) ?? TOOL_LIST[0];
  const View = VIEWS[current.id];
  return (
    <div className="tools">
      <nav aria-label={L("Tools", "கருவிகள்")}>
        {TOOL_LIST.map((t) => (
          <Link key={t.id} to={"/tools/" + t.id} current={t === current}>
            <t.icon aria-hidden size={18} />
            {t[lang]}
          </Link>
        ))}
      </nav>
      <section className="tool" aria-labelledby="tool-title">
        <h1 id="tool-title">
          {current[lang]}
          <Info>
            {L(
              "Works inside this tab. Nothing is uploaded.",
              "இந்தப் பக்கத்திலேயே வேலை செய்யும். எதுவும் பதிவேற்றப்படாது.",
            )}
          </Info>
        </h1>
        <View key={current.id} />
      </section>
    </div>
  );
}
