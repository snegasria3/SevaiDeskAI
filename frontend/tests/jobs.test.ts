import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { findWall } from "../src/lib/background";
import { looksOfficial } from "../src/lib/cards";
import { customersIn, withoutCustomers } from "../src/lib/customers";
import type { Customer } from "../src/lib/details";
import { missingDetails } from "../src/lib/formDetails";
import { cardWords } from "../src/lib/jobWords";
import { filled, LETTERS } from "../src/lib/letters";
import { nextStep } from "../src/lib/nextStep";
import { EMPTY } from "../src/lib/case";
import { practiceFor, TEN } from "../src/lib/portals";
import { listener } from "../src/lib/silence";
import { TRIALS, trialPapers } from "../src/lib/trials";
import type { Service } from "../src/lib/types";
import { callWords } from "../src/lib/calls";
import { newNames } from "../src/pages/tools/newNames";
import { TOOL_GROUPS, TOOL_LIST } from "../src/pages/tools/toolList";

const service = (id: string): Service =>
  JSON.parse(readFileSync(`../knowledge/services/${id}.json`, "utf8"));
const person = (name: string, more = {}): Customer => ({
  id: name,
  at: 0,
  fields: { name, ...more },
  files: [],
});

describe("words for a card, read without AI", () => {
  it.each([
    [
      "Meena Ravi, teacher, Example School",
      { name: "Meena Ravi", role: "teacher", org: "Example School" },
    ],
    [
      "name Arun, role driver, blood group O+, phone 9000000001",
      { name: "Arun", role: "driver", blood: "O+", phone: "9000000001" },
    ],
    [
      "Make an ID card for Kavin Raja, manager at Sample Stores",
      { name: "Kavin Raja", role: "manager", org: "Sample Stores" },
    ],
    ["பெயர் மீனா, கடை: மாதிரி ஸ்டோர்ஸ்", { name: "மீனா", org: "மாதிரி ஸ்டோர்ஸ்" }],
    ["make an id card", {}],
    ["shop owner", { role: "shop owner" }],
  ])("%s", (text, expected) => {
    expect(cardWords(text)).toEqual(expected);
  });
});

describe("cards that belong to the state", () => {
  it.each([
    "Tamil Nadu Government",
    "Police Department",
    "அரசு அலுவலகம்",
    "UIDAI",
  ])("refuses %s", (org) => expect(looksOfficial(org)).toBe(true));
  it.each(["Example School", "Sample Stores", "மாதிரி பள்ளி"])(
    "allows %s",
    (org) => expect(looksOfficial(org)).toBe(false),
  );
});

describe("a wall behind a person", () => {
  const picture = (wall: (x: number, y: number) => number[]) => {
    const [w, h] = [60, 80];
    const px = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const me = x > 18 && x < 42 && y > 20;
        px.set([...(me ? [90, 40, 30] : wall(x, y)), 255], (y * w + x) * 4);
      }
    return findWall(px, w, h);
  };
  it("is found, also with a slow shadow on it", () => {
    const { mask, plain } = picture((x) => [200 - x, 205 - x, 215 - x]);
    expect(plain).toBe(true);
    expect(mask[5 * 60 + 5]).toBe(1);
    expect(mask[60 * 60 + 55]).toBe(1);
    expect(mask[50 * 60 + 30]).toBe(0);
  });
  it("is called not plain when it has many colours", () => {
    const { plain } = picture((x, y) => [(x * 53) % 256, (y * 91) % 256, 40]);
    expect(plain).toBe(false);
  });
});

describe("saved customers in a message", () => {
  const all = [
    person("Lakshmi Murugan", { mobile: "9000000001" }),
    person("Lakshmi Devan"),
    person("Kavin Raja"),
  ];
  it("are found by full name or mobile number", () => {
    expect(customersIn("income for Lakshmi Murugan", all).sure).toEqual([
      all[0],
    ]);
    expect(customersIn("pan for 90000 00001", all).sure).toEqual([all[0]]);
  });
  it("are offered when only the first name fits", () => {
    const { sure, maybe } = customersIn("lakshmi came again", all);
    expect(sure).toEqual([]);
    expect(maybe).toEqual([all[0], all[1]]);
  });
  it("are taken out of the line that AI gets", () => {
    const line = withoutCustomers("PAN for Lakshmi Murugan 9000000001", all);
    expect(line).not.toMatch(/lakshmi|murugan|9000/i);
    expect(line).toMatch(/PAN/);
  });
});

describe("files and letters", () => {
  it("names files after the customer and the paper", () => {
    const files = [
      "IMG_1.jpg",
      "aadhaar card.pdf",
      "aadhar back.jpg",
      "scan.PDF",
    ];
    expect(
      newNames(
        files.map((name) => ({ name })),
        "Kavitha S",
      ),
    ).toEqual([
      "kavitha-s-1.jpg",
      "kavitha-s-aadhaar.pdf",
      "kavitha-s-aadhaar-2.jpg",
      "kavitha-s-2.pdf",
    ]);
  });
  it.each(["ta", "en"] as const)("fills every letter in %s", (lang) => {
    const c = person("Meena Ravi", { mobile: "9000000001" });
    for (const l of LETTERS) {
      const text = filled(l.body[lang], c, lang);
      expect(text).toContain("Meena Ravi");
      expect(text).not.toMatch(/\{\w+\}/);
    }
  });
});

describe("the ten practice applications", () => {
  it.each(TEN)("%s has a portal, a person and every paper", (id) => {
    const s = service(id);
    const t = TRIALS[id];
    expect(practiceFor(s)).toMatch(
      new RegExp(`/practice/apply.html\\?f=${id}$`),
    );
    expect(missingDetails(s, t.details)).toEqual([]);
    for (const q of s.questions)
      if (!q.ask_if || t.answers[q.ask_if.q] === q.ask_if.eq)
        expect(t.answers).toHaveProperty(q.id);
    for (const p of trialPapers(s, t))
      expect(s.requirements.map((r) => r.id)).toContain(p.for);
  });
  it("uses numbers that cannot be real", () => {
    for (const t of Object.values(TRIALS)) {
      expect(t.details.aadhaar).toMatch(/^0000/);
      expect(t.details.mobile).toMatch(/^90000000/);
    }
  });
  it("asks for details, not papers, where no paper is needed", () => {
    const s = service("udyam");
    const job = { ...EMPTY, service: s, answers: TRIALS.udyam.answers };
    expect(nextStep(job)?.type).toBe("details");
  });
});

it("lists every tool once, with words for the chat in both languages", () => {
  const ids = TOOL_LIST.map((t) => t.id);
  expect(new Set(ids).size).toBe(ids.length);
  expect(TOOL_GROUPS.flatMap((g) => g.tools).length).toBe(ids.length);
  for (const t of TOOL_LIST) {
    expect(t.ask.ta).toMatch(/[\u0b80-\u0bff]/);
    expect(t.ask.en.length).toBeGreaterThan(5);
  }
});

describe("speaking", () => {
  it("ends when the speaker has been quiet for a moment", () => {
    const check = listener();
    expect(check(0.004, 0)).toBe("wait");
    expect(check(0.2, 500)).toBe("wait");
    // A short pause inside a sentence does not end it.
    expect(check(0.004, 1500)).toBe("wait");
    expect(check(0.2, 1800)).toBe("wait");
    expect(check(0.004, 3400)).toBe("done");
  });
  it("gives up when nobody speaks, also beside a fan", () => {
    const check = listener();
    for (let at = 0; at < 8000; at += 80) expect(check(0.03, at)).toBe("wait");
    expect(check(0.03, 8080)).toBe("nobody");
  });
  it("a call never says a name or an application number, and says that it is AI", () => {
    const made = {
      customer: "Meena Ravi",
      number: "TN-7120260001",
      label_en: "Income Certificate",
      label_ta: "வருமானச் சான்றிதழ்",
      sent: Date.UTC(2026, 11, 28, 9),
    };
    for (const status of ["open", "sent", "returned", "approved", "given"])
      for (const lang of ["ta", "en"]) {
        const words = callWords(
          { ...made, status } as never,
          "Example Centre",
          lang as "ta" | "en",
        );
        expect(words).toMatch(/AI/);
        expect(words.length).toBeLessThan(500);
        expect(words).not.toMatch(/Meena|Ravi|TN-|7120/);
        expect(words).toContain(lang === "ta" ? made.label_ta : made.label_en);
      }
  });
});
