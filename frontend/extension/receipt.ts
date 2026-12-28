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
