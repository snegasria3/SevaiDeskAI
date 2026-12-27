import {
  CalendarDays,
  Combine,
  Crop,
  FileImage,
  FileMinus2,
  Grid3x3,
  IdCard,
  QrCode,
  ScanLine,
  Scissors,
  WandSparkles,
  type LucideIcon,
} from "lucide-react";
import type { ToolName } from "../../lib/api";

export const TOOL_LIST: {
  id: ToolName;
  icon: LucideIcon;
  en: string;
  ta: string;
}[] = [
  {
    id: "fix",
    icon: WandSparkles,
    en: "Fix any file",
    ta: "எந்தக் கோப்பையும் சரிசெய்",
  },
  {
    id: "photo",
    icon: Crop,
    en: "Resize a photo or signature",
    ta: "போட்டோ / கையொப்ப அளவு",
  },
  {
    id: "sheet",
    icon: Grid3x3,
    en: "Passport photo sheet",
    ta: "பாஸ்போர்ட் போட்டோ தாள்",
  },
  {
    id: "compress",
    icon: FileMinus2,
    en: "Make a PDF smaller",
    ta: "PDF அளவைக் குறை",
  },
  {
    id: "merge",
    icon: Combine,
    en: "Join, reorder and rotate pages",
    ta: "பக்கங்களை இணை, வரிசைப்படுத்து",
  },
  {
    id: "split",
    icon: Scissors,
    en: "Take pages out of a PDF",
    ta: "PDF பக்கங்களைப் பிரி",
  },
  { id: "scan", icon: ScanLine, en: "Straighten a scan", ta: "ஸ்கேனை நேராக்கு" },
  {
    id: "idcard",
    icon: IdCard,
    en: "Card front and back on A4",
    ta: "அட்டை முன், பின் A4-இல்",
  },
  {
    id: "images",
    icon: FileImage,
    en: "PDF pages to JPG",
    ta: "PDF-ஐ JPG ஆக்கு",
  },
  { id: "qr", icon: QrCode, en: "QR code", ta: "QR குறியீடு" },
  {
    id: "age",
    icon: CalendarDays,
    en: "Age on a date",
    ta: "வயது கணக்கீடு",
  },
];
