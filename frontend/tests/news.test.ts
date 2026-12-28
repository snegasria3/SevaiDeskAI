// @vitest-environment node
import { describe, expect, it } from "vitest";
import { decisionIn, receiptIn } from "../extension/receipt";
import type { Application } from "../src/lib/applications";
import {
  canCall,
  goodHour,
  mobileOf,
  NO_CALLS,
  statusIn,
} from "../src/lib/calls";
import { appsIn, clientsOf, shownClients } from "../src/lib/clients";
import type { Customer } from "../src/lib/details";
import { blocksOf, wordsOf } from "../src/lib/richText";

const TODAY = "2026-12-28";
const app = (id: string, part: Partial<Application> = {}): Application => ({
  id,
  at: 1,
  customer: "meena",
  person: "Meena Ravi",
  service: "income",
  label_en: "Income Certificate",
  label_ta: "வருமானச் சான்றிதழ்",
  papers: 1,
  done: 1,
  total: 1,
  status: "sent",
  ...part,
});
const customer = (id: string, name: string, at = 1): Customer => ({
  id,
  at,
  fields: { name, mobile: "9000000001" },
  files: [],
});
const meena = customer("meena", "Meena Ravi");

describe("what the operator says about an application", () => {
  it.each([
    ["Meena's income certificate is approved", "approved"],
    ["The income certificate has come", "approved"],
    ["மீனா ரவி வருமானச் சான்றிதழ் ஒப்புதல் ஆனது", "approved"],
    ["Meena Ravi's PAN was rejected", "returned"],
    ["விண்ணப்பம் நிராகரிக்கப்பட்டது", "returned"],
    ["Income certificate handed over", "given"],
    ["Meena's application was submitted", "sent"],
    ["Meena has come with her papers", null],
    ["When will it be approved", null],
    ["Is the photo accepted?", null],
    ["It is not approved yet", null],
    ["New PAN for Meena", null],
  ])("%s", (text, status) => expect(statusIn(text)).toBe(status));

  const pan = app("pan", { service: "pan-new", number: "MAATHIRI-PAN-1234" });
  const all = [app("income"), pan, app("done", { status: "given" })];
  it("finds it by number, before anything else", () =>
    expect(
      appsIn("maathiri-pan-1234 approved", "approved", all, [], ["income"]),
    ).toEqual([pan]));
  it("finds it by person and service", () =>
    expect(
      appsIn("Meena PAN approved", "approved", all, [meena], ["pan-new"]),
    ).toEqual([pan]));
  it("asks when a person has several and none was named", () =>
    expect(appsIn("Meena approved", "approved", all, [meena], [])).toHaveLength(
      2,
    ));
  it("does not take another service, or a line about nobody", () => {
    expect(
      appsIn("Meena voter card is ready", "approved", all, [meena], ["voter"]),
    ).toEqual([]);
    expect(appsIn("approved", "approved", all, [], [])).toEqual([]);
  });
});

describe("customers and their applications", () => {
  const ravi = customer("ravi", "Ravi Kumar", 5);
  const due = app("due", { due: TODAY });
  const alone = app("alone", { customer: undefined, person: "Kavi" });
  const list = clientsOf(
    [meena, ravi],
    [app("new", { at: 9 }), due, alone],
    TODAY,
  );
  it("puts what needs attention first, and keeps those without a record", () => {
    expect(list.map((c) => c.name)).toEqual([
      "Meena Ravi",
      "Ravi Kumar",
      "Kavi",
    ]);
    expect(list[0].apps.map((a) => a.id)).toEqual(["due", "new"]);
  });
  it("shows a shelf with the application that belongs there", () => {
    expect(shownClients(list, "todo", "", TODAY).map((c) => c.id)).toEqual([
      "meena",
    ]);
    expect(shownClients(list, "sent", "", TODAY)).toHaveLength(2);
  });
  it("searches names, mobile numbers, services and application numbers", () => {
    const found = (q: string) => shownClients(list, "all", q, TODAY).length;
    expect(found("ravi")).toBe(2);
    expect(found("income")).toBe(2);
    expect(found("nobody")).toBe(0);
  });
});

describe("calls", () => {
  it("rings Indian mobile numbers only", () => {
    expect(mobileOf("+91 90000 00001")).toBe("9000000001");
    expect(mobileOf("09000000001")).toBe("9000000001");
    expect(mobileOf("044 2345 6789")).toBe("");
    expect(mobileOf()).toBe("");
  });
  it("needs every detail of the calling agent", () => {
    expect(canCall(NO_CALLS)).toBe(false);
    const full = { ...NO_CALLS, org: "o", workspace: "w", agent: "a" };
    expect(canCall(full)).toBe(false);
    expect(
      canCall({ ...full, connection: "c", caller: "+91440", key: "k" }),
    ).toBe(true);
  });
  it("does not start by itself in the evening", () => {
    expect(goodHour(new Date(2026, 11, 28, 11))).toBe(true);
    expect(goodHour(new Date(2026, 11, 28, 20))).toBe(false);
  });
});

describe("what a status page says", () => {
  it.each([
    ["MAATHIRI-INC-1234 Approved", "approved"],
    ["Your certificate is generated", "approved"],
    ["விண்ணப்பம் நிராகரிக்கப்பட்டது", "returned"],
    ["Application not approved", "returned"],
    ["Pending for approval", null],
    ["Under process", null],
    ["Under process Approved Rejected", null],
  ])("%s", (text, status) => expect(decisionIn(text)).toBe(status));
  it("a number counts without a sentence only after the form was submitted", () => {
    const page = "Your token number is 0123456789";
    expect(receiptIn(page)).toBeNull();
    expect(receiptIn(page, true)).toEqual({ number: "0123456789" });
    expect(receiptIn("Application received (practice) No. 1")).toEqual({
      number: "",
    });
  });
  it("a receipt is not a decision", () =>
    expect(
      receiptIn("Application received successfully. Application No: AB-1234"),
    ).toEqual({
      number: "AB-1234",
    }));
});

describe("replies", () => {
  it("become paragraphs and lists", () =>
    expect(blocksOf("You need:\n- Photo\n- Aadhaar\n\n1. Go\n2. Pay")).toEqual([
      { type: "p", lines: ["You need:"] },
      { type: "ul", lines: ["Photo", "Aadhaar"] },
      { type: "ol", lines: ["Go", "Pay"] },
    ]));
  it("keep every word, with the bold ones marked", () => {
    const words = wordsOf("Bring the **birth certificate** today");
    expect(words.map((w) => w.word).join("")).toBe(
      "Bring the birth certificate today",
    );
    expect(words.filter((w) => w.bold)).toHaveLength(2);
  });
});
