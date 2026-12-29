import { describe, expect, it } from "vitest";
import { ageOn } from "../src/lib/age";
import { sameCustomer, splitAddress, toCsv } from "../src/lib/customers";
import { detailFor, detailName, valueOf } from "../src/lib/details";
import {
  datePart,
  partOf,
  pickOption,
  pickPart,
  writeDate,
} from "../src/lib/options";
import { qrText } from "../src/lib/qr";

describe("which detail a box asks for", () => {
  it.each([
    ["Applicant's name / விண்ணப்பதாரர் பெயர்", "name"],
    ["Confirm applicant's name", "name"],
    ["Father's Name", "father_name"],
    ["தந்தை பெயர்", "father_name"],
    ["Mobile No.", "mobile"],
    ["பிறந்த தேதி", "date_of_birth"],
    ["மாவட்டம்", "district"],
    ["Annual income (Rs)", "income"],
    ["Name as per Aadhaar", "name"],
    ["Name (as printed on Aadhaar card)", "name"],
    ["ஆதாரில் உள்ளபடி பெயர்", "name"],
    ["Date of birth as per PAN", "date_of_birth"],
    ["Aadhaar number / ஆதார் எண்", "aadhaar"],
    ["Aadhaar", "aadhaar"],
    ["PAN", "pan"],
    // About someone or something else, or the operator's own.
    ["Shop name", null],
    ["Bank branch", null],
    ["Password", null],
    ["Enter OTP sent to mobile", null],
    ["Type the CAPTCHA", null],
  ])("%s", (label, want) => expect(detailFor(label)).toBe(want));

  it("finds the operator's own details by their exact words", () => {
    expect(detailFor("Shop ID", ["x:Shop ID"])).toBe("x:Shop ID");
    expect(detailFor("Password", ["x:Password"])).toBeNull();
  });
  it("puts an address together from its parts", () => {
    expect(valueOf({ house: "12", village: "Omalur" }, "address")).toBe(
      "12, Omalur",
    );
  });
});

describe("lists on forms", () => {
  it.each([
    [["Male", "Female", "Other"], "male", 0],
    [["Male", "Female"], "பெண்", 1],
    [["SC", "MBC / DNC", "BC", "BC (Muslim)"], "MBC", 1],
    [["SC", "MBC / DNC", "BC", "BC (Muslim)"], "BC", 2],
    [["32 - Kerala", "33 - Tamil Nadu"], "Tamil Nadu", 1],
    [["Salem", "Erode"], "Madurai", -1],
    // Two options fit equally well, so the operator decides.
    [["Salem North", "Salem South"], "Salem", -1],
  ])("%j, %s", (options, value, want) =>
    expect(pickOption(options, value)).toBe(want),
  );
  it("fills a date that is split over three lists", () => {
    const months = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" ");
    expect(datePart(months)).toBe("month");
    expect(pickPart(months, partOf("1998-04-12", "month"), "month")).toBe(3);
  });
  it.each([
    ["DD-MM-YYYY", "12-04-1998"],
    ["MM/DD/YYYY", "04/12/1998"],
    ["Date of birth", "12/04/1998"],
    ["yyyy-mm-dd", "1998-04-12"],
  ])("writes a date as %s", (hint, want) =>
    expect(writeDate("1998-04-12", hint)).toBe(want),
  );
});

describe("customers", () => {
  it("are written to a sheet in which nothing starts a formula", () => {
    const meena = {
      id: "1",
      at: 0,
      fields: { name: "Meena", occupation: "=1+1", "x:Shop ID": "S-1" },
      files: [],
    };
    const csv = toCsv([meena], (k) => detailName(k, "en"));
    expect(csv).toContain(`"'=1+1"`);
    expect(csv).toContain("Shop ID");
  });
  it("sees that a customer is already there", () => {
    const c = (id: string, fields: Record<string, string>) => ({
      id,
      at: 0,
      fields,
      files: [],
    });
    const all = [c("1", { name: "Meena Ravi", mobile: "9000000001" })];
    expect(
      sameCustomer(all, c("2", { name: "MEENA RAVI", mobile: "9000000001" }))
        ?.id,
    ).toBe("1");
    // The same name alone can be two people.
    expect(sameCustomer(all, c("2", { name: "Meena Ravi" }))).toBeNull();
  });
  it("cuts an address into parts and leaves out what is unsure", () => {
    expect(
      splitAddress(
        "12 Gandhi Street, Maathiripuram, Omalur Taluk, Salem District, Tamil Nadu - 636455",
      ),
    ).toMatchObject({
      house: "12",
      street: "Gandhi Street",
      taluk: "Omalur",
      district: "Salem",
      state: "Tamil Nadu",
      pincode: "636455",
    });
    expect(splitAddress("Near the temple")).toEqual({
      address: "Near the temple",
    });
  });
});

describe("small tools", () => {
  it.each([
    ["1998-04-12", "2026-12-27", [28, 8, 15]],
    ["2000-02-29", "2026-02-28", [25, 11, 30]],
    ["2024-01-31", "2024-03-01", [0, 1, 1]],
    ["2026-12-27", "2026-12-27", [0, 0, 0]],
  ])("age from %s to %s", (a, b, [years, months, days]) =>
    expect(ageOn(a, b)).toEqual({ years, months, days }),
  );
  it("refuses dates that cannot be", () => {
    expect(ageOn("2027-01-01", "2026-01-01")).toBeNull();
    expect(ageOn("2026-02-30", "2026-12-01")).toBeNull();
  });
  it.each([
    ["link", { main: "example.com" }, "https://example.com"],
    ["whatsapp", { main: "90000 00001" }, "https://wa.me/919000000001"],
    [
      "upi",
      { main: "shop@bank", note: "My Shop", amount: "60" },
      "upi://pay?pa=shop@bank&pn=My%20Shop&am=60.00&cu=INR",
    ],
    ["upi", { main: "not a upi id" }, null],
  ] as const)("QR for %s %j", (kind, v, want) =>
    expect(qrText(kind, v)).toBe(want),
  );
});
