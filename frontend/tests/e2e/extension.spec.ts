import { expect, type BrowserContext, type Page } from "@playwright/test";
import { PDFDocument } from "pdf-lib";
import { APP, beside, BUILT, captcha, ID, test } from "./edge";
import { addCustomers, english } from "./steps";

const PEOPLE = [
  {
    Name: "Lakshmi Murugan",
    "Father's name": "Murugan Selvam",
    "Mobile number": "9000000001",
    "Date of birth": "1998-04-12",
    Gender: "Female",
    "House number": "12",
    Street: "Gandhi Street",
    "Village or town": "Maathiripuram",
    Taluk: "Omalur",
    District: "Salem",
    State: "Tamil Nadu",
    "PIN code": "636455",
    Community: "BC",
    "Yearly income": "72000",
    Email: "lakshmi@example.com",
    "Shop ID": "SHOP-77",
  },
  {
    Name: "Kavin Raja",
    "Father's name": "Raja Mani",
    "Mobile number": "9000000002",
    "Date of birth": "2001-11-03",
    Gender: "Male",
    "House number": "7",
    Street: "Temple Road",
    "Village or town": "Maathiripuram",
    Taluk: "Erode",
    District: "Erode",
    State: "Tamil Nadu",
    "PIN code": "638001",
    Community: "MBC",
    "Yearly income": "64000",
    Email: "kavin@example.com",
    "Shop ID": "SHOP-78",
  },
];

/** Signs in, adds two invented customers and gives Lakshmi a photo and a signature. */
async function office(edge: BrowserContext, ai = false) {
  if (ai)
    await edge.route("**/api/health", (r) =>
      r.fulfill({ json: { ok: true, ai: "live", services: 50 } }),
    );
  const app = await edge.newPage();
  await app.goto(APP + "/customers");
  await english(app);
  await addCustomers(app, PEOPLE);
  await app.getByRole("button", { name: /^Lakshmi Murugan/ }).click();
  const picture = Buffer.from(
    await app.evaluate(() => {
      const c = document.createElement("canvas");
      c.width = 600;
      c.height = 690;
      const g = c.getContext("2d")!;
      for (let i = 0; i < 900; i++) {
        g.fillStyle = `hsl(${i * 47} 60% ${30 + (i % 50)}%)`;
        g.fillRect((i * 97) % 600, (i * 61) % 690, 60, 40);
      }
      return c.toDataURL("image/jpeg").split(",")[1];
    }),
    "base64",
  );
  for (const kind of ["photo", "signature"]) {
    await app.getByLabel("Kind of file").selectOption(kind);
    await app.locator("#client-file").setInputFiles({
      name: kind + ".jpg",
      mimeType: "image/jpeg",
      buffer: picture,
    });
  }
  await app.getByRole("button", { name: "Save customer" }).click();
  await expect(app.locator(".client-list li")).toHaveCount(2);
  await app.waitForTimeout(900);
  return app;
}
const who = async (panel: Page, name: string) => {
  await panel.getByRole("searchbox").fill(name);
  await panel.getByRole("button", { name: new RegExp("^" + name) }).click();
};

test("one applicant category answer survives the portal rebuilding its list", async ({
  edge,
}) => {
  await office(edge);
  const portal = await edge.newPage();
  const url = APP + "/practice/category-test";
  await portal.route(url, (route) =>
    route.fulfill({
      contentType: "text/html",
      body: `<!doctype html><h1>Invented application</h1>
      <label>Applicant name <input name="applicant_name" required></label>
      <label>Applicant Category <select name="category" required>
        <option value="">Please Select</option><option value="P">INDIVIDUAL</option>
        <option value="B">BODY OF INDIVIDUALS</option></select></label>
      <label><input type="checkbox" name="declaration" required> I declare</label>
      <script>
        document.addEventListener("change", (event) => {
          const field = event.target;
          if (field.name !== "category") return;
          const replacement = field.cloneNode(true);
          replacement.selectedIndex = field.selectedIndex;
          field.replaceWith(replacement);
          replacement.dataset.updated = "true";
        });
      </script>`,
    }),
  );
  await portal.goto(url);
  const panel = await beside(edge, portal);
  await who(panel, "Lakshmi");
  await panel.getByRole("button", { name: "Fill this form" }).click();
  await panel.getByRole("button", { name: "INDIVIDUAL", exact: true }).click();
  const category = portal.locator('[name="category"]');
  await expect(category).toHaveValue("P");
  await expect(category).toHaveAttribute("data-updated", "true");
  await expect(
    panel.getByText("2 of 2 boxes filled and checked"),
  ).toBeVisible();
  await expect(
    panel.getByRole("button", { name: "INDIVIDUAL", exact: true }),
  ).toBeHidden();
  await expect(portal.locator('[name="declaration"]')).not.toBeChecked();
});

test("a portal that clears an automatic choice accepts a manual selection and readback", async ({
  edge,
}) => {
  await office(edge);
  const portal = await edge.newPage();
  const url = APP + "/practice/category-manual-test";
  await portal.route(url, (route) =>
    route.fulfill({
      contentType: "text/html",
      body: `<!doctype html><h1>Invented application</h1>
      <label>Applicant name <input name="applicant_name" required></label>
      <label>Applicant Category <select name="category" required>
        <option value="">Please Select</option><option value="P">INDIVIDUAL</option>
        <option value="B">BODY OF INDIVIDUALS</option></select></label>
      <label><input type="checkbox" name="declaration" required> I declare</label>
      <script>
        document.querySelector("select").onchange = (event) => {
          if (!event.isTrusted) event.target.selectedIndex = 0;
        };
      </script>`,
    }),
  );
  await portal.goto(url);
  const panel = await beside(edge, portal);
  await who(panel, "Lakshmi");
  await panel.getByRole("button", { name: "Fill this form" }).click();
  await panel.getByRole("button", { name: "INDIVIDUAL", exact: true }).click();
  const check = panel.getByRole("button", { name: "Check selection" });
  await expect(check).toBeVisible();
  await check.click();
  await expect(check).toBeVisible();
  const category = portal.locator('[name="category"]');
  await expect(category).toHaveValue("");
  await category.press("ArrowDown");
  await expect(category).toHaveValue("P");
  await check.click();
  await expect(
    panel.getByText("2 of 2 boxes filled and checked"),
  ).toBeVisible();
  await expect(check).toBeHidden();
});
test("fills a long certificate form and leaves the rest to the operator", async ({
  edge,
}) => {
  // The longest test: two real countdowns take about 33 seconds. Each step keeps its own limit.
  test.setTimeout(90_000);
  await office(edge);
  const portal = await edge.newPage();
  await portal.goto(APP + "/practice/certificate.html");
  const panel = await beside(edge, portal);
  await who(panel, "Lakshmi");
  await panel.getByRole("button", { name: "Fill this form" }).click();
  await expect(panel.getByRole("heading", { name: "Your turn" })).toBeVisible({
    timeout: 20_000,
  });
  const is = (name: string, value: string) =>
    expect(portal.locator(`[name=${name}]`)).toHaveValue(value);
  await is("applicant_name", "Lakshmi Murugan");
  await is("confirm_name", "Lakshmi Murugan");
  await is("father", "Murugan Selvam");
  await is("birth_day", "12");
  await is("birth_month", "Apr");
  await is("birth_year", "1998");
  await is("mobile", "9000000001");
  await is("community", "BC");
  await is("income", "72000");
  await is("permanent_state", "Tamil Nadu");
  await is("permanent_district", "Salem");
  await is("postal_district", "Salem");
  await is("permanent_pin", "636455");
  await expect(portal.locator("[value=Female]")).toBeChecked();
  expect(
    await portal
      .locator("[name=photo]")
      .evaluate((e: HTMLInputElement) => e.files?.[0]?.name),
  ).toBe("photo.jpg");
  // What belongs to the operator stays untouched.
  await expect(portal.locator("[name=declaration]")).not.toBeChecked();
  await is("captcha", "");
  await expect(portal).toHaveURL(/certificate/);
  await panel.screenshot({ path: "test-results/panel-fill.png" });
  await portal.screenshot({ path: "test-results/portal-fill.png" });

  // The portal refuses a wrong CAPTCHA. The extension says so and waits for the operator.
  await portal.locator("[name=declaration]").check();
  await portal.locator("[name=captcha]").fill("0");
  await expect(panel.getByText(/Pressing “Submit application”/)).toBeVisible();
  await panel.getByRole("button", { name: "Wait" }).click();
  await panel.screenshot({ path: "test-results/panel-turn.png" });
  await panel
    .getByRole("button", { name: "Check and press “Submit application”" })
    .click();
  await expect(panel.getByRole("alert")).toContainText(
    "The CAPTCHA does not match.",
    { timeout: 20_000 },
  );
  await expect(portal).toHaveURL(/certificate/);
  // Once it is right, nobody has to press Submit.
  const code = await portal.locator("canvas").getAttribute("data-code");
  await portal.locator("[name=captcha]").fill("");
  await portal.locator("[name=captcha]").pressSequentially(code!);
  await expect(portal.getByText("Application received")).toBeVisible({
    timeout: 15_000,
  });
  await expect(panel.getByText(/Accepted. Number MAATHIRI-/)).toBeVisible();
});

test("goes through three pages by itself, with AI for unclear boxes", async ({
  edge,
}) => {
  await office(edge, true);
  const asked: {
    boxes: { id: number; label: string }[];
    details: unknown[];
  }[] = [];
  await edge.route("**/api/match", (r) => {
    const body = r.request().postDataJSON();
    asked.push(body);
    const keys: Record<string, string> = {
      "Native place": "village",
      "Yearly earnings of the family": "income",
    };
    return r.fulfill({
      json: {
        matches: body.boxes.flatMap((b: { id: number; label: string }) =>
          keys[b.label] ? [{ id: b.id, key: keys[b.label], sure: true }] : [],
        ),
      },
    });
  });
  const portal = await edge.newPage();
  await portal.goto(APP + "/practice/scholarship.html");
  const panel = await beside(edge, portal);
  await who(panel, "Lakshmi");
  await panel.getByRole("button", { name: "Fill this form" }).click();
  await expect(portal).toHaveURL(/scholarship-3/, { timeout: 20_000 });
  await expect(panel.getByText(/press “Final submit”/)).toBeVisible();
  // AI saw words from the form and names of details. No value left the computer.
  expect(asked.length).toBe(1);
  expect(JSON.stringify(asked)).not.toMatch(/Lakshmi|Murugan|9000000001|72000/);

  await portal.locator("[name=declaration]").check();
  await expect(portal.locator("dl")).toContainText("12-04-1998", {
    timeout: 15_000,
  });
  await expect(portal.locator("dl")).toContainText("Maathiripuram");
  await expect(portal.locator("dl")).toContainText("72000");

  // The next customer needs no AI, because the form is known now.
  await portal.goto(APP + "/practice/scholarship.html");
  await expect(panel.getByRole("button", { name: "Change" })).toBeEnabled();
  await panel.getByRole("button", { name: "Change" }).click();
  await who(panel, "Kavin");
  await panel.getByRole("button", { name: "Fill this form" }).click();
  await expect(portal).toHaveURL(/scholarship-3/, { timeout: 20_000 });
  expect(asked.length).toBe(1);
});

test("asks for a missing detail once and keeps it for the customer", async ({
  edge,
}) => {
  const app = await office(edge);
  const portal = await edge.newPage();
  await portal.goto(APP + "/practice/scholarship-2.html");
  const panel = await beside(edge, portal);
  await who(panel, "Kavin");
  await panel.getByRole("button", { name: "Fill this form" }).click();
  // The panel talks. The boxes stand behind a button, for whoever wants to fill by hand.
  await expect(panel.getByLabel("Fill with")).toHaveCount(0);
  await panel.getByRole("button", { name: "Boxes of this form" }).click();
  // Without AI these two are the operator's to choose.
  const needs = panel.getByRole("region", { name: "Needs you" });
  await expect(needs.locator("li")).toHaveCount(2);
  await needs
    .locator("li", { hasText: "Native place" })
    .getByLabel("Fill with")
    .selectOption("village");
  await expect(portal.locator("[name=q1]")).toHaveValue("Maathiripuram");
  await needs
    .locator("li", { hasText: "Yearly earnings" })
    .getByLabel("Fill with")
    .selectOption("religion");
  await needs
    .getByRole("textbox", { name: /Yearly earnings/ })
    .fill("Not said");
  await needs.getByRole("button", { name: "Fill", exact: true }).click();
  await expect(portal.locator("[name=q2]")).toHaveValue("Not said");
  // The web app keeps the new detail.
  await expect(async () => {
    await app.getByRole("button", { name: /^Kavin Raja/ }).click();
    const kept = app.getByLabel("Religion");
    if ((await kept.inputValue()) === "Not said") return;
    await app.getByRole("button", { name: "Cancel" }).click();
    throw new Error("Not there yet");
  }).toPass({ timeout: 15_000 });
});

test("records a licence job once and runs it for another customer", async ({
  edge,
}) => {
  test.setTimeout(90_000);
  await office(edge);
  const portal = await edge.newPage();
  await portal.goto(APP + "/practice/licence.html");
  const panel = await beside(edge, portal);
  await who(panel, "Lakshmi");
  await panel.getByRole("button", { name: "Jobs" }).click();
  await panel.getByRole("button", { name: "Start recording here" }).click();
  await expect(panel.getByText("Recording", { exact: true })).toBeVisible();

  const put = async (name: string, value: string) => {
    await portal.locator(`[name=${name}]`).click();
    await portal.keyboard.type(value);
    await portal.keyboard.press("Tab");
  };
  /** With real keys, because the recorder ignores what scripts do. */
  const list = async (name: string, value: string) => {
    await portal.locator(`[name=${name}]`).focus();
    await portal.keyboard.type(value);
    await portal.keyboard.press("Tab");
    await expect(portal.locator(`[name=${name}]`)).toHaveValue(value);
  };
  await put("shop_id", "SHOP-77");
  await put("mobile", "9000000001");
  await portal.getByRole("button", { name: "Check details" }).click();
  await put("password", "practice-only-1");
  await captcha(portal);
  await portal.getByRole("button", { name: "Sign in" }).click();
  await expect(portal).toHaveURL(/licence-home/);
  await panel.waitForTimeout(500);
  await portal.getByRole("button", { name: "New licence application" }).click();
  await expect(portal).toHaveURL(/licence-form/);
  await panel.waitForTimeout(500);
  await put("owner_name", "Lakshmi Murugan");
  await put("father_name", "Murugan Selvam");
  await put("dob", "12/04/1998");
  await list("state", "Tamil Nadu");
  await expect(portal.locator("[name=district] option")).toHaveCount(8);
  await list("district", "Salem");
  await put("shop_number", "SHOP-77");
  await list("business_type", "Grocery");
  await portal.locator("[name=declaration]").check();
  await portal.getByRole("button", { name: "Submit" }).click();
  await panel.getByRole("button", { name: "Finish recording" }).click();
  await panel.getByLabel("Name of the job").fill("Shop licence");
  // The one value that is not a detail of the customer is pointed out.
  await expect(panel.locator(".steps .warn")).toHaveCount(1);
  await panel.screenshot({
    path: "test-results/panel-job.png",
    fullPage: true,
  });
  await panel.getByRole("button", { name: "Save job" }).click();
  const kept = await panel.evaluate(async () =>
    JSON.stringify(await chrome.storage.local.get(null)),
  );
  expect(kept).not.toMatch(/practice-only-1|Lakshmi|9000000001|SHOP-77/);

  await panel.getByRole("button", { name: "Run Shop licence" }).click();
  await panel.getByRole("checkbox", { name: "Lakshmi Murugan" }).uncheck();
  await panel.getByRole("checkbox", { name: "Kavin Raja" }).check();
  const opened = edge.waitForEvent("page");
  await panel.getByRole("button", { name: "Run for 1" }).click();
  const second = await opened;
  await expect(panel.getByText(/Your turn on the portal/)).toBeVisible();
  await expect(second.locator("[name=shop_id]")).toHaveValue("SHOP-78");
  await second.locator("[name=password]").fill("practice-only-2");
  await captcha(second);
  await panel.screenshot({ path: "test-results/panel-run.png" });
  await second.getByRole("button", { name: "Sign in" }).click();
  await expect(second).toHaveURL(/licence-form/, { timeout: 15_000 });
  await expect(second.locator("[name=business_type]")).toHaveValue("Grocery");
  await expect(second.locator("[name=district]")).toHaveValue("Erode");
  await expect(second.locator("[name=shop_number]")).toHaveValue("SHOP-78");
  // Submit waits for the operator.
  await expect(panel.getByText(/Your turn on the portal/)).toBeVisible();
  await expect(second).toHaveURL(/licence-form/);
  await second.locator("[name=declaration]").check();
  await second.getByRole("button", { name: "Submit" }).click();
  await expect(second.locator("dl")).toContainText("Kavin Raja");
  await expect(panel.getByText("The job is finished.")).toBeVisible();
});

test("does what the operator says, by name", async ({ edge }) => {
  await office(edge, true);
  const turns: { text: string; seen: { did: string; result: string }[] }[] = [];
  await edge.route("**/api/desk", (r) => {
    const body = r.request().postDataJSON();
    turns.push(body);
    return r.fulfill({
      json: body.seen.length
        ? { reply: "The form is filled. Please finish it.", actions: [] }
        : {
            reply: "",
            actions: [
              {
                type: "choose_customer",
                name_english: "Lakshmi",
                name_tamil: "லட்சுமி",
              },
              { type: "fill_form" },
            ],
          },
    });
  });
  const portal = await edge.newPage();
  await portal.goto(APP + "/practice/certificate.html");
  const panel = await beside(edge, portal);
  await panel
    .getByRole("textbox", { name: "Tell the agent what to do" })
    .fill("Lakshmi-க்கு வருமானச் சான்றிதழ் நிரப்பு");
  await panel.getByRole("button", { name: "Send" }).click();
  await expect(panel.getByText("The form is filled.")).toBeVisible({
    timeout: 20_000,
  });
  await expect(portal.locator("[name=applicant_name]")).toHaveValue(
    "Lakshmi Murugan",
  );
  expect(turns.at(-1)!.seen.map((s) => s.result)).toEqual(["chosen", "yours"]);
  // A sentence that needs AI goes there without its long numbers.
  await panel
    .getByRole("textbox", { name: "Tell the agent what to do" })
    .fill("use 90000 00008 from yesterday for the new phone");
  await panel.getByRole("button", { name: "Send" }).click();
  await expect.poll(() => turns.at(-1)!.text).toContain("yesterday");
  expect(turns.at(-1)!.text).not.toMatch(/\d{4}/);
  // Only what the operator typed names the customer.
  const rest = turns.map((t) => ({ ...t, text: "" }));
  expect(JSON.stringify(rest)).not.toMatch(/Murugan|9000000001/);
});

test("a recorded run waits for the operator to attach a saved type of file", async ({
  edge,
}) => {
  await office(edge);
  const url = APP + "/practice/apply.html?f=income&p=2";
  const portal = await edge.newPage();
  await portal.goto(url);
  const panel = await beside(edge, portal);
  await who(panel, "Lakshmi");
  await panel.evaluate(
    (url) =>
      chrome.storage.local.set({
        jobs: [
          {
            id: "manual-file",
            name: "Put in the applicant photo",
            steps: [
              { do: "open", tab: 0, url },
              {
                do: "fill",
                tab: 0,
                url,
                rules: [
                  {
                    mark: {
                      type: "file",
                      hint: "photo",
                      label: "Applicant photo",
                      section: "Papers",
                      nth: 0,
                    },
                    type: "file",
                    key: "file:photo",
                    part: null,
                    fixed: null,
                  },
                ],
              },
            ],
          },
        ],
      }),
    url,
  );
  await panel.getByRole("button", { name: "Jobs" }).click();
  await panel
    .getByRole("button", { name: "Run Put in the applicant photo" })
    .click();
  const opened = edge.waitForEvent("page");
  await panel.getByRole("button", { name: "Run for 1" }).click();
  const run = await opened;
  await expect(
    panel.getByText("Upload the requested files on the portal to continue."),
  ).toBeVisible();
  const photo = run.locator("[name=photo]");
  await expect(photo).toHaveValue("");
  await photo.setInputFiles({
    name: "demo-photo.jpg",
    mimeType: "image/jpeg",
    buffer: Buffer.from([255, 216, 255, 217]),
  });
  await expect(
    panel.getByText("Upload the requested files on the portal to continue."),
  ).toBeVisible();
  const pdf = await PDFDocument.create();
  pdf.addPage();
  const paper = Buffer.from(await pdf.save());
  for (const input of await run
    .locator('input[type="file"][accept="application/pdf"]')
    .all()) {
    await input.setInputFiles({
      name: "demo-paper.pdf",
      mimeType: "application/pdf",
      buffer: paper,
    });
  }
  await expect(panel.getByText("The job is finished.")).toBeVisible();
});

/** A recorded job as it lies in the browser's storage. */
const job = (home: string) => {
  const url = (page: string) => `${APP}/practice/${page}.html`;
  const mark = (label: string, hint: string, type: string, section = "") => ({
    label,
    section,
    hint,
    type,
    nth: 0,
  });
  const fill = (label: string, hint: string, key: string, section: string) => ({
    mark: mark(label, hint, "text", section),
    type: "text",
    key,
    part: null,
    fixed: null,
  });
  return {
    id: "job-1",
    name: "Licence",
    steps: [
      { do: "open", tab: 0, url: url("licence") },
      {
        do: "fill",
        tab: 0,
        url: url("licence"),
        rules: [
          fill("Shop ID", "shop_id", "x:Shop ID", "Log in"),
          fill("Mobile number", "mobile", "mobile", "Log in"),
        ],
      },
      {
        do: "press",
        tab: 0,
        url: url("licence"),
        mark: mark("Check details", "check", "button"),
      },
      {
        do: "yours",
        tab: 0,
        url: url("licence"),
        what: ["password", "captcha"],
        mark: mark("Sign in", "", "button"),
      },
      {
        do: "press",
        tab: 0,
        url: url("licence-home"),
        mark: mark(home, "", "button"),
      },
      {
        do: "fill",
        tab: 0,
        url: url("licence-form"),
        rules: [fill("Owner's name", "owner_name", "name", "Owner")],
      },
    ],
  };
};
async function runJob(edge: BrowserContext, home: string) {
  await office(edge);
  const start = await edge.newPage();
  await start.goto(APP + "/practice/licence.html");
  const panel = await beside(edge, start);
  await panel.evaluate(
    (jobs) => chrome.storage.local.set({ jobs }),
    [job(home)],
  );
  await who(panel, "Kavin");
  await panel.getByRole("button", { name: "Jobs" }).click();
  await panel.getByRole("button", { name: "Run Licence" }).click();
  const opened = edge.waitForEvent("page");
  await panel.getByRole("button", { name: "Run for 1" }).click();
  return { panel, portal: await opened };
}
async function signIn(panel: Page, portal: Page) {
  await expect(panel.getByText(/Your turn on the portal/)).toBeVisible();
  await portal.locator("[name=password]").fill("practice-only");
  await captcha(portal);
  await portal.getByRole("button", { name: "Sign in" }).click();
}

test("asks for a button the portal renamed, and learns it", async ({
  edge,
}) => {
  test.setTimeout(75_000);
  const { panel, portal } = await runJob(edge, "Old button name");
  await signIn(panel, portal);
  await expect(panel.getByText(/I cannot find this button/)).toBeVisible({
    timeout: 25_000,
  });
  await portal.getByRole("button", { name: "New licence application" }).click();
  await expect(portal.locator("[name=owner_name]")).toHaveValue("Kavin Raja", {
    timeout: 20_000,
  });
  await expect(panel.getByText("The job is finished.")).toBeVisible();
  const kept = await panel.evaluate(async () =>
    JSON.stringify((await chrome.storage.local.get("jobs")).jobs),
  );
  expect(kept).toContain("New licence application");
});

test("starts again when the portal has logged the operator out", async ({
  edge,
}) => {
  test.setTimeout(75_000);
  let out = 0;
  await edge.route("**/licence-form.html", (r) =>
    out++
      ? r.continue()
      : r.fulfill({
          status: 302,
          headers: { location: APP + "/practice/licence.html" },
        }),
  );
  const { panel, portal } = await runJob(edge, "New licence application");
  await signIn(panel, portal);
  // Thrown back to the login. The job fills it again and waits for the password.
  await expect(portal).toHaveURL(/licence\.html/);
  await expect(portal.locator("[name=shop_id]")).toHaveValue("SHOP-78", {
    timeout: 30_000,
  });
  await signIn(panel, portal);
  await expect(portal.locator("[name=owner_name]")).toHaveValue("Kavin Raja", {
    timeout: 20_000,
  });
});

test("refuses passwords, CAPTCHA, declarations and Submit, whoever asks", async ({
  edge,
}) => {
  await office(edge);
  const portal = await edge.newPage();
  await portal.goto(APP + "/practice/licence.html");
  await portal.locator("[name=shop_id]").fill("1");
  await portal.locator("[name=mobile]").fill("1");
  await portal.getByRole("button", { name: "Check details" }).click();
  await expect(portal.locator("[name=password]")).toBeVisible();
  const panel = await beside(edge, portal);
  await expect(panel.getByRole("searchbox")).toBeVisible();
  // Straight to the page script, past the panel, the learned forms and the model.
  const answers = await panel.evaluate(async () => {
    const id = Number(new URLSearchParams(location.search).get("tab"));
    const target = { tabId: id };
    await chrome.scripting.executeScript({ target, files: ["page.js"] });
    const [r] = await chrome.scripting.executeScript({
      target,
      func: async () => {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const s = (globalThis as any).sevaidesk;
        const { boxes, buttons } = s.scan();
        const yours = boxes.filter((b: { yours: string }) => b.yours);
        const filled = await s.fill({
          items: yours.map((b: { id: number }) => ({
            id: b.id,
            value: "yes",
            part: null,
            file: null,
          })),
          typing: false,
          wait: 0,
        });
        const sign = buttons.find(
          (b: { mark: { label: string } }) => b.mark.label === "Sign in",
        );
        return {
          kinds: yours.map((b: { yours: string }) => b.yours),
          states: filled.map((f: { state: string }) => f.state),
          pressed: [
            s.press({ id: sign.id }),
            s.press({ id: sign.id, submit: true }),
          ],
        };
      },
    });
    return r.result;
  });
  expect(answers).toEqual({
    kinds: ["password", "captcha"],
    states: ["refused", "refused"],
    pressed: ["yours", "yours"],
  });
  await expect(portal.locator("[name=password]")).toHaveValue("");
  await expect(portal).toHaveURL(/licence\.html/);
});

test("goes from checked papers to the portal in one press", async ({
  edge,
}) => {
  test.setTimeout(120_000);
  await office(edge);
  const app = await edge.newPage();
  await app.goto(APP + "/services");
  await app.getByRole("searchbox").fill("REV-103");
  await app.locator(".service").first().click();
  await app.getByRole("link", { name: /^Open the form/ }).click();
  await app.locator(".steps button").nth(1).click();
  await app.getByRole("button", { name: "Try with sample papers" }).click();
  await expect(app.locator(".pages li")).toHaveCount(5, { timeout: 60_000 });
  await app.locator(".steps button").nth(2).click();
  await app.locator('input[value="21/04/1998"]').fill("12/04/1998");
  await app.locator(".steps button").nth(3).click();
  const opened = edge.waitForEvent("page");
  await app.getByRole("button", { name: "Fill the practice portal" }).click();
  const portal = await opened;
  await expect(portal).toHaveURL(/f=income/);
  await beside(edge, portal);
  // Pressing the button in the app was the go-ahead, so it is filled without another one.
  await expect(portal.locator("[name=name]")).not.toHaveValue("", {
    timeout: 15_000,
  });
});

test("asks before it writes a name that AI spelled", async ({ edge }) => {
  await office(edge);
  await edge.route("**/practice/tamil.html", (r) =>
    r.fulfill({
      contentType: "text/html",
      body: `<h1>Name (practice)</h1><p>Invented portal.</p>
        <label>Applicant name <input name="a" required></label>
        <label>Applicant name in Tamil <input name="b" required></label>
        <button type="button">Submit</button>`,
    }),
  );
  const portal = await edge.newPage();
  await portal.goto(APP + "/practice/tamil.html");
  const panel = await beside(edge, portal);
  await panel.evaluate(async () => {
    const { people } = (await chrome.storage.session.get("people")) as {
      people: Record<string, { fields: object; guessed?: string[] }>;
    };
    for (const p of Object.values(people)) {
      p.fields = { ...p.fields, name_ta: "கவின் ராஜா" };
      p.guessed = ["name_ta"];
    }
    await chrome.storage.session.set({ people });
  });
  await who(panel, "Kavin");
  await panel.getByRole("button", { name: "Fill this form" }).click();
  await expect(portal.locator("[name=a]")).toHaveValue("Kavin Raja");
  await expect(portal.locator("[name=b]")).toHaveValue("");
  await panel.getByRole("button", { name: /கவின் ராஜா/ }).click();
  await expect(portal.locator("[name=b]")).toHaveValue("கவின் ராஜா");
  // Nothing here is the operator's to fill, so only their word submits it.
  await expect(
    panel.getByRole("button", { name: "Check and press “Submit”" }),
  ).toBeVisible();
});

test("never presses anything on a page that asks for money", async ({
  edge,
}) => {
  await office(edge);
  await edge.route("**/practice/fee.html", (r) =>
    r.fulfill({
      contentType: "text/html",
      body: `<h1>Fee payment (practice)</h1><p>Invented portal.</p>
        <label>Applicant name <input name="applicant"></label>
        <button type="button" onclick="document.title='pressed'">Submit</button>
        <button type="button" onclick="document.title='pressed'">Next</button>`,
    }),
  );
  const portal = await edge.newPage();
  await portal.goto(APP + "/practice/fee.html");
  const panel = await beside(edge, portal);
  await who(panel, "Kavin");
  await panel.getByRole("button", { name: "Fill this form" }).click();
  await expect(panel.getByText("Payment is yours")).toBeVisible();
  await panel.getByRole("textbox").fill("submit it");
  await panel.getByRole("button", { name: "Send" }).click();
  await panel.waitForTimeout(1_500);
  expect(await portal.title()).not.toBe("pressed");
});

test("makes each file fit what the portal asks for", async ({ edge }) => {
  await office(edge);
  await edge.route("**/practice/files.html", (r) =>
    r.fulfill({
      contentType: "text/html",
      body: `<h1>Uploads (practice)</h1><p>Invented portal.</p>
        <div><label>Photo <input type="file" name="photo" accept=".jpg"></label>
          <small>JPG, 10 KB to 50 KB, 300 x 400 px</small></div>
        <div><label>Signature <input type="file" name="sign" accept=".jpg"></label></div>
        <p class="error" id="e"></p>
        <script>
          document.querySelector("[name=sign]").addEventListener("change", (e) => {
            createImageBitmap(e.target.files[0]).then((b) => {
              if (b.width === 140 && b.height === 60) { e.target.dataset.ok = "1"; return; }
            });
            if (e.target.files[0].size > 4000) {
              e.target.value = "";
              document.getElementById("e").textContent =
                "Signature must be 140 x 60 pixels and under 4 KB.";
            }
          });
        </script>`,
    }),
  );
  const portal = await edge.newPage();
  await portal.goto(APP + "/practice/files.html");
  const panel = await beside(edge, portal);
  await who(panel, "Lakshmi");
  await panel.getByRole("button", { name: "Fill this form" }).click();
  await expect(portal.locator("[name=sign]")).toHaveAttribute("data-ok", "1", {
    timeout: 15_000,
  });
  const photo = await portal
    .locator("[name=photo]")
    .evaluate(async (e: HTMLInputElement) => {
      const file = e.files![0];
      const { width, height } = await createImageBitmap(file);
      return { size: file.size, width, height };
    });
  expect(photo).toMatchObject({ width: 300, height: 400 });
  expect(photo.size).toBeGreaterThanOrEqual(10 * 1024);
  expect(photo.size).toBeLessThanOrEqual(50_000);
});

test.describe("extension updates", () => {
  // Load an unpacked extension into the profile the same way as Developer mode.
  test.use({ viaDevTools: true });

  test("an open app page reconnects when the unpacked extension is replaced", async ({
    edge,
  }) => {
    const app = await office(edge);
    const faults: string[] = [];
    app.on("console", (m) => m.type() === "error" && faults.push(m.text()));
    app.on("pageerror", (e) => faults.push(e.message));
    const original = await app.evaluate(() => performance.timeOrigin);
    let probe = await edge.newPage();
    const manifest = `chrome-extension://${ID}/manifest.json`;
    await probe.goto(manifest);
    const read = () =>
      probe.evaluate(async () => {
        const { people, beforeTestReload } = await chrome.storage.session.get([
          "people",
          "beforeTestReload",
        ]);
        return {
          count: Object.keys(people ?? {}).length,
          reloaded: !beforeTestReload,
        };
      });
    await expect.poll(read).toEqual({ count: 2, reloaded: true });
    await probe.evaluate(() =>
      chrome.storage.session.set({ beforeTestReload: true }),
    );

    await probe.close();
    const devTools = await edge.browser()!.newBrowserCDPSession();
    try {
      await devTools.send("Extensions.uninstall", { id: ID });
      expect(
        await devTools.send("Extensions.loadUnpacked", { path: BUILT }),
      ).toEqual({ id: ID });
    } finally {
      await devTools.detach();
    }
    probe = await edge.newPage();
    await probe.goto(manifest);
    // Storage starts empty after replacement. The same app document must have repopulated it.
    await expect
      .poll(read, { timeout: 30_000 })
      .toEqual({ count: 2, reloaded: true });
    expect(await app.evaluate(() => performance.timeOrigin)).toBe(original);
    expect(faults.join()).not.toContain("context invalidated");
  });
});

test("a PAN-like case goes from the app to a finished form, with every proof", async ({
  edge,
}) => {
  test.setTimeout(90_000);
  await edge.route("**/api/health", (r) =>
    r.fulfill({ json: { ok: true, ai: "live", services: 50 } }),
  );
  await edge.route("**/api/say", (r) => r.fulfill({ status: 503, json: {} }));
  await edge.route("**/api/agent", (r) =>
    r.fulfill({
      contentType: "application/x-ndjson",
      body: '{"type":"done","reply":"Read.","actions":[],"log":[]}\n',
    }),
  );
  await edge.route(/api\/extract/, (r) => r.fulfill({ status: 503, json: {} }));
  // Aadhaar first, then the mark sheet, which gives another date of birth.
  let looks = 0;
  await edge.route("**/api/look*", (r) => {
    const first = looks++ === 0;
    return r.fulfill({
      json: {
        found: true,
        papers: [],
        side: "one",
        turns: 0,
        kind: first ? "aadhaar" : "mark_sheet",
        title: first ? "AADHAAR" : "MARK SHEET",
        legible: true,
        cut_off: false,
        fields: {
          name: "Meena Ravi",
          father_name: "Ravi Kumar",
          date_of_birth: first ? "12/04/1998" : "21/04/1998",
        },
      },
    });
  });
  const app = await edge.newPage();
  await app.goto(APP + "/services");
  await english(app);
  await app.getByRole("searchbox").fill("New PAN");
  await app.locator(".service").first().click();
  const next = app.locator(".next");
  await expect(next.locator(".replies button").first()).toBeVisible();
  await next.getByRole("button", { name: "No", exact: true }).click();
  await expect(next).toContainText("under 18");
  await next.getByRole("button", { name: "No", exact: true }).click();
  await expect(next).toContainText("free e-PAN");
  await next.getByRole("button", { name: "No", exact: true }).click();
  const paper = async (name: string) => {
    const doc = await PDFDocument.create();
    doc.addPage([300, 200]).drawRectangle({ width: 120, height: 60 });
    return {
      name,
      mimeType: "application/pdf",
      buffer: Buffer.from(await doc.save()),
    };
  };
  await app
    .locator(".composer input[type=file]")
    .setInputFiles([await paper("one.pdf"), await paper("two.pdf")]);
  await app.locator(".composer").getByRole("button", { name: "Send" }).click();
  // The papers disagree about the date. The rule of the service names the one that counts.
  await expect(next).toContainText("21/04/1998", {
    timeout: 30_000,
  });
  await next.getByRole("button", { name: "21/04/1998" }).click();

  // Everything else the portal needs is asked here, in the app.
  const typed: Record<string, string> = {
    "Father's name": "Ravi Kumar",
    "Mother's name": "Selvi Ravi",
    "Mobile number": "9000000001",
    Email: "meena@example.com",
    "Aadhaar number": "000011112222",
    "House number": "12",
    Street: "Gandhi Street",
    "Village or town": "Maathiripuram",
    Taluk: "Omalur",
    District: "Salem",
    State: "Tamil Nadu",
    "PIN code": "636455",
  };
  await next.getByRole("link", { name: "Review details" }).click();
  await app.getByRole("button", { name: "Add or correct details" }).click();
  const form = app.locator(".details-form");
  await expect(form).toBeVisible();
  for (const [label, value] of Object.entries(typed)) {
    const box = form.getByLabel(label, { exact: true });
    if (await box.count()) await box.fill(value);
  }
  await form.getByLabel("Gender").selectOption("Female");
  const picture = Buffer.from(
    await app.evaluate(() => {
      const c = document.createElement("canvas");
      c.width = 600;
      c.height = 690;
      const g = c.getContext("2d")!;
      g.fillStyle = "#e4e8ec";
      g.fillRect(0, 0, 600, 690);
      for (let i = 0; i < 40; i++) {
        g.fillStyle = `hsl(${i * 47} 60% 30%)`;
        g.fillRect(150 + ((i * 97) % 300), 200 + ((i * 61) % 300), 40, 30);
      }
      return c.toDataURL("image/jpeg").split(",")[1];
    }),
    "base64",
  );
  const picks = form.locator("input[type=file]");
  for (let i = 0; i < (await picks.count()); i++)
    await picks.nth(i).setInputFiles({
      name: `picture-${i}.jpg`,
      mimeType: "image/jpeg",
      buffer: picture,
    });
  await form.getByRole("button", { name: "Save details" }).click();
  await app.getByRole("link", { name: "Back to the agent" }).click();
  await expect(next).not.toContainText("Still empty");

  // The list of practice portals opens the form that fits this service.
  const opened = edge.waitForEvent("page");
  await next.getByRole("button", { name: "Practice portal" }).click();
  const portal = await opened;
  await expect(portal).toHaveURL(/f=pan-new/);
  const panel = await beside(edge, portal);
  await expect(panel.getByRole("heading", { name: "Your turn" })).toBeVisible({
    timeout: 25_000,
  });
  await panel.screenshot({ path: "test-results/panel-pan.png" });
  await portal.screenshot({
    path: "test-results/portal-pan.png",
    fullPage: true,
  });
  // Nothing is left for the operator but the declaration and the CAPTCHA.
  const empty = await portal
    .locator("input, select")
    .evaluateAll((all) =>
      (all as HTMLInputElement[])
        .filter((e) =>
          e.type === "radio"
            ? !document.querySelector(`[name="${e.name}"]:checked`)
            : e.type === "checkbox"
              ? !e.checked
              : e.type === "file"
                ? !e.files?.length
                : !e.value,
        )
        .map((e) => e.name),
    );
  expect(empty).toEqual(["declaration", "captcha"]);
  const files = await portal
    .locator("input[type=file]")
    .evaluateAll((all) =>
      Object.fromEntries(
        (all as HTMLInputElement[]).map((e) => [
          e.name,
          [e.files![0].name, e.files![0].size <= +e.dataset.maxKb! * 1000],
        ]),
      ),
    );
  expect(Object.values(files).every(([, fits]) => fits)).toBe(true);
  // One Aadhaar proves identity and address. The birth date has its own proof.
  expect(files.dob[0]).not.toBe(files.identity[0]);
  // The page before asked for the kind of application, the name and the date of birth.
  await expect(portal.getByText("Page 2 of 2")).toBeVisible();
  const written = {
    aadhaar_name: "Meena Ravi",
    father: "Ravi Kumar",
    mother: "Selvi Ravi",
    mobile: "9000000001",
    email: "meena@example.com",
    aadhaar: "000011112222",
    house: "12",
    street: "Gandhi Street",
    village: "Maathiripuram",
    district: "Salem",
    state: "Tamil Nadu",
    pin: "636455",
  };
  for (const [name, value] of Object.entries(written))
    await expect(portal.locator(`[name=${name}]`)).toHaveValue(value);
  await expect(portal.locator("[value=Female]")).toBeChecked();
  await portal.locator("[name=declaration]").check();
  await captcha(portal);
  await expect(portal.getByText("Application received")).toBeVisible({
    timeout: 25_000,
  });
  for (const told of ["Indian citizen", "INDIVIDUAL", "Ravi", "21/04/1998"])
    await expect(portal.locator("dl")).toContainText(told);
});

test("asks for what is missing and writes the answer", async ({ edge }) => {
  await office(edge);
  const portal = await edge.newPage();
  await portal.goto(APP + "/practice/scholarship-2.html");
  const panel = await beside(edge, portal);
  await who(panel, "Kavin");
  await panel.getByRole("button", { name: "Fill this form" }).click();
  const box = panel.getByRole("textbox", { name: "Tell the agent what to do" });
  await expect(
    panel.getByText(/What shall I write for “Native place/),
  ).toBeVisible();
  await box.fill("Maathiripuram");
  await box.press("Enter");
  await expect(portal.locator("[name=q1]")).toHaveValue("Maathiripuram");
  await expect(panel.getByText(/What shall I write for “Yearly/)).toBeVisible();
  await box.fill("64000");
  await box.press("Enter");
  await expect(portal.locator("[name=q2]")).toHaveValue("64000");
});

test("direct practice autofill is independent of saved recorded jobs", async ({
  edge,
}) => {
  test.setTimeout(90_000);
  const app = await edge.newPage();
  await app.goto(APP + "/fill");
  await english(app);
  const panel = await edge.newPage();
  await panel.goto(`chrome-extension://${ID}/panel.html`);
  const url = APP + "/practice/apply.html?f=income";
  await panel.evaluate(
    (jobs) => chrome.storage.local.set({ jobs }),
    [
      {
        id: "way",
        name: "Income, the short way",
        service: "income",
        steps: [
          { do: "open", tab: 0, url },
          {
            do: "fill",
            tab: 0,
            url,
            rules: [
              {
                mark: {
                  label: "Applicant's name / விண்ணப்பதாரர் பெயர்",
                  section: "",
                  hint: "name",
                  type: "text",
                  nth: 0,
                },
                type: "text",
                key: "name",
                part: null,
                fixed: null,
              },
            ],
          },
        ],
      },
    ],
  );
  await panel.close();
  await app
    .getByRole("button", { name: /^Income Ce/ })
    .first()
    .click();
  await expect(app.getByText("Everything is ready")).toBeVisible({
    timeout: 40_000,
  });
  const opened = edge.waitForEvent("page");
  await app.getByRole("button", { name: "Fill the practice portal" }).click();
  const portal = await opened;
  await beside(edge, portal);
  await expect(portal.locator("[name=name]")).not.toHaveValue("", {
    timeout: 20_000,
  });
  await expect(portal.locator("[name=mobile]")).not.toHaveValue("");
});
