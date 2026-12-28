import { describe, expect, it } from "vitest";
import { receiptIn } from "../extension/receipt";
import { choiceFor } from "../src/lib/choices";
import { fromCase } from "../src/lib/customers";
import { detailFor } from "../src/lib/details";
import { namePartOf, splitName } from "../src/lib/names";
import { pickOption } from "../src/lib/options";
import { fieldsFromText, isAadhaar, kindFromText } from "../src/lib/paperText";
import { insideFrame, portraitCrop } from "../src/lib/portrait";
import type { Doc } from "../src/lib/types";

describe("the text of a PDF", () => {
  const letter = [
    "Unique Identification Authority of India",
    "Meena Ravi",
    "Address: 12 Example Street, Omalur, Salem, Tamil Nadu - 636455",
    "Mobile: 9000000001",
    "Your Aadhaar No. :",
    "2345 6789 0124",
  ].join("\n");
  it("knows an Aadhaar and keeps its mobile number", () => {
    expect(kindFromText(letter)).toBe("aadhaar");
    expect(fieldsFromText(letter)).toMatchObject({
      mobile: "9000000001",
      aadhaar: "234567890124",
    });
  });
  it("takes no number that fails its own check digit", () => {
    expect(isAadhaar("234567890124")).toBe(true);
    expect(isAadhaar("234567890125")).toBe(false);
    expect(
      fieldsFromText(letter.replace("0124", "0125")).aadhaar,
    ).toBeUndefined();
  });
  it("reads labelled lines without mixing up the father", () => {
    expect(
      fieldsFromText(
        "Father's name: Ravi Kumar\nName: Meena Ravi\nபிறந்த தேதி: 12/04/1998",
      ),
    ).toEqual({
      father_name: "Ravi Kumar",
      name: "Meena Ravi",
      date_of_birth: "12/04/1998",
    });
  });
});

it("suggests an Indian citizen when an Indian office gave the paper", () => {
  const doc = (kind: string) =>
    ({ id: "d1", kind, role: "applicant", fields: { name: "Meena" } }) as Doc;
  const read = (kind: string) =>
    fromCase([doc(kind)], {}, null, null, [], {}).fields;
  expect(read("aadhaar").citizen).toBe("Indian");
  expect(read("bank_passbook").citizen).toBeUndefined();
  expect(detailFor("Whether Citizen of India")).toBe("citizen");
  expect(detailFor("Senior citizen")).toBeNull();
  expect(pickOption(["No", "Yes"], "Indian")).toBe(1);
});

describe("names in three boxes", () => {
  it.each([
    ["Meena Ravi", "", ["Meena", "", "Ravi"]],
    ["Meena Lakshmi Ravi", "", ["Meena", "Lakshmi", "Ravi"]],
    ["Meena", "", ["Meena", "", ""]],
    ["R. Meena", "Ravi Kumar", ["Meena", "", "Ravi Kumar"]],
    ["Meena R", "Kumar", ["Meena", "", "R"]],
    ["ரா. மீனா", "", ["மீனா", "", "ரா"]],
  ])("%s", (name, father, parts) => {
    const n = splitName(name, father);
    expect([n.first, n.middle, n.last]).toEqual(parts);
  });
  it("knows a name with an initial, which the operator looks at", () => {
    expect(splitName("R. Meena", "Ravi").initial).toBe(true);
    expect(splitName("Meena Ravi", "Ravi").initial).toBe(false);
  });
  it("finds the part in the words or in the box's own name", () => {
    expect(namePartOf("Last Name / Surname")).toBe("last");
    expect(namePartOf("first name")).toBe("first");
    expect(namePartOf("m name end")).toBe("middle");
    expect(namePartOf("Father's name")).toBeNull();
  });
});

describe("choices that follow from the application", () => {
  const PAN = [
    "New PAN - Form No. 93 (Indian Citizen)",
    "New PAN - Form No. 94 (Indian Entity)",
    "New PAN - Form No. 95 (Foreign Citizen)",
    "Changes or Correction in existing PAN Data / Reprint of PAN Card",
  ];
  it("chooses the kind of PAN application", () => {
    expect(choiceFor("pan-new", PAN)).toBe(PAN[0]);
    expect(choiceFor("pan-correction", PAN)).toBe(PAN[3]);
    expect(choiceFor("", PAN)).toBeNull();
  });
  it("chooses a person among kinds of applicants, and nothing else", () => {
    const list = ["ASSOCIATION OF PERSONS", "COMPANY", "TRUST", "INDIVIDUAL"];
    expect(choiceFor("pan-new", list)).toBe("INDIVIDUAL");
    expect(
      choiceFor("pan-new", ["Aadhaar card", "PAN card", "Passport"]),
    ).toBeNull();
    expect(choiceFor("income", ["SC", "ST", "BC", "General"])).toBeNull();
  });
  it("does not take the kind of application for a PAN or a community", () => {
    expect(detailFor("Select PAN Application Type")).toBeNull();
    expect(detailFor("Select Applicant Category (Individual, Trust)")).toBe(
      null,
    );
    expect(detailFor("Category")).toBe("community");
  });
});

describe("what a portal says after the last button", () => {
  it.each([
    [
      "Your application has been submitted successfully. Application No: TN-2026-0001",
      "TN-2026-0001",
    ],
    ["Form submitted successfully. Thank you.", ""],
    ["விண்ணப்பம் சமர்ப்பிக்கப்பட்டது. விண்ணப்ப எண்: TN12345678", "TN12345678"],
    ["Acknowledgement Number 881900112233445", "881900112233445"],
  ])("%s", (text, number) => expect(receiptIn(text)).toEqual({ number }));
  it("does not take a form or an error for a receipt", () => {
    expect(receiptIn("Fill the application form and press Submit")).toBeNull();
    expect(receiptIn("Session expired. Please log in again.")).toEqual({
      number: "",
      failed: true,
    });
  });
});

describe("a portrait", () => {
  /** A picture with rulers on two sides and a frame line around the photo. */
  const framed = (w: number, h: number) => {
    const px = new Uint8ClampedArray(w * h * 4).fill(255);
    const put = (x: number, y: number, v: number) =>
      px.fill(v, (y * w + x) * 4, (y * w + x) * 4 + 3);
    for (let y = 40; y < h - 20; y++)
      for (let x = 60; x < w - 20; x++) {
        const line = x < 63 || y < 43 || x >= w - 23 || y >= h - 23;
        put(x, y, line ? 30 : 235);
      }
    // The figures beside the frame are short, so they are no frame.
    for (let y = 100; y < 130; y++) for (let x = 20; x < 30; x++) put(x, y, 0);
    return px;
  };
  it("leaves the rulers and the frame out", () => {
    const box = insideFrame(framed(400, 480), 400, 480)!;
    expect(box.x * 400).toBeGreaterThan(62);
    expect(box.x * 400).toBeLessThan(72);
    expect((box.x + box.w) * 400).toBeLessThan(378);
    expect((box.y + box.h) * 480).toBeLessThan(458);
  });
  it("finds no frame in a plain photo", () => {
    const px = new Uint8ClampedArray(200 * 240 * 4).fill(220);
    expect(insideFrame(px, 200, 240)).toBeNull();
  });
  it("puts the head in the middle and stays inside the photo", () => {
    const photo = { x: 0.2, y: 0.1, w: 0.7, h: 0.8 };
    const head = { x: 0.4, y: 0.2, w: 0.3, h: 0.4 };
    const c = portraitCrop({ photo, head }, 1000, 1000, 35 / 45);
    expect(head.h / c.h).toBeCloseTo(0.72);
    expect(c.x + c.w / 2).toBeCloseTo(0.55);
    expect((c.w * 1000) / (c.h * 1000)).toBeCloseTo(35 / 45);
    const near = portraitCrop(
      { photo, head: { ...head, y: 0.1 } },
      1000,
      1000,
      35 / 45,
    );
    expect(near.y).toBeCloseTo(0.1);
  });
});
