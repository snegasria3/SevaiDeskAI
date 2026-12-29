// @vitest-environment node
import { describe, expect, it } from "vitest";
import eshram from "../../knowledge/services/eshram.json";
import pan from "../../knowledge/services/pan-new.json";
import { EMPTY, type Job } from "../src/lib/case";
import { withFacts } from "../src/lib/facts";
import { signatureIn } from "../src/lib/image";
import { isListed, nextStep, nextText } from "../src/lib/nextStep";
import { typedAnswer } from "../src/lib/typedAnswer";
import type { Doc, Service } from "../src/lib/types";

const PAN = pan as unknown as Service;
const TODAY = "2026-12-29";
const job = (more: Partial<Job>): Job => ({ ...EMPTY, service: PAN, ...more });
const asks = (j: Job) => {
  const next = nextStep(j);
  return next?.type === "question" ? next.question.id : next?.type;
};
const ADULT = { "has-pan": false, minor: false, "free-epan": false };

describe("questions come first", () => {
  it("asks one after the other, and shows the list when all are answered", () => {
    expect(asks(job({}))).toBe("has-pan");
    expect(asks(job({ answers: { "has-pan": false } }))).toBe("minor");
    expect(asks(job({ answers: { "has-pan": false, minor: false } }))).toBe(
      "free-epan",
    );
    expect(asks(job({ answers: { "has-pan": false, minor: true } }))).toBe(
      "born-after",
    );
    expect(isListed(job({ answers: { "has-pan": false } }))).toBe(false);
    expect(isListed(job({ answers: ADULT }))).toBe(true);
  });
  it("goes on when the operator is not sure", () => {
    const later = ["has-pan", "minor"];
    expect(isListed(job({ later }))).toBe(true);
  });
  it("stops with the official reason, until the operator goes on", () => {
    const has = job({ answers: { "has-pan": true } });
    const next = nextStep(has);
    expect(next?.type).toBe("stop");
    expect(nextText(next, "en")).toMatch(/illegal/);
    expect(isListed(has)).toBe(false);
    const on = { ...has, later: ["stop-has-pan"] };
    expect(asks(on)).toBe("minor");
  });
  it("takes an age between two limits from the date of birth", () => {
    const paper = (born: string) =>
      ({
        id: "f1",
        role: "applicant",
        kind: "aadhaar",
        fields: { date_of_birth: born },
      }) as Doc;
    const service = eshram as unknown as Service;
    const age = (born: string) =>
      withFacts(job({ service, docs: [paper(born)] })).answers.age;
    expect(age("12/04/1998")).toBe(true);
    expect(age("12/04/1950")).toBe(false);
    expect(age("12/04/2020")).toBe(false);
  });
});

describe("typed answers", () => {
  const [has, minor] = PAN.questions;
  it.each([
    ["no", false],
    ["No.", false],
    ["illa", false],
    ["இல்லை", false],
    ["yes, he has", true],
    ["ஆமாம்", true],
    ["not sure", "unsure"],
    ["தெரியாது", "unsure"],
    ["does he need one?", null],
    ["november", null],
    ["no he lost the old card last year in the bus", null],
  ])("%s", (text, want) => expect(typedAnswer(has, text, TODAY)).toBe(want));
  it.each([
    ["25", false],
    ["he is 25 years old", false],
    ["age 12", true],
    ["வயது 12", true],
    ["12/04/1998", false],
    ["500", null],
  ])("an age: %s", (text, want) =>
    expect(typedAnswer(minor, text, TODAY)).toBe(want),
  );
  it("does not take a number for an answer that is not about age", () => {
    expect(typedAnswer(has, "25", TODAY)).toBe(null);
  });
});

describe("a signature in a screenshot", () => {
  const [W, H] = [360, 700];
  /** White paper with a bar and icons at the top, grey bands at the sides and a pen line. */
  const screen = () => {
    const light = new Uint8Array(W * H).fill(250);
    const dark = (x: number, y: number, w: number, h: number) => {
      for (let j = y; j < y + h; j++) light.fill(20, j * W + x, j * W + x + w);
    };
    for (let i = 0; i < 6; i++) dark(20 + i * 12, 30, 7, 10); // words in the bar
    dark(300, 28, 14, 14); // an icon
    dark(0, 70, W, 2); // a line across the page
    for (let x = 90; x < 270; x++) {
      const y = 340 + Math.round(30 * Math.sin(x / 9));
      dark(x, y, 2, 3);
    }
    dark(276, 372, 3, 3); // the dot after the name
    return light;
  };
  it("keeps the pen line and leaves the rest of the screen out", () => {
    const box = signatureIn(screen(), 250, W, H);
    const [left, top] = [box.x * W, box.y * H];
    const [right, bottom] = [left + box.w * W, top + box.h * H];
    expect(left).toBeGreaterThan(65);
    expect(left).toBeLessThanOrEqual(90);
    expect(right).toBeGreaterThanOrEqual(279);
    expect(right).toBeLessThan(310);
    expect(top).toBeGreaterThan(280);
    expect(bottom).toBeLessThan(410);
  });
  it("keeps the whole picture when there is no line", () => {
    const empty = new Uint8Array(W * H).fill(250);
    expect(signatureIn(empty, 250, W, H)).toEqual({ x: 0, y: 0, w: 1, h: 1 });
  });
});
