// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
  inLang,
  LANGS,
  loadLang,
  lookUp,
  makeBook,
  ownLang,
  textIn,
} from "../src/lib/lang";

const gaps = (text: string) => (text.match(/\{\d\}/g) ?? []).sort().join();
const lists = import.meta.glob<Record<string, string>>(
  "../public/lang/*.json",
  { eager: true, import: "default" },
);

describe("ten languages", () => {
  const book = makeBook({
    Save: "सहेजें",
    "{0} of {1} ready": "{1} में से {0} तैयार",
    "Your {0} is approved.": "आपका {0} स्वीकृत है।",
  });
  it("finds a word, and a sentence with gaps in another order", () => {
    expect(lookUp(book, "Save")).toBe("सहेजें");
    expect(lookUp(book, "2 of 5 ready")).toBe("5 में से 2 तैयार");
    expect(lookUp(book, "Your New PAN card is approved.")).toBe(
      "आपका New PAN card स्वीकृत है।",
    );
  });
  it("shows English where a sentence is missing", () =>
    expect(lookUp(book, "Something new")).toBe("Something new"));
  it("keeps the list after many different sentences", () => {
    for (let i = 0; i < 7_000; i++) lookUp(book, `${i} of 9000 ready`);
    expect(lookUp(book, "Save")).toBe("सहेजें");
  });
  it("needs no list for Tamil and English", async () => {
    await loadLang("ta");
    expect(textIn("ta", "Save", "சேமி")).toBe("சேமி");
    expect(inLang("en", { en: "Save", ta: "சேமி" })).toBe("Save");
  });
  it.each([
    ["hi-IN", "hi"],
    ["te", "te"],
    ["en-US", "ta"],
    ["fr-FR", "ta"],
  ])("a browser in %s starts in %s", (tag, want) =>
    expect(ownLang(tag)).toBe(want),
  );
});

describe("the lists of the other languages", () => {
  const ids = LANGS.map((l) => l.id).filter((l) => l !== "ta" && l !== "en");
  it("are all there, with the same sentences", () => {
    expect(Object.keys(lists)).toHaveLength(ids.length);
    const [first, ...others] = Object.values(lists).map((l) =>
      Object.keys(l).sort().join("\n"),
    );
    for (const other of others) expect(other).toBe(first);
  });
  it("keep every gap", () => {
    const lost = Object.entries(lists).flatMap(([file, list]) =>
      Object.entries(list)
        .filter(([en, text]) => gaps(en) !== gaps(text))
        .map(([en]) => `${file}: ${en}`),
    );
    expect(lost).toEqual([]);
  });
  it("are translated, not copied from English", () => {
    const kept =
      /\b(UPI|PAN|PDF|QR code|ID|WhatsApp|Workspace|PM-KISAN|TNPSC Group IV)\b/g;
    const copied = Object.entries(lists).flatMap(([file, list]) =>
      Object.values(list)
        .filter((text) => !/[\u0900-\u0d7f]/.test(text))
        .filter((text) => /[A-Za-z]{2}/.test(text.replace(kept, "")))
        .map((text) => `${file}: ${text}`),
    );
    expect(copied).toEqual([]);
  });
});
