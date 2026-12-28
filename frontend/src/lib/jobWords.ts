import { detailsIn } from "./chatDetails";

/** The words that name a line of a card or a bio-data page: "blood group O+", "shop: ABC". */
const LABELS: [string, RegExp][] = [
  [
    "org",
    /^(?:the )?(?:(?:shop|school|company|college|office|centre|center|organi[sz]ation)(?:\s+name\s*(?:is|[:=-])?|\s+is|\s*[:=-])|(?:கடை|பள்ளி|கல்லூரி|நிறுவனம்)(?:\s*பெயர்\s*[:=-]?|\s*[:=-]))\s*/i,
  ],
  [
    "role",
    /^(?:role|designation|post|job|class|பதவி|பணி|வகுப்பு)(?=[\s:=-])\s*(?:is|[:=-])?\s*/i,
  ],
  [
    "number",
    /^(?:id|roll|staff|emp(?:loyee)?|card|அடையாள)\s*(?:no|num|number|எண்)\.?\s*(?:is|[:=-])?\s*/i,
  ],
  ["blood", /^(?:blood(?: group)?|இரத்த(?: வகை)?)\s*(?:is|[:=-])?\s*/i],
  ["valid", /^(?:valid(?: until| till| up ?to)?|செல்லுபடி)\s*(?:is|[:=-])?\s*/i],
  ["place", /^(?:place|town|city|ஊர்|இடம்)(?=[\s:=-])\s*(?:is|[:=-])?\s*/i],
  ["name", /^(?:(?:his|her|the)?\s*name|பெயர்)\s*(?:is|[:=-])?\s*/i],
];
const ORG =
  /\b(school|college|shop|stores?|traders|company|enterprises?|academy|centre|center|agency|textiles|hospital|clinic|works|industries|services|trust)\b|பள்ளி|கல்லூரி|கடை|நிறுவனம்|மையம்/i;
const ROLE =
  /\b(owner|teacher|student|manager|assistant|driver|clerk|staff|worker|guard|helper|cashier|nurse|accountant|operator|supervisor|trainer|std|standard)\b|ஆசிரியர்|மாணவ|ஓட்டுநர்|உதவியாளர்|ஊழியர்|மேலாளர்|உரிமையாளர்/i;
const REQUEST =
  /\b(make|create|need|want|give|prepare|please|card|photo|print|biodata|bio-data|rename)\b|அட்டை|வேண்டும்|வேணும்|தயார்|உருவாக்/i;

/**
 * Reads "Meena Ravi, teacher, Example School" or "name Meena, role teacher" without AI, so names
 * stay on this computer.
 */
export function cardWords(text: string): Record<string, string> {
  const found = detailsIn(text, []);
  const { mobile, ...out }: Record<string, string> = found.values;
  if (mobile) out.phone = mobile;
  // "Make an ID card for Meena Ravi": the capitals say where the name ends.
  const whom = text.match(/\bfor\s+((?:\p{Lu}[\p{L}\p{M}.]*\s?){1,4})/u);
  const parts = text.split(/[,;\n]+|\s+at\s+/);
  if (whom) parts.push(whom[1]);
  for (const raw of parts) {
    const part = raw.trim().replace(/[.!]+$/, "");
    if (!part) continue;
    const label = LABELS.find(([, words]) => words.test(part));
    const value = label && part.replace(label[1], "").trim();
    if (label && value) out[label[0]] = value;
    else if (
      !/\d{4,}|\?/.test(part) &&
      !REQUEST.test(part) &&
      part.split(/\s+/).length <= 6
    ) {
      if (ROLE.test(part)) out.role ??= part;
      else if (ORG.test(part)) out.org ??= part;
      else if (!out.name) out.name = part;
      else if (part !== out.name) out.role ??= part;
    }
  }
  return out;
}
