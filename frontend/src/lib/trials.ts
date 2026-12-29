import type { Look, Paper } from "./samples";
import { neededFor } from "./rules";
import type { Answer, Requirement, Service } from "./types";

/**
 * Ten invented customers, one for each application that can be practised from start to end.
 * Nobody here is real, and no number looks like a real one: real Aadhaar numbers never start
 * with 0, and no bank has the code TEST.
 */
export interface Trial {
  answers: Record<string, Answer>;
  details: Record<string, string>;
  look: Look;
}

const person = (
  n: number,
  name: string,
  father: string,
  mother: string,
  born: string,
  gender: "Male" | "Female",
  street: string,
) => ({
  name,
  father_name: father,
  mother_name: mother,
  date_of_birth: born,
  gender,
  mobile: `900000001${n}`,
  email: `${name.split(" ")[0].toLowerCase()}@example.com`,
  aadhaar: `00001111222${n}`,
  house: String(n + 3),
  street,
  village: "Sample Nagar",
  taluk: "Salem",
  district: "Salem",
  state: "Tamil Nadu",
  pincode: "636001",
});
const bank = (n: number) => ({
  bank_account: `00012345678${n}`,
  ifsc: "TEST0000001",
});

export const TRIALS: Record<string, Trial> = {
  income: {
    answers: { can: true, salaried: true, land: false, business: false },
    details: {
      ...person(
        0,
        "Meena Ravi",
        "Ravi Kumar",
        "Selvi Ravi",
        "1998-04-12",
        "Female",
        "Example Street",
      ),
      community: "BC",
      occupation: "Student",
      income: "222000",
    },
    look: { hair: "long", shirt: "#0f5a57" },
  },
  community: {
    answers: { can: true, dnc: false },
    details: {
      ...person(
        1,
        "Arun Prakash",
        "Prakash Durai",
        "Latha Prakash",
        "2004-09-02",
        "Male",
        "Practice Road",
      ),
      community: "MBC",
      religion: "Hindu",
      occupation: "Student",
      income: "96000",
    },
    look: { hair: "short", shirt: "#7a3b5d" },
  },
  nativity: {
    answers: { can: true },
    details: {
      ...person(
        2,
        "Divya Mohan",
        "Mohan Babu",
        "Geetha Mohan",
        "2002-01-19",
        "Female",
        "Trial Lane",
      ),
      birth_place: "Sample Nagar",
      community: "General",
      occupation: "Nurse",
      income: "180000",
    },
    look: { hair: "long", shirt: "#2f6b4f" },
  },
  "first-graduate": {
    answers: { can: true },
    details: {
      ...person(
        3,
        "Harish Vel",
        "Vel Murugan",
        "Kala Vel",
        "2008-07-25",
        "Male",
        "Example Street",
      ),
      community: "SC",
      course: "B.Sc. Physics",
      college: "Example Arts College",
      occupation: "Student",
      income: "84000",
    },
    look: { hair: "short", shirt: "#8a5a1f" },
  },
  "old-age": {
    answers: { can: true },
    details: {
      ...person(
        4,
        "Rajammal Kandan",
        "Muthu Vel",
        "Ponni Muthu",
        "1956-03-08",
        "Female",
        "Temple View",
      ),
      spouse_name: "Kandan Raman",
      marital: "Married",
      community: "BC",
      income: "18000",
      ...bank(4),
    },
    look: { hair: "long", grey: true, shirt: "#34507a" },
  },
  "pan-new": {
    answers: { "has-pan": false, minor: false, "free-epan": false },
    details: person(
      5,
      "Kavitha Selvam",
      "Selvam Mani",
      "Rani Selvam",
      "1999-06-14",
      "Female",
      "Example Street",
    ),
    look: { hair: "long", shirt: "#7a4a2b" },
  },
  "pan-correction": {
    answers: { change: "address" },
    details: {
      ...person(
        6,
        "Joseph Antony",
        "Antony Raj",
        "Mary Antony",
        "1985-11-30",
        "Male",
        "Corner Street",
      ),
      pan: "TESTX0000X",
      "x:What should change": "Address",
    },
    look: { hair: "short", shirt: "#444b57" },
  },
  "voter-registration": {
    answers: { enrolled: false, disability: false },
    details: person(
      7,
      "Fathima Basheer",
      "Basheer Ali",
      "Noor Basheer",
      "2008-02-11",
      "Female",
      "Lake Road",
    ),
    look: { hair: "scarf", shirt: "#1f6a75" },
  },
  pmkisan: {
    answers: { "own-name": true },
    details: {
      ...person(
        8,
        "Murugesan Pandi",
        "Pandi Thevan",
        "Valli Pandi",
        "1972-08-17",
        "Male",
        "Canal Street",
      ),
      community: "General",
      survey_number: "TEST-45/2",
      land_area: "0.80",
      ...bank(8),
    },
    look: { hair: "short", grey: true, shirt: "#4b6b1f" },
  },
  udyam: {
    answers: { registered: false, gst: false },
    details: {
      ...person(
        9,
        "Sathya Narayanan",
        "Narayanan Iyer",
        "Uma Narayanan",
        "1990-12-05",
        "Male",
        "Market Street",
      ),
      community: "General",
      pan: "TESTY0000Y",
      business_name: "Example Tailors",
      activity: "Services",
      ...bank(9),
    },
    look: { hair: "short", shirt: "#8a4b22" },
  },
};

/** Whose name stands on a paper. */
function holder(r: Requirement, d: Record<string, string>): string[] {
  const own = [
    `Name: ${d.name}`,
    `Father's name: ${d.father_name}`,
    `Date of birth: ${d.date_of_birth.split("-").reverse().join("/")}`,
  ];
  switch (r.subject_role) {
    case "father":
    case "family_head":
    case "earning_member":
    case "parent_or_sibling":
      return [`Name: ${d.father_name}`];
    case "mother":
      return [`Name: ${d.mother_name}`];
    default:
      return own;
  }
}
/** What else a paper of this kind says. */
function more(r: Requirement, d: Record<string, string>): string[] {
  if (/^(address|residence|identity|aadhaar)$/.test(r.id))
    return [
      `Address: ${d.house} ${d.street}, ${d.village}, ${d.district} - ${d.pincode}`,
    ];
  if (r.id === "salary")
    return ["Employer: Example Textiles", "Monthly salary: Rs 18,500"];
  if (r.id === "land")
    return [`Survey: ${d.survey_number}`, `Area: ${d.land_area} hectares`];
  if (r.id === "bank") return ["Bank: Example Bank (not a real bank)"];
  if (/^family-community|^dnc/.test(r.id))
    return [`Community: ${d.community} (practice)`];
  return [];
}

/** The papers this customer brings: one for every line that these answers need. */
export function trialPapers(
  service: Service,
  { answers, details }: Trial,
): (Paper & { for: string })[] {
  return neededFor(service, answers)
    .filter(
      (r) =>
        r.media === "document" &&
        ["required", "one_of", "conditional"].includes(r.kind),
    )
    .map((r, i) => ({
      for: r.id,
      file: `sample-${r.id}.pdf`,
      title: "Practice " + r.label_en,
      lines: [
        ...holder(r, details),
        ...more(r, details),
        `Reference: TEST-${100 + i}`,
      ],
    }));
}
