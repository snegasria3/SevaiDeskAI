import { describe, expect, it } from "vitest";
import { detailsIn, forAi } from "../src/lib/chatDetails";
import { EMPTY, type Job } from "../src/lib/case";
import { splitAddress } from "../src/lib/customers";
import { ageOf, withFacts } from "../src/lib/facts";
import type { Doc, Service } from "../src/lib/types";

const MISSING = ["mobile", "mother_name", "email", "aadhaar", "village"];

describe("details typed in the chat", () => {
  it.each<[string, Record<string, string>]>([
    [
      "9000000001, meena@example.com",
      { mobile: "9000000001", email: "meena@example.com" },
    ],
    [
      "Mobile number\n9000000001\nEmail\nmeena@example.com\nVillage or town\nOmalur",
      { mobile: "9000000001", email: "meena@example.com", village: "Omalur" },
    ],
    [
      "mother's name is Selvi and village Omalur",
      { mother_name: "Selvi", village: "Omalur" },
    ],
    ["mother name Selvi Ravi", { mother_name: "Selvi Ravi" }],
    ["கைபேசி எண் 9000000001", { mobile: "9000000001" }],
    ["gender female", { gender: "Female" }],
    ["date of birth is 12/04/1998", { date_of_birth: "1998-04-12" }],
  ])("%s", (text, values) => {
    expect(detailsIn(text, MISSING).values).toEqual(values);
  });
  it.each([
    "Father gets a salary, no land",
    "father is a farmer",
    "name does not match",
    "name is different in aadhaar",
    "I need an income certificate",
    "community certificate for my son",
    "is mobile number needed?",
    "why do you ask the email",
    "i need to apply new pan",
    "address proof is missing",
    "my otp is 123456",
    "aadhaar card is ready",
  ])("takes nothing from: %s", (text) => {
    expect(detailsIn(text, MISSING)).toMatchObject({ values: {}, wrong: [] });
  });
  it("takes a bare word only when one detail is open", () => {
    expect(detailsIn("Omalur", ["village"]).values).toEqual({
      village: "Omalur",
    });
    expect(detailsIn("Omalur", MISSING).values).toEqual({});
    expect(detailsIn("thanks", ["village"]).values).toEqual({});
  });
  it("keeps the question and gives AI no number or email", () => {
    const { values, rest } = detailsIn(
      "mobile 9000000001, what is the fee for this?",
      MISSING,
    );
    expect(values).toEqual({ mobile: "9000000001" });
    expect(rest).toBe("what is the fee for this?");
    expect(forAi("call 90000 00001 or a@b.com")).toBe("call #1 or (email)");
  });
  it("says what is wrong with a number", () => {
    const { values, wrong } = detailsIn("mobile 12345", MISSING);
    expect(values).toEqual({});
    expect(wrong[0].wrong?.en).toContain("10 digits");
  });
});

describe("facts from the papers", () => {
  const pan = {
    questions: [
      {
        id: "minor",
        ask_if: null,
        known_by: { detail: "date_of_birth", under: 18, since: null },
      },
      {
        id: "born-after",
        ask_if: { q: "minor", eq: true },
        known_by: { detail: "date_of_birth", under: null, since: "2023-10-01" },
      },
    ],
  } as unknown as Service;
  const paper = (dob: string, role = "applicant") =>
    ({ role, fields: { date_of_birth: dob } }) as Doc;
  const job = (...docs: Doc[]): Job => ({ ...EMPTY, service: pan, docs });

  it("answers the age question from the birth date", () => {
    const out = withFacts(job(paper("12/04/1998"), paper("1998-04-12")));
    expect(out.answers).toEqual({ minor: false });
    expect(out.fromPapers).toEqual(["minor"]);
    expect(ageOf(out)).toBeGreaterThan(27);
  });
  it("answers both questions for a small child", () => {
    const year = new Date().getFullYear();
    expect(withFacts(job(paper(`01/01/${year}`))).answers).toEqual({
      minor: true,
      "born-after": true,
    });
  });
  it("still asks when papers would give different answers", () => {
    const year = new Date().getFullYear();
    const out = withFacts(job(paper("12/04/1980"), paper(`01/01/${year - 5}`)));
    expect(out.answers).toEqual({});
  });
  it("uses a difference that changes nothing, and ignores other people", () => {
    expect(
      withFacts(
        job(
          paper("12/04/1998"),
          paper("21/04/1998"),
          paper("1/1/2020", "guardian"),
        ),
      ).answers,
    ).toEqual({ minor: false });
  });
  it("keeps what the operator said", () => {
    const said = { ...job(paper("12/04/1998")), answers: { minor: true } };
    expect(withFacts(said).answers.minor).toBe(true);
  });
});

describe("the place in an address", () => {
  it.each([
    [
      "12 Gandhi Street, Maathiripuram, Omalur Taluk, Salem District, Tamil Nadu - 636455",
      "Maathiripuram",
    ],
    [
      "C/O: Ravi, 12, Gandhi Street, VTC: Omalur, PO: Omalur, Sub District: Omalur, District: Salem, State: Tamil Nadu, PIN Code: 636455",
      "Omalur",
    ],
    ["Near the temple", undefined],
  ])("%s", (address, village) => {
    const out = splitAddress(address);
    expect(out.village).toBe(village);
    if (village) expect(out.district).toBe("Salem");
  });
});
