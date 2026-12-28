// @vitest-environment node
import { describe, expect, it } from "vitest";
import pan from "../../knowledge/services/pan-new.json";
import income from "../../knowledge/services/income.json";
import { fileFor, fileFrom } from "../extension/files";
import type { Person } from "../extension/store";
import { EMPTY, type Job } from "../src/lib/case";
import { findConflicts } from "../src/lib/compare";
import {
  CHOICES,
  detailsFor,
  missingDetails,
  SHAPE,
  tidyValue,
} from "../src/lib/formDetails";
import { nextStep, openDifferences, personOf } from "../src/lib/nextStep";
import { decidingItem, holds, neededFor, papersFor } from "../src/lib/rules";
import type { Doc, Service } from "../src/lib/types";

const PAN = pan as unknown as Service;
const INCOME = income as unknown as Service;
const doc = (id: string, more: Partial<Doc>) =>
  ({
    id,
    role: "applicant",
    fields: {},
    readings: {},
    stage: "read",
    requirementId: null,
    ...more,
  }) as Doc;
const job = (more: Partial<Job>): Job => ({ ...EMPTY, service: PAN, ...more });
const need = (word: RegExp) =>
  PAN.requirements.find((r) => word.test(r.label_en))!.id;
const [ID, ADDRESS, BIRTH] = [/identity/i, /address/i, /birth/i].map(need);
const card = doc("f1", {
  kind: "aadhaar",
  requirementId: ID,
  fields: {
    name: "Meena Ravi",
    father_name: "R Kumar",
    date_of_birth: "12/04/1998",
  },
});
const marks = doc("f2", {
  kind: "mark_sheet",
  requirementId: BIRTH,
  fields: {
    name: "Meenaa Ravi",
    father_name: "Suresh Babu",
    date_of_birth: "21/04/1998",
  },
});

describe("which papers are needed", () => {
  it("leaves an unanswered question open", () => {
    const node = {
      all: [
        { q: "a", eq: true },
        { q: "b", eq: true },
      ],
    };
    expect(holds(node, {})).toBe(null);
    expect(holds(node, { b: false })).toBe(false);
    expect(holds(node, { a: true, b: true })).toBe(true);
    expect(holds({ any: node.all }, { a: true })).toBe(true);
  });
  it("lets one Aadhaar prove identity and address, but not the birth date", () => {
    const j = job({ docs: [card] });
    const ids = neededFor(PAN, {}).map((r) => r.id);
    expect(ids).toEqual(expect.arrayContaining([ID, ADDRESS, BIRTH]));
    expect(papersFor(j, ADDRESS)).toEqual([card]);
    expect(papersFor(j, BIRTH)).toEqual([]);
  });
});

describe("differences follow the service's rule", () => {
  const docs = [card, marks];
  const of = (field: string) =>
    findConflicts(docs).find((c) => c.field === field)!;
  const wins = (field: string) => {
    const c = of(field);
    const n = decidingItem(PAN, c, docs);
    return c.items[n]?.docId;
  };
  it("takes the name from Aadhaar and the date from its proof", () => {
    expect(wins("name")).toBe("f1");
    expect(wins("date_of_birth")).toBe("f2");
  });
  it("does not stop for a detail that no paper has to prove", () => {
    const open = openDifferences(job({ docs })).map((c) => c.field);
    expect(open).toEqual(expect.arrayContaining(["name", "date_of_birth"]));
    expect(open).not.toContain("father_name");
    expect(
      openDifferences(job({ docs, service: INCOME })).map((c) => c.field),
    ).toContain("father_name");
  });
  it("puts what the operator chose into the form", () => {
    const j = job({ docs, details: { date_of_birth: "1998-04-21" } });
    expect(personOf(j, null).fields.date_of_birth).toBe("1998-04-21");
  });
});

describe("details a form needs", () => {
  const known = Object.fromEntries(detailsFor(PAN).map((k) => [k, "x"]));
  it("are asked once, and never when they are known", () => {
    const answers = Object.fromEntries(
      PAN.questions.map((q) => [q.id, false as const]),
    );
    const j = job({ docs: [card], answers });
    expect(nextStep(j)?.type).toBe("details");
    expect(nextStep({ ...j, details: known })?.type).toBe("finish");
    expect(nextStep({ ...j, later: ["details"] })?.type).toBe("finish");
    expect(missingDetails(PAN, known)).toEqual([]);
  });
  it("notice slips", () => {
    const ok = (k: string, v: string) => SHAPE[k].test.test(tidyValue(k, v));
    expect(ok("mobile", "+91 90000 00001")).toBe(true);
    expect(ok("mobile", "12345")).toBe(false);
    expect(ok("pincode", "636 455")).toBe(true);
    expect(ok("aadhaar", "0000 1111 2222")).toBe(true);
    expect(ok("income", "72,000")).toBe(true);
    expect(CHOICES.gender.length).toBe(3);
  });
});

describe("which file goes into an upload box", () => {
  const file = (kind: string, more = {}) => ({
    id: kind,
    name: kind + ".pdf",
    kind,
    ...more,
  });
  const person = {
    files: [
      file("aadhaar", { need: "identity", title: "Proof of identity" }),
      file("mark_sheet", { need: "dob", title: "Proof of date of birth" }),
      file("photo"),
      file("trade", { need: "trade", title: "Trade and turnover details" }),
    ],
  } as unknown as Person;
  const pick = (label: string) => {
    const key = fileFor(label, person);
    return key && (fileFrom(person, key)?.kind ?? null);
  };
  it.each([
    ["Proof of identity", "aadhaar"],
    ["Proof of address / முகவரிச் சான்று", "aadhaar"],
    ["Upload address proof (PDF)", "aadhaar"],
    ["Proof of Date of Birth", "mark_sheet"],
    ["பிறந்த தேதி சான்று", "mark_sheet"],
    ["Passport size photo", "photo"],
    ["Turnover and trade details", "trade"],
    ["Community certificate", null],
    ["Passport", null],
  ])("%s", (label, want) => expect(pick(label)).toBe(want));
  it("keeps the Aadhaar number apart from the Aadhaar file", () => {
    expect(fileFrom(person, "aadhaar")).toBeUndefined();
    expect(fileFrom(person, "file:aadhaar")?.kind).toBe("aadhaar");
  });
  it("never offers Aadhaar as proof of a birth date", () => {
    const only = { files: [person.files[0]] } as unknown as Person;
    expect(fileFrom(only, "file:birth_proof")).toBeUndefined();
  });
});
