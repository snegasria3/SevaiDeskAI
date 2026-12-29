// @vitest-environment node
import { describe, expect, it } from "vitest";
import { amountsIn, closest } from "../extension/answers";
import {
  daySums,
  earned,
  monthSums,
  owed,
  receiptHtml,
  registerCsv,
  statusMessage,
  withChange,
  type Application,
} from "../src/lib/applications";

const at = (day: string) => new Date(day + "T12:00").getTime();
const app = (id: string, part: Partial<Application> = {}): Application => ({
  id,
  at: 1,
  person: "Meena Ravi",
  service: "pan-new",
  label_en: "New PAN card",
  label_ta: "புதிய PAN அட்டை",
  papers: 0,
  done: 0,
  total: 0,
  status: "sent",
  ...part,
});
const paid = (
  id: string,
  day: string,
  charge: number,
  fee: number,
  part = {},
) => app(id, { sent: at(day), paid: at(day), charge, fee, ...part });

describe("what the centre earned", () => {
  const all = [
    paid("1", "2026-12-28", 200, 107),
    paid("2", "2026-12-28", 100, 60, {
      service: "income",
      label_en: "Income Certificate",
    }),
    paid("3", "2026-12-02", 150, 107),
    paid("4", "2026-11-30", 500, 0),
    // Sent, and the customer pays later.
    app("5", { sent: at("2026-12-28"), charge: 80 }),
    paid("6", "2026-12-28", 999, 0, { trial: true }),
  ];
  const real = all.filter((a) => !a.trial);
  it("is what was paid less the official fee", () =>
    expect(earned(all[0])).toBe(93));
  it("adds up one day without practice", () =>
    expect(daySums(all, "2026-12-28")).toEqual({
      sent: 3,
      earned: 133,
      todo: 0,
    }));
  it("adds up a month, its days and its services", () => {
    const m = monthSums(real, "2026-12");
    expect(m).toMatchObject({ sent: 4, paid: 450, fees: 274, earned: 176 });
    expect(m.days).toHaveLength(31);
    expect(m.days[27]).toMatchObject({ sent: 3, earned: 133 });
    expect(m.days.reduce((n, d) => n + d.earned, 0)).toBe(m.earned);
    expect(m.services.map((s) => [s.en, s.sent, s.earned])).toEqual([
      ["New PAN card", 3, 136],
      ["Income Certificate", 1, 40],
    ]);
  });
  it("knows the days of a leap year", () =>
    expect(monthSums([], "2028-02").days).toHaveLength(29));
  it("counts what is still to come", () => expect(owed(real)).toBe(80));
  it("forgets the fee with the amount", () => {
    const a = withChange(all[0], { charge: undefined }, at("2026-12-29"));
    expect([a.fee, a.paid]).toEqual([undefined, undefined]);
  });
  it("writes all three amounts into the sheet and on the receipt", () => {
    expect(registerCsv([all[0]], "en")).toContain('"200","107","93"');
    const slip = receiptHtml(all[0], "SevaiDesk Center", "en", "9000000001");
    expect(slip).toContain("₹93");
    expect(slip).toContain("9000000001");
  });
});

describe("the message to the customer", () => {
  it("names the centre and the number to call back", () =>
    expect(
      statusMessage(
        app("1", { number: "MAATHIRI-1" }),
        "SevaiDesk Center",
        "en",
        "9000000009",
      ),
    ).toBe(
      "Your New PAN card was submitted.\nApplication number: MAATHIRI-1\nSevaiDesk Center, 9000000009",
    ));

  it("uses the submission date and Tamil status wording", () =>
    expect(
      statusMessage(
        app("1", {
          label_ta: "புதிய பான் அட்டை",
          number: "MAATHIRI-PANN-6803",
          sent: at("2026-12-29"),
        }),
        "E-Sevai Mayam",
        "ta",
        "9000000009",
      ),
    ).toBe(
      "உங்கள் புதிய பான் அட்டை 29-12-2026 அன்று சமர்ப்பிக்கப்பட்டது.\nவிண்ணப்ப எண்: MAATHIRI-PANN-6803\nE-Sevai Mayam, 9000000009",
    ));
});

describe("answers in the panel", () => {
  it.each([
    ["150", [150]],
    ["₹1,250", [1250]],
    ["150 paid, 107 fee", [150, 107]],
    ["200 ரூபாய்", [200]],
    ["not yet", []],
    // A phone number is no amount.
    ["9000000001", []],
  ])("%s", (text, want) => expect(amountsIn(text)).toEqual(want));

  it("offers the options that look like the detail", () => {
    const districts =
      "Ariyalur,Chennai,Coimbatore,Cuddalore,Dharmapuri,Salem,Thiruvallur,Tiruvannamalai".split(
        ",",
      );
    expect(closest(districts, "Tiruvallur")[0]).toBe("Thiruvallur");
    expect(closest(districts, "Zzz")).toEqual([]);
    // A short list is shown whole.
    expect(closest(["Male", "Female"], "x")).toEqual(["Male", "Female"]);
  });
});
