/** A word for the paper, guessed from the old file name. */
const KINDS: [string, RegExp][] = [
  ["photo", /photo|passport.?size|selfie/i],
  ["signature", /sign/i],
  ["aadhaar", /aadh?a+r|adhar/i],
  ["pan", /\bpan\b/i],
  ["ration", /ration|smart/i],
  ["marksheet", /mark|sslc|hsc/i],
  ["birth", /birth/i],
  ["income", /income/i],
  ["community", /communi|caste/i],
  ["bank", /bank|passbook/i],
];
export const safeName = (text: string) =>
  text
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, "-")
    .replace(/^-|-$/g, "");

/** Files from a phone get names an office can read, such as kavitha-aadhaar.pdf. */
export function newNames(files: { name: string }[], person: string): string[] {
  const base = safeName(person) || "file";
  const used = new Map<string, number>();
  return files.map((f) => {
    const kind = KINDS.find(([, words]) => words.test(f.name))?.[0] ?? "";
    const name = [base, kind].filter(Boolean).join("-");
    const n = (used.get(name) ?? 0) + 1;
    used.set(name, n);
    const end = f.name.match(/\.\w{2,4}$/)?.[0].toLowerCase() ?? "";
    return (n > 1 || !kind ? `${name}-${n}` : name) + end;
  });
}
