import { plain } from "./details";

/**
 * Choices on a form that follow from the application itself, not from a paper: what kind of
 * application it is, and that the applicant is one person. The service is the one the operator
 * opened, or "" when it is not known.
 */
export function choiceFor(service: string, options: string[]): string | null {
  const texts = options.map(plain);
  const only = (test: (t: string) => boolean) => {
    const found = options.filter((_, i) => test(texts[i]));
    return found.length === 1 ? found[0] : null;
  };
  // A list of what an applicant can be: a person, a company, a trust.
  if (
    texts.some((t) => /^individual\b/.test(t)) &&
    texts.some((t) => /\b(trust|company|firm|huf|undivided)\b/.test(t))
  )
    return only((t) => /^individual\b/.test(t));
  if (/^pan-/.test(service) && texts.some((t) => /\bpan\b/.test(t))) {
    if (service === "pan-correction")
      return only((t) => /change|correction/.test(t));
    // New rules call it Form 93, older pages Form 49A.
    return (
      only((t) => /\bnew\b/.test(t) && /indian citizen|\b49a\b/.test(t)) ??
      only((t) => /\bnew\b/.test(t))
    );
  }
  if (!service || texts.length > 6) return null;
  const isNew = (t: string) =>
    /^(new|fresh)( (application|registration|request))?$/.test(t);
  if (!texts.some((t) => /correction|renew|duplicate|change|update/.test(t)))
    return null;
  return /correction|duplicate/.test(service)
    ? only((t) => /correction|duplicate|change/.test(t))
    : only(isNew);
}
