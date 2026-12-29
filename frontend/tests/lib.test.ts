// @vitest-environment node
import { forEars } from "../src/lib/useVoice";
import { describe, expect, it, vi } from "vitest";
import { api, ApiError } from "../src/lib/api";
import {
  compareDates,
  compareNames,
  findConflicts,
  settle,
} from "../src/lib/compare";
import { readLimits } from "../src/lib/fileLimits";
import { bestPapers } from "../src/lib/enhance";
import { padJpeg, setJpegDpi, sniff } from "../src/lib/image";
import { sheetLayout } from "../src/lib/pdf";
import type { Doc } from "../src/lib/types";
import { pack, seal, unpack, unseal } from "../src/lib/vault";
import { encodeWav } from "../src/lib/wav";
import { parsePages } from "../src/lib/pages";

const doc = (id: string, role: string, fields: Doc["fields"]) =>
  ({ id, role, fields, readings: {} }) as Doc;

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

describe("two readings of one page", () => {
  const eye = { name: "Kavitha M", date_of_birth: "12/04/1998" };
  const paper = (reader: Doc["fields"], fields: Doc["fields"] = eye) => ({
    ...doc("f1", "applicant", fields),
    fieldSource: "sarvam" as const,
    readings: { eye, reader },
  });
  it("reports only what differs, and stops once the operator corrects it", () => {
    const reader = { name: "Kavitha M", date_of_birth: "13/04/1998" };
    expect(findConflicts([paper(reader)]).map((c) => c.reason)).toEqual([
      "two_readings",
    ]);
    const corrected = { ...eye, date_of_birth: "13/04/1998" };
    expect(findConflicts([paper(reader, corrected)])).toEqual([]);
  });
});

describe("page corners", () => {
  const square = (o: number) => [
    { x: o, y: o },
    { x: 1 - o, y: o },
    { x: 1 - o, y: 1 - o },
    { x: o, y: 1 - o },
  ];
  it("uses the exact local edges only when both agree", () => {
    const best = (ai: number[], local: number[]) =>
      bestPapers(ai.map(square), local.map(square));
    expect(best([0.1], [0.11])).toEqual([square(0.11)]);
    expect(best([0.1], [0.3])).toEqual([square(0.1)]);
    expect(best([0.1], [])).toEqual([square(0.1)]);
    expect(best([], [0.1])).toEqual([]);
  });
  const half = (top: number) => [
    { x: 0.1, y: top },
    { x: 0.9, y: top },
    { x: 0.9, y: top + 0.35 },
    { x: 0.1, y: top + 0.35 },
  ];
  it("keeps both sides of a card when the model saw only one", () => {
    const local = [half(0.1), half(0.55)];
    expect(bestPapers([half(0.1)], local)).toEqual(local);
    expect(bestPapers([], local)).toEqual(local);
  });
  it("cuts around two cards on pale paper without losing what is between", () => {
    const [one, ...rest] = bestPapers([half(0.1), half(0.55)], []);
    expect(rest).toEqual([]);
    expect(one[0].y).toBeCloseTo(0.085);
    expect(one[2].y).toBeCloseTo(0.915);
  });
});

describe("sealed storage", () => {
  const newKey = () =>
    crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, false, [
      "encrypt",
      "decrypt",
    ]);
  it("brings back values and files, and nothing with another key", async () => {
    const file = new Blob(["paper"], { type: "image/jpeg" });
    const packed = await pack({
      a: 1,
      docs: [{ file, name: "மீனா" }, { file }],
    });
    const key = await newKey();
    const sealed = await seal(key, packed);
    expect(new TextDecoder().decode(sealed)).not.toContain("paper");
    const back = unpack(await unseal(key, sealed)) as {
      docs: { file: Blob; name?: string }[];
    };
    expect(back.docs[0].name).toBe("மீனா");
    expect(await back.docs[1].file.text()).toBe("paper");
    expect(back.docs[1].file.type).toBe("image/jpeg");
    await expect(unseal(await newKey(), sealed)).rejects.toThrow();
  });
});

describe("agent stream", () => {
  const reply = (chunks: string[]) =>
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        const all = new TextEncoder().encode(chunks.join("|"));
        const parts: Uint8Array[] = [];
        // Cut in the middle of lines and of Tamil letters.
        for (let i = 0; i < all.length; i += 7) parts.push(all.slice(i, i + 7));
        return new Response(
          new ReadableStream({
            start(c) {
              parts.forEach((p) => c.enqueue(p));
              c.close();
            },
          }),
        );
      }),
    );
  it("joins broken pieces", async () => {
    reply([
      '{"type":"tool","id":1,"tool":"x","status":"done"}\n{"type":"done","reply":"சரி","actions":[],"log":[]}\n',
    ]);
    const seen: string[] = [];
    const out = await api.agent({}, (e) => seen.push(e.type));
    expect(out.reply).toBe("சரி");
    expect(seen).toEqual(["tool", "done"]);
  });
  it("fails clearly on an error line or an early end", async () => {
    reply(['{"type":"error","code":"provider_busy"}\n']);
    await expect(api.agent({}, () => 0)).rejects.toThrow(ApiError);
    reply(['{"type":"model"}\n']);
    await expect(api.agent({}, () => 0)).rejects.toThrow(ApiError);
  });
});

describe("limits that a portal writes beside a file box", () => {
  it.each([
    ["Under 50 KB", "", { max: 50_000, min: null }],
    [
      "JPG, 20 KB to 50 KB, 200 x 230 px",
      "",
      { min: 20_480, max: 50_000, width: 200, height: 230, types: ["jpg"] },
    ],
    [
      "Size: 4-30KB. Width 140 px, height 60 px",
      "image/jpeg",
      { min: 4096, max: 30_000, width: 140, height: 60, types: ["jpg"] },
    ],
    ["Maximum 1 MB, PDF only", "", { max: 1_000_000, types: ["pdf"] }],
    ["Minimum 10 KB, maximum 200 KB", "", { min: 10_240, max: 200_000 }],
    ["3.5 cm x 4.5 cm", "", { width: null, ratio: 3.5 / 4.5 }],
    ["அதிகபட்சம் 50 கேபி", "", { max: 50_000 }],
    [
      "Upload your photo",
      "",
      { min: null, max: null, width: null, ratio: null, types: [] },
    ],
  ])("%s", (words, accept, wanted) => {
    expect(readLimits(words, accept)).toMatchObject(wanted);
  });
});

describe("a third reading", () => {
  const page = (third?: string) =>
    ({
      id: 1,
      role: "applicant",
      kind: "aadhaar",
      fieldSource: "sarvam",
      fields: { name: "Lakshni Maragan" },
      readings: {
        eye: { name: "Lakshni Maragan" },
        reader: { name: "Lakshmi Murugan" },
        ...(third ? { third: { name: third } } : {}),
      },
    }) as unknown as Doc;
  it("settles which of two readings is right", () => {
    expect(findConflicts([page()]).length).toBe(1);
    const right = settle(page(), { name: "Lakshmi Murugan" });
    expect(right.fields?.name).toBe("Lakshmi Murugan");
    expect(findConflicts([{ ...page(), ...right }])).toEqual([]);
  });
  it("leaves the choice to the operator when it agrees with neither", () => {
    const other = settle(page(), { name: "Someone Else" });
    expect(other.fields?.name).toBe("Lakshni Maragan");
    expect(findConflicts([{ ...page(), ...other }]).length).toBe(1);
  });
});

describe("a reply read aloud", () => {
  it("leaves long numbers on the screen and says short ones", () => {
    expect(forEars("Call 080-6970 8080 or +918096078080.", "en")).toBe(
      "Call the number on the screen or the number on the screen.",
    );
    expect(forEars("₹107, 10 to 15 days, in 2026", "en")).toBe(
      "₹107, 10 to 15 days, in 2026",
    );
  });
});
