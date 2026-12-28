/** Words that stand before the number of an accepted application. */
const LABELLED =
  /(?:application|acknowledge?ment|reference|registration|receipt|token|request|practice|coupon|விண்ணப்ப|ஒப்புகை|பதிவு|குறிப்பு)\s*(?:reference\s*)?(?:no|number|id|எண்)\b\.?\s*(?:is|:|-|–|=)*\s*([A-Z0-9][A-Z0-9/-]{3,28}[A-Z0-9])/giu;
const DATE = /^\d{1,4}[-/]\d{1,2}[-/]\d{1,4}$/;

/** The application number a portal shows after it took a form, or "" when it shows none. */
export function numberIn(text: string): string {
  // "எண்" ends with a sign that \b does not see as a letter.
  const plain = text.replace(/எண்/g, "number").replace(/\s+/g, " ");
  for (const [, found] of plain.matchAll(LABELLED))
    if (/\d{3}/.test(found) && !DATE.test(found)) return found;
  return "";
}

/** Sentences of a portal that took an application, also when it shows no number. */
const TAKEN =
  /\b(application|form|request|registration|details)\b[^.]{0,60}\b(has been |have been |is |was )?(successfully (submitted|registered|received|completed|filed)|(submitted|registered|received|completed|filed) successfully)|\bsuccessfully (submitted|registered|applied)\b|\b(application|form|request) (has been |was )?(submitted|received|accepted)\b|thank you for (applying|submitting|registering)|சமர்ப்பிக்கப்பட்டது|பெறப்பட்டது|வெற்றிகரமாக (சமர்ப்பி|பதிவு)/iu;

const FAILED =
  /session (has )?(expired|timed out)|(error|exception) (has )?occurred|something went wrong|(service|site|server) (is )?(temporarily )?unavailable|try again (later|after)|page (was )?not found|bad gateway|மீண்டும் முயற்சி/iu;

/** null when the page does not say what became of the application. */
export function receiptIn(
  text: string,
  /** The form was just submitted, so any number with a name is the application's. */
  ended = false,
): { number: string; failed?: true } | null {
  const plain = text.normalize("NFC").replace(/\s+/g, " ");
  if (TAKEN.test(plain)) return { number: numberIn(plain) };
  if (FAILED.test(plain)) return { number: "", failed: true };
  // An acknowledgement often has only a heading and a number.
  const number = numberIn(plain);
  const slip = /acknowledge?ment (receipt|slip|number|no)|ஒப்புகை/iu;
  return number && (ended || slip.test(plain)) ? { number } : null;
}

const APPROVED =
  /\b(approved|issued|sanctioned|granted|dispatched)\b|certificate (is )?(generated|ready)|ஒப்புதல் (அளிக்கப்பட்டது|பெற்றது)|அங்கீகரிக்கப்பட்டது|வழங்கப்பட்டது/iu;
const REFUSED =
  /\b(rejected|refused|returned|sent back|not approved)\b|நிராகரிக்கப்பட்டது|திருப்பி அனுப்பப்பட்டது/iu;
const NOT_YET =
  /\b(pending|awaiting|waiting for|under (process|review|verification)|to be|yet to|not yet|if|once|when)\b[^.]{0,40}\b(approv|issu|sanction|reject|return)|நிலுவை|பரிசீலனை/iu;

/** What the office decided, from the words beside an application number. Doubt gives null. */
export function decisionIn(text: string): "approved" | "returned" | null {
  const plain = text.normalize("NFC").replace(/\s+/g, " ");
  if (NOT_YET.test(plain)) return null;
  const refused = REFUSED.test(plain);
  const approved = APPROVED.test(plain.replace(/not approved/gi, ""));
  if (refused === approved) return null;
  return refused ? "returned" : "approved";
}
