// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
  compareDates,
  compareNames,
  fieldsFromText,
  findConflicts,
} from "../src/lib/compare";
import { padJpeg, setJpegDpi, sniff } from "../src/lib/image";
import { sheetLayout } from "../src/lib/pdf";
import type { Doc } from "../src/lib/types";
import { encodeWav } from "../src/lib/wav";
import { parsePages } from "../src/lib/pages";

const doc = (id: string, role: string, fields: Doc["fields"]) =>
  ({ id, role, fields }) as Doc;

describe("names", () => {
  it.each([
    ["Meena Ravi", "RAVI MEENA", null],
    ["Tmt. Meena Ravi", "Meena  Ravi", null],
    ["R. Meena", "Meena Ravi", "initials"],
    ["Meena Ravi", "Meenaa Ravi", "spelling"],
    ["மீனா ரவி", "Meena Ravi", "script"],
    ["Meena Ravi", "Suresh Babu", "value"],
  ])("%s / %s", (a, b, want) => expect(compareNames(a, b)).toBe(want));
});

describe("dates", () => {
  it.each([
    ["12/04/1998", "1998-04-12", null],
    ["12 April 1998", "12.04.1998", null],
    ["12/04/1998", "04/12/1998", "date_order"],
    ["12/04/1998", "21/04/1998", "value"],
  ])("%s / %s", (a, b, want) => expect(compareDates(a, b)).toBe(want));
});

describe("conflicts", () => {
  it("does not compare different people", () => {
    expect(
      findConflicts([
        doc("f1", "applicant", { name: "Meena Ravi" }),
        doc("f2", "family_head", { name: "Ravi Kumar" }),
      ]),
    ).toEqual([]);
  });
  it("checks the father's own paper against the father named by the applicant", () => {
    const [c] = findConflicts([
      doc("f1", "applicant", { father_name: "Ravi Kumar" }),
      doc("f2", "father", { name: "Suresh Babu" }),
    ]);
    expect(c.field).toBe("father_name");
  });
  it("reopens when a value is edited", () => {
    const id = (dob: string) =>
      findConflicts([
        doc("f1", "applicant", { date_of_birth: "12/04/1998" }),
        doc("f2", "applicant", { date_of_birth: dob }),
      ])[0].id;
    expect(id("21/04/1998")).not.toBe(id("22/04/1998"));
  });
});

it("reads labelled PDF lines without mixing up the father", () => {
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

describe("jpeg bytes", () => {
  const jpeg = new Uint8Array([
    0xff, 0xd8, 0xff, 0xe0, 0, 16, 0x4a, 0x46, 0x49, 0x46, 0, 1, 1, 0, 0, 1, 0,
    1, 0, 0, 0xff, 0xd9,
  ]);
  it("writes DPI", () => {
    const out = setJpegDpi(jpeg, 200);
    expect([
      out[13],
      (out[14] << 8) + out[15],
      (out[16] << 8) + out[17],
    ]).toEqual([1, 200, 200]);
  });
  it("pads to at least the minimum and stays a JPEG", () => {
    for (const target of [23, 20480, 70000]) {
      const out = padJpeg(jpeg, target);
      expect(out.length).toBeGreaterThanOrEqual(target);
      expect(out.length).toBeLessThanOrEqual(target + 4);
      expect(sniff(out)).toBe("image/jpeg");
      expect([...out.slice(-2)]).toEqual([0xff, 0xd9]);
    }
  });
});

it("lays photos out inside the paper", () => {
  const o = {
    photoMm: [35, 45] as [number, number],
    copies: 99,
    gapMm: 3,
    marks: true,
  };
  for (const paper of ["a4", "4x6"] as const) {
    const s = sheetLayout({ ...o, paper });
    expect(s.spots.length).toBe(s.room);
    for (const p of s.spots) {
      expect(p.x + 35).toBeLessThanOrEqual(s.paper[0]);
      expect(p.y + 45).toBeLessThanOrEqual(s.paper[1]);
    }
  }
  expect(sheetLayout({ ...o, paper: "4x6", photoMm: [300, 300] }).room).toBe(0);
});

it("reads page ranges", () => {
  expect(parsePages("1-2, 4", 4)).toEqual([0, 1, 3]);
  for (const bad of ["", "0", "5", "3-1", "a"])
    expect(parsePages(bad, 4)).toBeNull();
});

it("writes a 16 kHz mono WAV", async () => {
  const view = new DataView(
    await new Response(encodeWav(new Float32Array(1600))).arrayBuffer(),
  );
  expect([
    view.getUint16(22, true),
    view.getUint32(24, true),
    view.byteLength,
  ]).toEqual([1, 16000, 3244]);
});
