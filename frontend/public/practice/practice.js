/* Behaves like a typical portal: late lists, size limits, checks. It sends nothing anywhere. */
const DISTRICTS = {
  "Tamil Nadu": [
    "Chennai",
    "Coimbatore",
    "Erode",
    "Madurai",
    "Namakkal",
    "Salem",
    "Tiruchirappalli",
  ],
  Kerala: ["Ernakulam", "Kozhikode", "Palakkad"],
  Puducherry: ["Karaikal", "Puducherry"],
};
const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];
const asked = new URLSearchParams(location.search);
const slow = asked.has("slow") ? 4000 : 900;
const all = (q) => [...document.querySelectorAll(q)];
const options = (select, list) =>
  select.replaceChildren(
    new Option("-- Select --", ""),
    ...list.map((x) => new Option(x, x)),
  );

document.body.prepend(
  Object.assign(document.createElement("p"), {
    className: "practice",
    textContent:
      "PRACTICE PORTAL. Invented, not a government website. பயிற்சிக்கு மட்டும்.",
  }),
);
all("[data-list=day]").forEach((s) =>
  options(
    s,
    Array.from({ length: 31 }, (_, i) => String(i + 1).padStart(2, "0")),
  ),
);
all("[data-list=month]").forEach((s) => options(s, MONTHS));
all("[data-list=year]").forEach((s) =>
  options(
    s,
    Array.from({ length: 87 }, (_, i) => String(2026 - i)),
  ),
);
all("[data-list=state]").forEach((s) => options(s, Object.keys(DISTRICTS)));
all("[data-state]").forEach((district) => {
  options(district, []);
  document
    .getElementById(district.dataset.state)
    .addEventListener("change", (e) => {
      options(district, []);
      setTimeout(
        () => options(district, DISTRICTS[e.target.value] ?? []),
        slow,
      );
    });
});

let code = "";
all("canvas").forEach((c) => {
  code = String(Math.floor(10000 + Math.random() * 90000));
  const g = c.getContext("2d");
  g.fillStyle = "#eef1f6";
  g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = "#34507a";
  g.font = "italic 26px serif";
  g.fillText(code.split("").join(" "), 14, 32);
  c.dataset.code = code;
});

function complain(text) {
  let p = document.querySelector(".error");
  if (!p) {
    p = Object.assign(document.createElement("p"), { className: "error" });
    p.setAttribute("role", "alert");
    document.querySelector("main button:last-of-type").before(p);
  }
  p.textContent = text;
  p.scrollIntoView({ block: "center" });
}
const nameOf = (e) => (e.dataset.name ?? e.name).replace(/_/g, " ");
all("input[type=file]").forEach((f) =>
  f.addEventListener("change", () => {
    const limit = +f.dataset.maxKb;
    if (f.files[0]?.size > limit * 1024) {
      f.value = "";
      complain(`${nameOf(f)} must be under ${limit} KB.`);
    }
  }),
);

/** Keeps the entries for the last page, in this tab only. A password or CAPTCHA is never kept. */
function keep() {
  const saved = JSON.parse(sessionStorage.getItem("practice") ?? "{}");
  for (const e of all("main [name]")) {
    if (e.type === "password" || e.dataset.private !== undefined) continue;
    if ((e.type === "radio" || e.type === "checkbox") && !e.checked) continue;
    saved[nameOf(e)] = e.type === "file" ? (e.files[0]?.name ?? "") : e.value;
  }
  sessionStorage.setItem("practice", JSON.stringify(saved));
}
all("[data-go]").forEach((b) =>
  b.addEventListener("click", () => {
    const empty = all("main [required]").find((e) =>
      e.type === "radio"
        ? !document.querySelector(`[name="${e.name}"]:checked`)
        : e.type === "checkbox"
          ? !e.checked
          : !e.value || e.value === "none",
    );
    if (empty) return complain(`${nameOf(empty)} is required.`);
    const typed = document.querySelector("[name=captcha]");
    if (typed && typed.value !== code)
      return complain("The CAPTCHA does not match.");
    const otp = document.querySelector("[name=otp]");
    if (otp && otp.value !== document.querySelector(".otp")?.dataset.code)
      return complain("The OTP does not match.");
    keep();
    const next = new URL(b.dataset.go, location.href);
    if (asked.has("slow")) next.searchParams.set("slow", "");
    location.href = next.href;
  }),
);
document.getElementById("check")?.addEventListener("click", (e) => {
  if (all("main [required]").some((x) => x.offsetParent && !x.value))
    return complain("Enter the shop ID and mobile number.");
  setTimeout(() => {
    e.target.hidden = true;
    document.getElementById("secret").hidden = false;
  }, slow / 2);
});

const list = document.getElementById("result");
if (list) {
  const saved = JSON.parse(sessionStorage.getItem("practice") ?? "{}");
  for (const [k, v] of Object.entries(saved))
    if (v)
      list.append(
        Object.assign(document.createElement("dt"), { textContent: k }),
        Object.assign(document.createElement("dd"), { textContent: v }),
      );
  sessionStorage.removeItem("practice");
  // Each accepted form gets its own number, as on a real portal.
  const number = document.getElementById("number");
  const kind = (asked.get("f") ?? "form").replace(/[^a-z]/g, "").slice(0, 4);
  number.textContent = `MAATHIRI-${kind.toUpperCase()}-${1000 + Math.floor(Math.random() * 9000)}`;
  document.getElementById("track").href +=
    "?number=" + encodeURIComponent(number.textContent);
}

/* The status page. Here the operator plays the office too, so that the news can be practised. */
const asking = document.getElementById("status-form");
if (asking) {
  asking.number.value = asked.get("number") ?? "";
  asking.addEventListener("submit", (e) => {
    e.preventDefault();
    const cells = [asking.number.value.trim(), asking.office.value];
    document
      .getElementById("status-row")
      .replaceChildren(
        ...cells.map((textContent) =>
          Object.assign(document.createElement("td"), { textContent }),
        ),
      );
    document.getElementById("status").hidden = false;
  });
}
