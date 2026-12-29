import type { ToolName } from "./api";
import { cardWords } from "./jobWords";
import type { Both } from "./lang";
import { letterQuestion } from "./letters";
import type { ToolFeed } from "./toolFeed";

const targetSize = /\b(\d{1,5})\s*(?:k\s*b\b|கேபி)/i;
const dimensions =
  /\b(\d{1,4}(?:\.\d+)?)\s*[×x]\s*(\d{1,4}(?:\.\d+)?)(?:\s*(mm|cm|px))?/i;
const pages = /(?:\bpages?\b|பக்க\S*)\s*[:#]?\s*(\d[\d,\s–-]*)/i;

/** Collect explicit tool instructions in the browser. Personal values stay here. */
export function toolValues(
  tool: ToolName,
  text: string,
  followUp = false,
): ToolFeed["values"] {
  const value = text.trim();
  if (!value) return {};
  const sizeInKb = value.match(targetSize)?.[1];
  const max = Number(sizeInKb) > 0 ? sizeInKb : undefined;
  switch (tool) {
    case "photo": {
      const size = value.match(dimensions);
      const dpi = value.match(/\b(\d{2,4})\s*dpi\b/i)?.[1];
      const format = /\bpng\b/i.test(value)
        ? "image/png"
        : /\bjpe?g\b/i.test(value)
          ? "image/jpeg"
          : "";
      return {
        ...(max ? { max } : {}),
        ...(size
          ? {
              width: size[1],
              height: size[2],
              unit: size[3]?.toLowerCase() || "px",
            }
          : {}),
        ...(dpi ? { dpi } : {}),
        ...(format ? { format } : {}),
      };
    }
    case "compress":
    case "fix":
      return max
        ? { max }
        : /^(?:no limit|வரம்பு இல்லை)$/i.test(value)
          ? { max: "none" }
          : {};
    case "split": {
      const list =
        value.match(pages)?.[1] ??
        (followUp && /^[\d,\s–-]+$/.test(value) ? value : "");
      return list.trim() ? { pages: list.trim().replaceAll("–", "-") } : {};
    }
    case "newcard":
    case "biodata":
    case "rename":
    case "age": {
      const fields = cardWords(value);
      if (tool !== "age") return fields;
      const dates = value.match(
        /\b(?:\d{4}-\d{2}-\d{2}|\d{1,2}[/-]\d{1,2}[/-]\d{4})\b/g,
      );
      const iso = (date: string) => {
        if (/^\d{4}-/.test(date)) return date;
        const [day, month, year] = date.split(/[/-]/);
        return `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`;
      };
      if (dates?.length) fields.date_of_birth ??= iso(dates[0]);
      if (dates?.[1]) fields.on = iso(dates[1]);
      return fields.date_of_birth ? fields : {};
    }
    case "qr": {
      const link = value.match(/https?:\/\/[^\s<>]+/i)?.[0];
      const upi = value.match(/\b[a-z0-9._-]+@[a-z0-9_-]+\b/i)?.[0];
      const mobile = value.match(
        /(?<!\d)(?:\+91[ -]?)?[6-9]\d{4}[ -]?\d{5}(?!\d)/,
      )?.[0];
      if (/\bupi\b/i.test(value) && upi) return { kind: "upi", main: upi };
      if (/\bwhatsapp\b/i.test(value) && mobile)
        return { kind: "whatsapp", main: mobile };
      if (link) return { kind: "link", main: link };
      const message = value.match(/^text\s*:\s*(.+)$/i)?.[1];
      return message ? { kind: "text", main: message } : {};
    }
    case "letter": {
      const topic = followUp
        ? value
        : value
            .replace(
              /^(?:i (?:want|need) you to\s+|please\s+)?(?:write|draft|make|prepare)\s+(?:me\s+)?(?:a\s+|the\s+)?(?:formal\s+)?letter(?:\s+(?:to|for|about)\s*)?|கடிதம்|எழுது\S*|வேண்டும்|வேணும்|ஒரு/gi,
              "",
            )
            .trim();
      return /\p{L}/u.test(topic) ? { topic } : {};
    }
    default:
      return {};
  }
}

const word = (en: string, ta: string): Both => ({ en, ta });

/** Only the smallest unanswered input is shown in the conversation. */
export function jobQuestion(
  tool: ToolName,
  { values: v, files }: ToolFeed,
  ask: Both,
): Both | null {
  if (tool === "qr")
    return v.main
      ? null
      : word(
          "Send a web link, a UPI ID or a WhatsApp number. For plain text, start with ‘text:’.",
          "இணைய இணைப்பு, UPI ஐடி அல்லது WhatsApp எண்ணை அனுப்பவும். சாதாரண உரைக்கு ‘text:’ எனத் தொடங்கவும்.",
        );
  if (tool === "age") return v.date_of_birth ? null : ask;
  if (tool === "letter") return letterQuestion(v, ask);
  if (tool === "biodata")
    return v.name
      ? null
      : word(
          "What name should go on the bio-data?",
          "பயோடேட்டாவில் என்ன பெயர் வர வேண்டும்?",
        );
  if (tool === "idcard" && files.length === 1)
    return word(
      "Send the other side of the card.",
      "அட்டையின் மற்ற பக்கத்தை அனுப்பவும்.",
    );
  if (!files.length) {
    if (tool === "newcard" || tool === "photo" || tool === "sheet")
      return word(
        "Attach the photo in the message box.",
        "செய்திப் பெட்டியில் போட்டோவை இணைக்கவும்.",
      );
    if (tool === "split")
      return word(
        "Attach the PDF in the message box.",
        "செய்திப் பெட்டியில் PDF-ஐ இணைக்கவும்.",
      );
    if (tool === "rename")
      return word(
        "Attach the files you want renamed.",
        "பெயர் மாற்ற வேண்டிய கோப்புகளை இணைக்கவும்.",
      );
    if (tool === "cover")
      return word(
        "Attach the card or page you want to redact.",
        "மறைக்க வேண்டிய அட்டை அல்லது பக்கத்தை இணைக்கவும்.",
      );
    return ask;
  }
  if (tool === "cover")
    return word(
      "Check the area to hide before you share the file.",
      "கோப்பைப் பகிரும் முன் மறைக்க வேண்டிய பகுதியைச் சரிபார்க்கவும்.",
    );
  if (tool === "photo" && !v.max && !v.width && !v.format)
    return word(
      "What size should it be? For example, 200 × 230 px or under 50 KB.",
      "என்ன அளவு வேண்டும்? உதாரணம்: 200 × 230 px அல்லது 50 KB-க்குள்.",
    );
  if (tool === "compress" && !v.max)
    return word(
      "What is the largest size allowed, in KB?",
      "அனுமதிக்கப்பட்ட அதிகபட்ச அளவு எத்தனை KB?",
    );
  if (tool === "split" && !v.pages)
    return word(
      "Which pages should I keep? For example, 1–2, 4.",
      "எந்தப் பக்கங்களை வைக்க வேண்டும்? உதாரணம்: 1–2, 4.",
    );
  if ((tool === "newcard" || tool === "rename") && !v.name)
    return word("What name should I use?", "எந்தப் பெயரைப் பயன்படுத்த வேண்டும்?");
  if (tool === "newcard" && !v.org)
    return word(
      "What is the shop, school or company name?",
      "கடை, பள்ளி அல்லது நிறுவனத்தின் பெயர் என்ன?",
    );
  return null;
}
