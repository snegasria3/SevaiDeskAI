import type { ReactNode } from "react";
import type { ToolName } from "../../lib/api";
import { AgeTool } from "./AgeTool";
import { BiodataTool } from "./BiodataTool";
import { CardTool } from "./CardTool";
import { CompressTool } from "./CompressTool";
import { CoverTool } from "./CoverTool";
import { FixTool } from "./FixTool";
import { ImagesTool } from "./ImagesTool";
import { LetterTool } from "./LetterTool";
import { MergeTool } from "./MergeTool";
import { NewCardTool } from "./NewCardTool";
import { PhotoTool } from "./PhotoTool";
import { PrintTool } from "./PrintTool";
import { QrTool } from "./QrTool";
import { RenameTool } from "./RenameTool";
import { ScanTool } from "./ScanTool";
import { SheetTool } from "./SheetTool";
import { SplitTool } from "./SplitTool";
import { WhiteTool } from "./WhiteTool";

/** The same tools serve the tools page and the jobs in the chat. */
export const VIEWS: Record<ToolName, () => ReactNode> = {
  fix: FixTool,
  photo: PhotoTool,
  sheet: SheetTool,
  merge: MergeTool,
  split: SplitTool,
  compress: CompressTool,
  scan: ScanTool,
  idcard: CardTool,
  newcard: NewCardTool,
  print: PrintTool,
  white: WhiteTool,
  cover: CoverTool,
  rename: RenameTool,
  letter: LetterTool,
  biodata: BiodataTool,
  images: ImagesTool,
  qr: QrTool,
  age: AgeTool,
};
