import { strToU8, zipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { ageOn } from "../src/lib/age";
import {
  fromRows,
  readExcel,
  readRows,
  sameCustomer,
  splitAddress,
  toCsv,
} from "../src/lib/customers";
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

describe("sheets", () => {
  it("reads quotes, new lines and Tamil from CSV and from copied cells", () => {
    expect(
      readRows('\ufeffName,Address\r\n"Meena, R","12 ""A""\nSalem"\r\n'),
    ).toEqual([
      ["Name", "Address"],
      ["Meena, R", '12 "A"\nSalem'],
    ]);
    expect(readRows("பெயர்\tமாவட்டம்\nமீனா\tசேலம்")).toEqual([
      ["பெயர்", "மாவட்டம்"],
      ["மீனா", "சேலம்"],
    ]);
  });
  it("knows columns, keeps others, and leaves passwords out", () => {
    const r = fromRows([
      ["Customer Name", "DOB", "Shop ID", "Password", "Mobile", "Mobile 2"],
      ["Meena Ravi", "12/04/1998", "S-1", "secret", "9000000001", "9000000002"],
      ["", "", "S-2", "", "", ""],
    ]);
    expect(r.refused).toEqual(["Password"]);
    expect(r.customers.map((c) => c.fields)).toEqual([
      {
        name: "Meena Ravi",
        date_of_birth: "1998-04-12",
        "x:Shop ID": "S-1",
        mobile: "9000000001",
        "x:Mobile 2": "9000000002",
      },
    ]);
  });
  it("comes back the same from a backup, and starts no formula", () => {
    const { customers } = fromRows([
      ["Name", "Occupation"],
      ["Meena", "=1+1"],
    ]);
    const csv = toCsv(customers, (k) => detailName(k, "en"));
    expect(csv).toContain(`"'=1+1"`);
    expect(fromRows(readRows(csv)).customers[0].fields.name).toBe("Meena");
  });
  it("reads an Excel file with a real date cell", async () => {
    const file = zipSync({
      "xl/worksheets/sheet1.xml": strToU8(
        `<worksheet><sheetData><row><c r="A1" t="s"><v>0</v></c><c r="C1" t="inlineStr"><is><t>DOB</t></is></c></row><row><c r="A2" t="s"><v>1</v></c><c r="C2" s="1"><v>35897</v></c></row></sheetData></worksheet>`,
      ),
      "xl/sharedStrings.xml": strToU8(
        `<sst><si><t>Name</t></si><si><r><t>Mee</t></r><r><t>na</t></r></si></sst>`,
      ),
      "xl/styles.xml": strToU8(
        `<styleSheet><cellXfs><xf numFmtId="0"/><xf numFmtId="14"/></cellXfs></styleSheet>`,
      ),
    });
    expect(await readExcel(file)).toEqual([
      ["Name", "", "DOB"],
      ["Meena", "", "1998-04-12"],
    ]);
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
