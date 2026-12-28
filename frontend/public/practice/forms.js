/*
 * Ten invented forms, one for each application in the practice list. They ask what such forms
 * usually ask, in a similar order, but their names, colours and numbers are made up.
 * Open one with apply.html?f=income
 */
const LISTS = {
  gender: ["Male", "Female", "Other"],
  marital: ["Unmarried", "Married", "Widow / Widower", "Divorced"],
  religion: ["Hindu", "Muslim", "Christian", "Other"],
  community: ["SC", "ST", "MBC / DNC", "BC", "BC (Muslim)", "General"],
  activity: ["Manufacturing", "Services", "Trading"],
  change: ["Name", "Date of birth", "Address", "Photo or signature"],
  application_type: [
    "New PAN (Indian citizen)",
    "New PAN (Indian entity)",
    "New PAN (foreign citizen)",
    "New PAN (foreign entity)",
    "Changes or correction in an existing PAN",
  ],
  category: [
    "INDIVIDUAL",
    "COMPANY",
    "TRUST",
    "FIRM",
    "HINDU UNDIVIDED FAMILY",
  ],
};
/** name: [label, kind of box, may stay empty] */
const BOXES = {
  name: ["Applicant's name / விண்ணப்பதாரர் பெயர்"],
  full_name: ["Full name / முழுப் பெயர்"],
  aadhaar_name: ["Name as per Aadhaar"],
  father: ["Father's name / தந்தை பெயர்"],
  mother: ["Mother's name / தாய் பெயர்"],
  spouse: ["Husband or wife's name / கணவர் அல்லது மனைவி", "text", true],
  birth: ["Date of birth / பிறந்த தேதி", "text"],
  born: ["Date of birth / பிறந்த தேதி", "date"],
  birth_place: ["Place of birth / பிறந்த ஊர்"],
  gender: ["Gender / பாலினம்", "radio"],
  marital: ["Marital status / திருமண நிலை", "select"],
  religion: ["Religion / மதம்", "select"],
  community: ["Community / வகுப்பு", "select"],
  mobile: ["Mobile number / கைபேசி எண்", "text"],
  email: ["Email"],
  aadhaar: ["Aadhaar number / ஆதார் எண்"],
  pan: ["PAN / பான் எண்"],
  house: ["House number"],
  street: ["Street"],
  village: ["Village or town"],
  taluk: ["Taluk"],
  state: ["State", "state"],
  district: ["District", "district"],
  pin: ["PIN code"],
  occupation: ["Occupation / தொழில்"],
  income: ["Yearly income of the family (Rs.) / ஆண்டு வருமானம்"],
  bank_account: ["Bank account number / வங்கிக் கணக்கு எண்"],
  ifsc: ["IFSC code"],
  survey_number: ["Survey number / புல எண்"],
  land_area: ["Land area in hectares / நிலப் பரப்பு"],
  business_name: ["Name of the enterprise / நிறுவனத்தின் பெயர்"],
  activity: ["Main activity / முதன்மைச் செயல்பாடு", "radio"],
  course: ["Course applied for / படிப்பு"],
  college: ["Name of the college / கல்லூரி"],
  change: ["What should change", "select"],
  application_type: ["Select the application type", "list"],
  category: ["Select the applicant category (Individual, Trust, ...)", "list"],
  firstName: ["First Name", "loose", true],
  middleName: ["Middle Name", "loose", true],
  lastName: ["Last Name / Surname", "loose"],
};
const ADDRESS = "house street village taluk state district pin";
const PHOTO = ["Applicant photo", 50, "photo"];
const HOME = ["Ration card or address proof", 300];
const SELF = ["Signed self-declaration", 300];
const FORMS = {
  income: {
    desk: ["Maathiri Income Desk", "மாதிரி வருமான மேசை", "#5b4a8a"],
    title: "Application for an income certificate",
    pages: [
      {
        Applicant: "name father mother born gender mobile community occupation",
        Address: ADDRESS,
      },
      {
        Income: "income",
        Papers: [
          PHOTO,
          HOME,
          ["Latest salary certificate", 300],
          ["PAN card of the head of the family", 300],
          SELF,
        ],
      },
    ],
  },
  community: {
    desk: ["Maathiri Community Desk", "மாதிரி சமூகச் சான்று மேசை", "#7a3b5d"],
    title: "Application for a community certificate",
    pages: [
      {
        Applicant: "name father mother birth gender religion community mobile",
        Address: ADDRESS,
        Papers: [
          PHOTO,
          HOME,
          ["Community certificate of a parent or sibling", 300],
          SELF,
        ],
      },
    ],
  },
  nativity: {
    desk: ["Maathiri Nativity Desk", "மாதிரி பிறப்பிட மேசை", "#2f6b4f"],
    title: "Application for a nativity certificate",
    pages: [
      {
        Applicant: "name father mother born gender birth_place mobile",
        Address: ADDRESS,
      },
      {
        Papers: [
          PHOTO,
          HOME,
          ["Birth certificate", 300],
          ["Proof of 5 years of continuous residence", 300],
          SELF,
        ],
      },
    ],
  },
  "first-graduate": {
    desk: ["Maathiri Graduate Desk", "மாதிரி பட்டதாரி மேசை", "#8a5a1f"],
    title: "Application for a first graduate certificate",
    pages: [
      {
        Student: "name father mother birth gender community mobile email",
        Studies: "course college",
        Address: ADDRESS,
      },
      {
        Papers: [
          PHOTO,
          HOME,
          ["Transfer certificate of the applicant", 300],
          ["Transfer certificate of the father", 300],
          ["Transfer certificate of the mother", 300],
          SELF,
        ],
      },
    ],
  },
  "old-age": {
    desk: ["Maathiri Pension Desk", "மாதிரி ஓய்வூதிய மேசை", "#34507a"],
    title: "Application for an old age pension",
    pages: [
      {
        Applicant:
          "name father spouse born gender marital community aadhaar mobile income",
        Address: ADDRESS,
        "Bank account": "bank_account ifsc",
      },
      {
        Papers: [
          PHOTO,
          ["Aadhaar card", 300],
          ["Signed Aadhaar consent form", 300],
          HOME,
          SELF,
        ],
      },
    ],
  },
  "pan-new": {
    desk: ["Maathiri Identity Desk", "மாதிரி அடையாள மேசை", "#7a4a2b"],
    title: "Application for a new identity number",
    pages: [
      {
        Application: "application_type category",
        Applicant: "firstName middleName lastName birth",
      },
      {
        "More about the applicant":
          "aadhaar_name gender father mother mobile email aadhaar",
        "Residence address": ADDRESS,
        Proofs: [
          ["Proof of identity", 300, "identity"],
          ["Proof of address", 300, "address"],
          ["Proof of date of birth", 300, "dob"],
          ["Photo", 50, "photo", "JPG, 3.5 (H) x 2.5 (W) cm, under 50 KB"],
          [
            "Signature",
            50,
            "signature",
            "JPG, 2 (H) x 4.5 (W) cm, under 50 KB",
          ],
        ],
      },
    ],
  },
  "pan-correction": {
    desk: ["Maathiri Correction Desk", "மாதிரி திருத்த மேசை", "#7a4a2b"],
    title: "Request to correct an identity number record",
    pages: [
      {
        "Present record": "pan change",
        Applicant: "full_name father birth gender mobile email aadhaar",
      },
      {
        "New address": ADDRESS,
        Proofs: [
          ["Copy of the PAN card or allotment letter", 300],
          ["Proof of address", 300],
        ],
      },
    ],
  },
  "voter-registration": {
    desk: ["Maathiri Voter Roll Desk", "மாதிரி வாக்காளர் மேசை", "#1f6a75"],
    title: "Application to join the practice voter roll",
    pages: [
      {
        Applicant: "full_name father born gender mobile email",
        "Where you live": ADDRESS,
      },
      {
        Proofs: [
          ["Recent unsigned colour photo", 200, "photo"],
          ["Proof of date of birth", 1000],
          ["Proof of residence", 1000],
        ],
      },
    ],
  },
  pmkisan: {
    desk: ["Maathiri Farmer Desk", "மாதிரி உழவர் மேசை", "#4b6b1f"],
    title: "Farmer registration for yearly support",
    pages: [
      {
        Farmer: "name father birth gender community mobile aadhaar",
        Address: ADDRESS,
      },
      {
        Land: "survey_number land_area",
        "Bank account": "bank_account ifsc",
        Papers: [
          ["Land record in the farmer's own name", 300],
          ["Bank account number and IFSC", 300],
        ],
      },
    ],
  },
  udyam: {
    desk: ["Maathiri Enterprise Desk", "மாதிரி தொழில் மேசை", "#8a4b22"],
    title: "Registration of a small business",
    pages: [
      { Owner: "aadhaar name", otp: true },
      {
        Owner: "birth gender community mobile email pan",
        Business: "business_name activity",
        "Business address": ADDRESS,
        "Bank account": "bank_account ifsc",
      },
    ],
  },
};

const query = new URLSearchParams(location.search);
const which = query.get("f") in FORMS ? query.get("f") : "income";
const form = FORMS[which];
const at = Math.min(Math.max(1, +query.get("p") || 1), form.pages.length);
const last = at === form.pages.length;

/** An element with its attributes and what is inside it. */
function make(tag, more = {}, ...inside) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(more))
    if (v === true) e.setAttribute(k, "");
    else if (v !== undefined && v !== false) e.setAttribute(k, v);
  e.append(...inside.filter(Boolean));
  return e;
}
const star = (optional) => !optional && make("i", {}, "*");
const field = (tag, name, optional, more) =>
  make(tag, { name, required: !optional, autocomplete: "off", ...more });
const select = (name, optional, list) => {
  const s = field("select", name, optional);
  s.append(
    new Option("-- Select --", ""),
    ...list.map((x) => new Option(x, x)),
  );
  return s;
};

function box(name) {
  const [label, kind = "text", optional] = BOXES[name];
  if (kind === "radio")
    return make(
      "fieldset",
      {},
      make("legend", {}, label + " ", star(optional)),
      ...LISTS[name].map((x) =>
        make(
          "label",
          {},
          make("input", { type: "radio", name, value: x, required: true }),
          " " + x,
        ),
      ),
    );
  if (kind === "date")
    return make(
      "fieldset",
      {},
      make("legend", {}, label + " ", star(optional)),
      make(
        "div",
        { class: "date" },
        ...["day", "month", "year"].map((part) =>
          field("select", `${name}_${part}`, optional, {
            "data-list": part,
            "aria-label": `Date of birth, ${part}`,
          }),
        ),
      ),
    );
  // Some portals leave the words beside the box without joining the two, and keep an old,
  // hidden wording and a programmer's note between them.
  if (kind === "loose")
    return make(
      "div",
      {},
      make("label", {}, label + " ", star(optional)),
      make("label", { class: "off" }, `Old wording: ${label} as per Aadhaar`),
      document.createComment(" Wording changed "),
      field("input", name, optional, {}),
    );
  const input = {
    // The first line of this list has a value although it is no answer.
    list: () => {
      const s = select(name, optional, LISTS[name]);
      s.options[0].value = "none";
      s.options[0].text = "----Please Select------";
      return s;
    },
    select: () => select(name, optional, LISTS[name]),
    state: () =>
      field("select", name, optional, { id: "st", "data-list": "state" }),
    district: () => field("select", name, optional, { "data-state": "st" }),
    text: () =>
      field("input", name, optional, {
        maxlength: { mobile: 10, aadhaar: 12, pan: 10 }[name],
        placeholder: name === "birth" ? "DD/MM/YYYY" : undefined,
      }),
  }[kind]();
  return make("label", {}, label + " ", star(optional), input);
}

function upload([
  label,
  kb,
  name = label.toLowerCase().replace(/\W+/g, "_"),
  note,
]) {
  const picture = name === "photo" || name === "signature";
  return make(
    "label",
    {},
    label + " ",
    star(false),
    make("small", {}, note ?? `${picture ? "JPG" : "PDF"}, under ${kb} KB`),
    field("input", name, false, {
      type: "file",
      "data-max-kb": kb,
      accept: picture ? "image/jpeg" : "application/pdf",
    }),
  );
}

document.title = `${form.title}, page ${at} (practice)`;
document.body.style.setProperty("--tone", form.desk[2]);
document.querySelector("header b").textContent = form.desk[0];
document.querySelector("header span").textContent = form.desk[1];
const page = document.querySelector("main");
page.append(make("h1", {}, form.title));
if (form.pages.length > 1)
  page.append(
    make("p", { class: "pages" }, `Page ${at} of ${form.pages.length}`),
  );
for (const [title, inside] of Object.entries(form.pages[at - 1])) {
  if (title === "otp") {
    // A real office sends this to the customer's phone. Here it is on the page.
    const otp = String(1000 + Math.floor(Math.random() * 9000));
    page.append(
      make("p", { class: "otp", "data-code": otp }, `Practice message: ${otp}`),
      make(
        "label",
        { class: "narrow" },
        "Type the OTP ",
        star(false),
        make("input", {
          name: "otp",
          required: true,
          autocomplete: "off",
          "data-private": true,
        }),
      ),
    );
    continue;
  }
  page.append(
    make("h2", {}, title),
    make(
      "div",
      { class: "grid" },
      ...(Array.isArray(inside)
        ? inside.map(upload)
        : inside.split(" ").map(box)),
    ),
  );
}
if (last)
  page.append(
    make(
      "label",
      { class: "tick" },
      make("input", { type: "checkbox", name: "declaration", required: true }),
      " I declare that these details are true and correct.",
    ),
    make(
      "div",
      { class: "captcha" },
      make("canvas", {
        width: 150,
        height: 44,
        "aria-label": "CAPTCHA picture",
      }),
      make(
        "label",
        {},
        "Type the CAPTCHA ",
        star(false),
        make("input", {
          name: "captcha",
          required: true,
          autocomplete: "off",
          "data-private": true,
        }),
      ),
    ),
  );
page.append(
  make(
    "button",
    {
      type: "button",
      "data-go": last
        ? `done.html?f=${which}`
        : `apply.html?f=${which}&p=${at + 1}`,
    },
    last ? "Submit application" : "Next",
  ),
);
