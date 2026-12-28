import {
  CalendarDays,
  Combine,
  Contact,
  Crop,
  EyeOff,
  FileImage,
  FileMinus2,
  FilePen,
  Grid3x3,
  IdCard,
  Mail,
  Printer,
  QrCode,
  ScanLine,
  Scissors,
  SquareUserRound,
  UserRoundPen,
  WandSparkles,
  type LucideIcon,
} from "lucide-react";
import type { ToolName } from "../../lib/api";

export interface ToolInfo {
  id: ToolName;
  icon: LucideIcon;
  en: string;
  ta: string;
  /** What the agent asks for when the job starts in the chat. */
  ask: { en: string; ta: string };
}

const tool = (
  id: ToolName,
  icon: LucideIcon,
  en: string,
  ta: string,
  askEn: string,
  askTa: string,
): ToolInfo => ({ id, icon, en, ta, ask: { en: askEn, ta: askTa } });

export const TOOL_GROUPS: { en: string; ta: string; tools: ToolInfo[] }[] = [
  {
    en: "Photos",
    ta: "போட்டோ",
    tools: [
      tool(
        "photo",
        Crop,
        "Resize a photo or signature",
        "போட்டோ / கையொப்ப அளவு",
        "Send the photo or signature, and the size if there is one.",
        "போட்டோ அல்லது கையொப்பத்தை அனுப்பவும். அளவு தெரிந்தால் சொல்லவும்.",
      ),
      tool(
        "sheet",
        Grid3x3,
        "Passport photo sheet",
        "பாஸ்போர்ட் போட்டோ தாள்",
        "Send the photo. I crop it and fill the sheet.",
        "போட்டோவை அனுப்பவும். வெட்டி, தாளில் அடுக்குகிறேன்.",
      ),
      tool(
        "white",
        SquareUserRound,
        "White background",
        "வெள்ளைப் பின்னணி",
        "Send a photo taken in front of a plain wall.",
        "ஒரே நிறச் சுவரின் முன் எடுத்த போட்டோவை அனுப்பவும்.",
      ),
    ],
  },
  {
    en: "Make and print",
    ta: "தயாரி, அச்சிடு",
    tools: [
      tool(
        "newcard",
        IdCard,
        "Make an ID card",
        "அடையாள அட்டை தயாரி",
        "Send the photo, the name and the name of the shop, school or company.",
        "போட்டோ, பெயர், கடை / பள்ளி / நிறுவனத்தின் பெயர் ஆகியவற்றைத் தரவும்.",
      ),
      tool(
        "biodata",
        UserRoundPen,
        "Bio-data",
        "பயோடேட்டா",
        "Send a photo and fill what you know. Empty lines are left out.",
        "போட்டோவை அனுப்பி, தெரிந்ததை நிரப்பவும். காலி வரிகள் வராது.",
      ),
      tool(
        "letter",
        Mail,
        "Letter",
        "கடிதம்",
        "What is the letter about?",
        "கடிதம் எதைப் பற்றி?",
      ),
      tool(
        "print",
        Printer,
        "Print pictures on A4",
        "படங்களை A4-இல் அச்சிடு",
        "Send the pictures or PDFs from WhatsApp.",
        "WhatsApp-இல் வந்த படங்கள் அல்லது PDF-களை அனுப்பவும்.",
      ),
      tool(
        "idcard",
        Contact,
        "Print a card, front and back",
        "அட்டையின் முன், பின் அச்சிடு",
        "Send the front and the back.",
        "முன் பக்கத்தையும் பின் பக்கத்தையும் அனுப்பவும்.",
      ),
    ],
  },
  {
    en: "Files and PDF",
    ta: "கோப்பு, PDF",
    tools: [
      tool(
        "fix",
        WandSparkles,
        "Fix any file",
        "எந்தக் கோப்பையும் சரிசெய்",
        "Send the files. I clean them and bring them under one size.",
        "கோப்புகளை அனுப்பவும். சுத்தம் செய்து ஒரே அளவுக்குள் கொண்டுவருகிறேன்.",
      ),
      tool(
        "compress",
        FileMinus2,
        "Make a PDF smaller",
        "PDF அளவைக் குறை",
        "Send the PDF.",
        "PDF-ஐ அனுப்பவும்.",
      ),
      tool(
        "merge",
        Combine,
        "Join, reorder and rotate pages",
        "பக்கங்களை இணை, வரிசைப்படுத்து",
        "Send the PDFs or pictures in the order you want.",
        "PDF அல்லது படங்களை வேண்டிய வரிசையில் அனுப்பவும்.",
      ),
      tool(
        "split",
        Scissors,
        "Take pages out of a PDF",
        "PDF பக்கங்களைப் பிரி",
        "Send the PDF and say which pages.",
        "PDF-ஐ அனுப்பி, எந்தப் பக்கங்கள் என்று சொல்லவும்.",
      ),
      tool(
        "scan",
        ScanLine,
        "Straighten a scan",
        "ஸ்கேனை நேராக்கு",
        "Send the photo of the page.",
        "பக்கத்தின் படத்தை அனுப்பவும்.",
      ),
      tool(
        "cover",
        EyeOff,
        "Hide a number",
        "எண்ணை மறை",
        "Send the card. You draw over what nobody should see.",
        "அட்டையை அனுப்பவும். மறைக்க வேண்டிய இடத்தின் மேல் வரையவும்.",
      ),
      tool(
        "images",
        FileImage,
        "PDF pages to JPG",
        "PDF-ஐ JPG ஆக்கு",
        "Send the PDF.",
        "PDF-ஐ அனுப்பவும்.",
      ),
      tool(
        "rename",
        FilePen,
        "Name many files",
        "பல கோப்புகளுக்குப் பெயரிடு",
        "Send the files and the customer's name.",
        "கோப்புகளையும் வாடிக்கையாளர் பெயரையும் தரவும்.",
      ),
    ],
  },
  {
    en: "More",
    ta: "மேலும்",
    tools: [
      tool(
        "qr",
        QrCode,
        "QR code",
        "QR குறியீடு",
        "What should the code open?",
        "குறியீடு எதைத் திறக்க வேண்டும்?",
      ),
      tool(
        "age",
        CalendarDays,
        "Age on a date",
        "வயது கணக்கீடு",
        "Which date of birth?",
        "பிறந்த தேதி என்ன?",
      ),
    ],
  },
];
export const TOOL_LIST = TOOL_GROUPS.flatMap((g) => g.tools);
