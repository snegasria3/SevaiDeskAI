import { describe, expect, it } from "vitest";
import { asAnswer, hideNumbers, spokenValues } from "../extension/spoken";
import type { Row } from "../extension/matching";
import { readLimits } from "../src/lib/fileLimits";

const box = (id: string, label: string, key: string | null, more = {}): Row =>
  ({
    box: {
      id,
      type: "text",
      options: [],
      empty: true,
      required: true,
      yours: null,
      mark: { type: "text", label, section: "", hint: "", nth: 0 },
      ...more,
    },
    key,
    part: null,
    fixed: null,
    how: null,
    state: "missing",
  }) as unknown as Row;
const ROWS = [
  box("a", "Full name / முழுப் பெயர்", "name"),
  box("b", "Mother's name / தாய் பெயர்", "mother_name"),
  box("c", "Mobile number / கைபேசி எண்", "mobile"),
  box("d", "District", "district", { options: ["", "Erode", "Salem"] }),
  box("e", "Shop name", null),
  box("f", "Native place", null),
  {
    ...box("g", "Type the CAPTCHA", null, { yours: "captcha" }),
    state: "yours",
  },
] as Row[];
const read = (text: string) =>
  spokenValues(text, ROWS).map((s) => [s.key ?? s.row!.box.id, s.value]);

describe("what the operator says beside a form", () => {
  it.each([
    ["mobile number is 90000 00003", [["mobile", "9000000003"]]],
    ["change the mobile to 9000000003 please", [["mobile", "9000000003"]]],
    [
      "mobile nine zero zero zero zero zero zero zero zero three",
      [["mobile", "9000000003"]],
    ],
    ["change district Salem", [["district", "Salem"]]],
    ["9000000003", [["mobile", "9000000003"]]],
    ["put 636001 in the pin code", [["pincode", "636001"]]],
    ["aadhaar 0000 1111 2222", [["aadhaar", "000011112222"]]],
    ["date of birth is 14/06/1999", [["date_of_birth", "1999-06-14"]]],
    [
      "mother's name is Rani Selvam, district Salem",
      [
        ["mother_name", "Rani Selvam"],
        ["district", "Salem"],
      ],
    ],
    [
      "shop name is Sample Stores and native place is Omalur",
      [
        ["e", "Sample Stores"],
        ["f", "Omalur"],
      ],
    ],
    ["கைபேசி எண் 9000000003", [["mobile", "9000000003"]]],
    ["மாவட்டத்தை சேலம் என்று மாற்று", [["district", "சேலம்"]]],
    ["email kavitha@example.com", [["email", "kavitha@example.com"]]],
  ])("%s", (text, wanted) => expect(read(text)).toEqual(wanted));

  it.each([
    "What is the mobile number?",
    "the mobile number is wrong",
    "Fill this for Lakshmi",
    "submit",
    "address proof upload again",
    "captcha is 12345",
    "otp 123456",
    "password is secret1",
    "hello",
    "Lakshmi-க்கு வருமானச் சான்றிதழ் நிரப்பு",
    "fill the income certificate for Lakshmi",
    "என்ன ஆச்சு",
  ])("takes no value from: %s", (text) => expect(read(text)).toEqual([]));

  it("notices a number that cannot be right", () => {
    expect(spokenValues("mobile is 12345", ROWS)[0].wrong).toBeTruthy();
  });
  it("takes a bare answer to the question about one box", () => {
    expect(asAnswer("Rani Selvam", ROWS[1])?.value).toBe("Rani Selvam");
    expect(asAnswer("salem", ROWS[3])?.value).toBe("Salem");
    expect(asAnswer("submit it", ROWS[1])).toBeNull();
    expect(asAnswer("I do not know", ROWS[2])).toBeNull();
  });
  it("keeps long numbers away from AI", () => {
    const safe = hideNumbers("his phone, 90000 00003, changed on 5 June");
    expect(safe.text).toBe("his phone, #1, changed on 5 June");
    expect(safe.back("#1")).toBe("90000 00003");
  });
});

it("reads height before width when the portal says so", () => {
  const l = readLimits("JPG, 3.5 (H) x 2.5 (W) cm, under 50 KB");
  expect(l.ratio).toBeCloseTo(2.5 / 3.5);
  expect(l.max).toBe(50_000);
  expect(readLimits("3.5 x 4.5 cm").ratio).toBeCloseTo(3.5 / 4.5);
});
