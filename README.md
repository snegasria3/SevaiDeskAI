<div align="center">

# SevaiDesk AI

### A workbench for CSC and e-Sevai operators

**A Tamil-first desk for checking application requirements, reviewing documents, preparing files, filling portal forms and following up on receipts.**

Built for the **Sarvam Year-End Hackathon 2026** (25–30 December, online) · by **Snega Sri Anbarasan**

[![Live demo](https://img.shields.io/badge/live%20demo-sevaidesk--ai.vercel.app-0F766E?style=flat-square&logo=vercel&logoColor=white)](https://sevaidesk-ai.vercel.app)
[![Sarvam Year-End Hackathon 2026](https://img.shields.io/badge/Sarvam%20Year--End%20Hackathon-2026-F59E0B?style=flat-square)](https://www.sarvam.ai/year-end-hackathon)
[![License: MIT](https://img.shields.io/badge/license-MIT-2F6FED?style=flat-square)](LICENSE)
[![Backend tests](https://img.shields.io/badge/backend%20tests-246%20passed-16A34A?style=flat-square)](#test-evidence)
[![Unit tests](https://img.shields.io/badge/unit%20tests-314%20passed-16A34A?style=flat-square)](#test-evidence)
[![Browser practice checks](https://img.shields.io/badge/browser%20practice%20checks-11%20passed-16A34A?style=flat-square)](#test-evidence)

**Demo video** · [Watch the 2-minute demo](https://drive.google.com/file/d/1LzE7t4oAYaGjxGoUad4bXW1GBwcBQzjP/view?usp=drive_link)


![SevaiDesk AI home screen](docs/images/home1.png)
![SevaiDesk AI home screen](docs/images/home2.png)

</div>

---

## The problem

At an e-Sevai or Common Service Centre (CSC) counter, the same operator may handle certificates, pensions, PAN and voter registration. The documents, fees and upload limits can vary by service and state.

A conflicting date of birth or an oversized photo can send a customer back for another visit. The operator has to catch these issues while working across official pages, forms and files.

**SevaiDesk AI brings those checks into one workspace** so the operator can review the papers before opening the portal.

> An independent tool for e-Sevai, CSC and digital service counter **operators**.

---

## What the operator gets

| Step | What SevaiDesk does |
| --- | --- |
| **Ask** | Type a request or use **Talk** with a Sarvam key. Search can open a matching service for the operator's state. |
| **Check** | Asks the question that can stop or redirect the case first, then shows the reviewed checklist, any documented fee and the official sources. |
| **Read** | With **Read papers with AI** enabled and AI available, reads the first page of each supported attachment and flags discrepancies for the operator to resolve. |
| **Prepare** | Crops, straightens, resizes and compresses files in the browser. Shows the output size and checks documented limits where available. |
| **Apply** | The browser extension fills supported fields, attaches prepared files and reads the form back. The operator handles passwords, OTP, CAPTCHA, declarations and payment. |
| **Follow up** | Captures recognized receipt numbers, prepares a WhatsApp draft and records the amounts used to calculate earnings. Calls are optional and need separate setup. |

**One application, first question to submission** · request → service-specific questions → source-linked checklist → document and file review → portal form and operator checks → receipt and follow-up.

---

## Try it live

**▶ [https://sevaidesk-ai.vercel.app](https://sevaidesk-ai.vercel.app)**

> **Judge's test account** — email `guest@gmail.com`, password `Guestcheck@1`. Sign in with it and skip sign-up.
> Operator accounts are hosted. Workspace settings and any customer records you choose to keep belong to that browser.
> **AI is optional.** The ten practice applications, reviewed checklists and browser-based file tools are available without a Sarvam key.

1. Open the link and sign in with the test account above, or choose **Create an account**. The language menu includes Tamil, English and eight other Indian languages.
2. Open **Fill forms**, download and unzip the extension. In Chrome or Edge go to `chrome://extensions` or `edge://extensions`, enable **Developer mode**, then **Load unpacked** the extracted `sevaidesk-extension` folder.
3. Choose **New PAN** → **Fill the practice portal**. The extension fills fields and attaches the sample files. Enter the practice CAPTCHA and tick the declaration. The extension checks the form before submitting and shows the practice receipt.
4. To try AI, open **Settings → Sarvam AI**, enter your key and choose **Save key**. Enable **Read papers with AI** and try **Fill forms → More to try → Sample case** to compare invented papers with a conflicting date.
5. To try a file job, attach an invented photo in **Agent**, type *"Resize this photo to 200 × 230 px and under 50 KB"* and send it. For a PDF, type *"Split this PDF"* and specify the pages when prompted.
6. To try job recording, open **Shop licence, with sign-in and CAPTCHA** under **Fill forms → More to try**. Select an invented customer in the side panel, then use **Jobs** to record and replay the routine.

The guided demo uses **invented customers, papers and portals**. Its receipts are practice receipts.

---



## Features

### Applications and rules
- **50 services in 10 categories** — revenue certificates, exams and recruitment, welfare and pensions, education, identity, family, land and property, employment, business, agriculture.
- **21 reviewed checklists** from official sources (6 national and 15 Tamil Nadu). The workspace offers national and applicable state checklists and filters out closed application windows. The other 29 catalogue entries are directory references.
- **Questions before checklists.** A disqualifying answer can redirect the case. For example, having an existing PAN can send the operator to PAN correction instead of a new application.
- **Source-linked rules.** The app can also show text from official pages alongside a checklist. Updates to the reviewed rules require a separate review.
- **36 states and union territories** in the state selector, with a checked official portal link for 29 of them.

### Documents and AI reading
- Reads the **first page** of supported documents after they are sent, when AI is available and **Read papers with AI** is on. It can extract fields such as name, date of birth, father's name, address and income.
- Locates the page in an image and prepares a straightened version for two vision models. The app checks their readings against the first look and can ask **Sarvam Document AI** for another reading if there is still a disagreement.
- Cross-checks exact numbers from the vision readings and validates the Aadhaar check digit before using an extracted Aadhaar number.
- Flags differences **between documents** for the operator to resolve. The operator can turn off AI reading and review papers manually.

### Files, photos and PDFs — 18 in-browser tools
- Resize photos and signatures to target dimensions and file sizes, make passport photo sheets, whiten a plain background and straighten scans.
- Compress or split PDFs, merge and reorder or rotate pages, convert PDF pages to JPG, rename files, cover parts of an image and prepare several files under one size limit.
- Make a shop or school ID card, bio-data, a letter or a QR code. Print pictures on A4 or print both sides of a card. Calculate age on a selected date.
- File tools generate outputs **in the browser**. The application workspace shows measured sizes and can package prepared files into a ZIP. Optional AI features such as letter drafting use Sarvam when available.

### Portal filling — Chrome extension (Manifest V3)
- Fills supported fields and attaches prepared files in the portal tab. Its side panel shows the conversation and opens the detected fields on request.
- **Fill on the portal** starts filling the first real form in the selected tab. A saved job linked to that service can start from the same action.
- The operator handles passwords, OTP, CAPTCHA, declarations and payment. The extension reads filled fields back before continuing. Automatic submission after the operator's part uses a countdown that can be stopped. The operator can also say **Submit** once the required fields are complete.
- Ten practice applications work with **AI off**. Automated filling and replay are tested on the repo's invented portals.

### Record once, run for every customer

Save a routine for a form you fill repeatedly.

1. Open the portal and use **Jobs → Start recording here** in the extension's side panel.
2. Complete the routine once. The extension records supported navigation, field changes and button presses as steps.
3. Choose **Finish recording**. Map each saved field to a customer detail, or use **Always the same** for a fixed value that belongs to the form.
4. Select one or more customers and choose **Run for N**. Use **Ask before each step** to review each step as it replays.
5. Complete any **Your turn** steps yourself. Recorded jobs pause for protected fields, payments and manual uploads.

### Customers, money and follow-up
- When the operator enables local saving, a customer can be saved automatically once the papers give a name plus a mobile number, date of birth or Aadhaar and the relevant discrepancies have been cleared.
- **Customers** also holds the application register. Portal status updates are recognized on status pages when they can be tied to a known application number.
- **Earnings** shows the shop charge minus the official fee, grouped by day, month and service. The side panel asks for both amounts after submission.
- The operator can open the prepared **WhatsApp message** and send it, or place a missed call from their phone.
- With a configured **Sarvam calling agent**, submitted, approved or sent-back cases can trigger a call with a cancellable countdown. The spoken script identifies the voice as AI and excludes the customer's name, number and payment amount.
- **Talk** listens, replies aloud and listens again until **End**. Review letter drafts in chat and use **Prepare letter PDF** to print or download them.

### Languages
The interface offers **10 languages**. Tamil is the default, alongside English, Hindi, Telugu, Kannada, Malayalam, Marathi, Bengali, Gujarati and Punjabi. Tamil and English are written in the code, with eight translation files and an English fallback for missing translations.

---

## How Sarvam AI powers it

| Capability | Default model / API | What it does here |
| --- | --- | --- |
| Agent planning | `sarvam-105b` | Chooses tools for service lookup, rule retrieval, document review and file jobs. The main planning loop allows up to 5 model calls and 8 tool runs. |
| Writing | `sarvam-105b-conversations` | Drafts letters and supplies a closing reply when needed. |
| Vision, first reader | `deepseekv4.1-flash-1214` | Finds the page in a photo and reads it. |
| Vision, second reader | `glm5.3-flash` | Provides a second reading of the straightened page so the app can compare fields. |
| Document AI | Sarvam Document AI (extract) | Provides another reading when a discrepancy survives the first look and the two vision readings. |
| Field matching | `sarvam-prism` | Scores suggested matches between form labels and the names of available details. Low-confidence matches are left for operator review. |
| Speech to text | `saaras:v4` | Transcribes the operator's voice. |
| Dictation | `dictate-v1-2026-11-05` | Transcribes with hints for counter vocabulary such as *e-Sevai, TNeGA, patta, chitta* and *adangal*. |
| Text to speech | `bulbul:v4-flash` | Spoken replies and instructions, in Tamil and English. A more expressive voice is used for messages to customers when the key allows it. |
| Translate & Transliterate | Sarvam Translate / Transliterate | Generates the eight additional interface translation files and suggests Tamil spellings for the operator to confirm. |
| Calling agents | Sarvam Indus | Places optional follow-up calls using the operator's configured calling agent. |

**Sarvam handles language and document reading. Code evaluates readiness and measures files against reviewed rules.** Document-proof questions use `search_rules` for source-linked answers. Sarvam requests for chat, reading and speech are metered by `backend/sarvam.py` and its ledger. Optional Indus calls use `backend/calls.py` and separate credentials.

---

## Architecture

```mermaid
flowchart LR
    subgraph Browser["Operator's browser"]
        UI["React 19 app<br/>Agent · Customers · Earnings<br/>18 file tools"]
        EXT["Chrome MV3 extension<br/>side panel · fills forms"]
        VAULT[("Encrypted vault<br/>settings and optional customer records")]
        UI --- VAULT
        EXT --- UI
    end

    subgraph Server["FastAPI on Vercel (bom1)"]
        API["API<br/>processes requests · retains no customer records"]
        RULES["Reviewed rules<br/>50 services · 21 checklists"]
        API --- RULES
    end

    subgraph Sarvam["Sarvam AI"]
        LLM["sarvam-105b · conversations<br/>deepseekv4.1 · glm5.3<br/>Document AI · Prism"]
        VOICE["saaras:v4 · dictate<br/>bulbul:v4-flash"]
        CALL["Indus calling agent"]
    end

    SUPABASE[("Supabase<br/>operator accounts only")]

    UI -->|"HTTPS · operator key for AI"| API
    EXT -->|"reads the open portal"| PORTAL["Government / practice portal"]
    API --> LLM
    API --> VOICE
    API --> CALL
    API --> SUPABASE
```

**Why it is built this way**

- **Request processing.** The API retains no customer records and logs no request text or keys. When AI reading is enabled, document images pass through the API to Sarvam for analysis.
- **Reviewed rules in code.** Checklists, fee notes, eligibility questions and upload limits come from the reviewed knowledge files. The readiness checks use those files and the operator's answers.
- **Limited planner context.** The planner receives document kinds, mismatch reasons and missing field names. The app extracts supported personal details from typed messages before sending them to the planner and drops lines containing an OTP, password or CAPTCHA. Dedicated reading and name-review calls have their own inputs.
- **Operator-managed key.** The hosted app uses the Sarvam key added in Settings. The browser stores it encrypted and sends it with the applicable request.

---

## Service coverage

| | |
| --- | --- |
| Services in the catalogue | **50**, in 10 categories |
| With a reviewed checklist from official pages | **21** (6 national, 15 Tamil Nadu) |
| States and union territories in the selector | **36** (29 with a checked official portal link) |
| Rules retrieval set | **44 of 44** fixed cases passed |
| Practice applications that run end-to-end | **10** (income, community, nativity, first graduate, old-age pension, new PAN, PAN correction, voter registration, PM-Kisan, Udyam) |

Reviewed checklists link to official sources. Fees and upload limits are shown where documented. The per-service coverage and source dates are in **[docs/coverage.md](docs/coverage.md)**. Regenerate the report with `python -m scripts.coverage`.

---

## Privacy and safety

SevaiDesk handles identity documents. The app and extension enforce these rules in code.

- **Local customer storage.** Saved customer records are encrypted on the operator's device when local saving is enabled. The extension uses session storage for the current customer. Supabase holds operator accounts only.
- **AI reading is optional.** The first page of a supported attachment goes to Sarvam when a key is active and **Read papers with AI** is on. Turn that switch off to review papers locally.
- **Protected portal steps.** The page script refuses to fill passwords, OTP, CAPTCHA, declarations and payment fields. Submission requires the operator's part to be complete or an explicit submit command, with outstanding protected fields still checked. The extension blocks button presses on payment pages.
- **Operator review.** A discrepancy can block readiness under a service's matching rule. Only the operator can clear it. A Tamil name suggested by AI is marked `guessed` until confirmed.
- **Reviewed requirements.** `knowledge/services/*.json` is the source of truth. The app shows when a reviewed source leaves a question open.
- **Invented practice portals.** Practice cases can fill only the designated practice portals, and practice customers are excluded from the saved customer register and customer calls.
- **Web safeguards.** Content Security Policy, `nosniff`, no-referrer, HttpOnly session cookies for hosted sign-in, sign-in rate limits, request size limits and an AI spending ledger.
- **Independent card tools.** The card maker rejects requests to imitate government cards, certificates or seals.

---

## Tech stack

| Layer | What it uses |
| --- | --- |
| Frontend | React 19, TypeScript 5.9, Vite 8, plain CSS with light and dark tokens |
| Backend | Python 3.12, FastAPI, Pydantic v2, httpx, pypdf, `sarvamai` SDK |
| AI | Sarvam AI — chat, vision, Document AI, speech to text, text to speech, translate |
| Auth | Supabase with a publishable key and HttpOnly cookies for hosted sign-in. Local accounts in development without Supabase |
| Extension | Chrome Manifest V3 side panel, service worker, content script |
| Files in the browser | pdf-lib, pdfjs-dist, fflate, qrcode-generator |
| Hosting | Vercel serverless (`bom1`, Mumbai) + Vercel static build |
| Testing | pytest, Vitest, Playwright (desktop and phone), ruff, pyright, eslint |

---

## Run it locally

**Requirements** · Python 3.12 and Node.js 22.12 or newer.

```bash
# from the repository root
python3.12 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements-dev.txt
npm --prefix frontend ci
npm --prefix frontend run build
python -m scripts.serve
```

In Windows PowerShell, run `py -3.12 -m venv .venv` and `.\.venv\Scripts\Activate.ps1` for the first two commands. Open <http://localhost:8200> and create a local operator account if Supabase is unconfigured.

```bash
# checks
python -m pytest -q backend/tests
npm --prefix frontend run lint
npm --prefix frontend test
# Build the app and extension before browser tests.
npm --prefix frontend run test:e2e
python -m scripts.evaluate      # rules retrieval set
python -m scripts.coverage      # regenerate the coverage table
```

Copy `.env.example` to `.env` for optional local configuration. The browser tests use Edge on Windows and Playwright Chromium elsewhere. On a fresh non-Windows setup, run `npx playwright install chromium` from `frontend/` before running the browser suite.

| Variable | Purpose |
| --- | --- |
| `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` | Required for hosted operator accounts. Leave both empty to use accounts in the local browser during development. |
| `SARVAM_API_KEY` | Optional development key. Hosted operators add their own key in **Settings**. |
| `AI_BUDGET_INR` | Estimated rupees a development key may spend before AI switches itself off (default ₹10). |
| `EXPRESSIVE_TTS_MODEL`, `EXPRESSIVE_TTS_SPEAKER_TA`, `EXPRESSIVE_TTS_SPEAKER_EN` | Optional newer voice for messages to customers. Empty means the usual voice. |

See the setup guide for hosted sign-in and Vercel deployment. **[docs/deploy.md](docs/deploy.md)**.

---

## Test evidence

The release checks used mocked providers or a server without an AI key. The Sarvam smoke check was a separate run using invented text.

| Check | Result |
| --- | --- |
| Backend (pytest) | **246 passed** on the current checkout |
| Frontend unit (Vitest) | **314 passed** on the current checkout |
| Browser (Playwright, desktop 1440×900 and phone 390×844) | **82 passed** in the first broad release run. Previously failing paths passed in focused reruns, as recorded in the testing notes. |
| Practice applications and side panel (Playwright, desktop Edge, AI off) | **11 passed** on the current checkout. All 10 applications reached a practice receipt, and the browser's own side panel passed a separate fill check. |
| Recorded portal jobs | Recording and replay are covered on invented portals, including a shop licence job and a service-linked job. |
| Rule retrieval | **44 of 44** fixed cases passed on the current checkout |
| Live Sarvam agent run (Tamil, invented text) | Release smoke test opened New PAN and produced a reply. The ledger reserved an estimated ₹0.37. |
| Production build and frontend lint | Passed on the current checkout. The build included TypeScript checks and generated the extension ZIP. |

The browser checks cover field matching, portal redraws, extension reloads, operator-only fields and practice receipts. The testing notes record fixes, sample sizes and paid checks. **[docs/testing.md](docs/testing.md)**.

---

## Project structure

```
backend/          FastAPI app: agent, rules, catalogue, Sarvam client, vision,
                  accounts, calls, letters, reader, official, ledger, tests
frontend/src/     React app: pages, components, lib (rules, vault, files, i18n)
frontend/extension/   Chrome MV3 extension: page script, side panel, jobs, receipts
frontend/public/practice/   Invented practice portals (10 applications)
knowledge/        services/*.json (50), categories, states, official rows
docs/             coverage, deploy, testing, demo recording checklist, images
scripts/          coverage, evaluate, translate, refresh_official, serve
api/index.py      Vercel entry point
```

---

## Known limits and what's next

SevaiDesk is an independent operator tool. Its documented tests use invented cases and sample files.

- **Portal compatibility.** The documented end-to-end filling and recording evidence uses invented portals. Real layouts, uploads and receipt formats can vary.
- **Checklist depth.** Reviewed state-level rules currently cover Tamil Nadu. The fixed retrieval suite measures a defined set of questions and out-of-scope cases.
- **Language review.** The eight generated translations still need native-speaker review. Documented live speech checks cover Tamil and English.
- **Validation gaps.** The testing notes list real customer calls, Google sign-in, real identity documents, an operator pilot and an independent security review as work still to validate.
- **Next.** Add reviewed state rule sets, run an operator pilot and validate translated strings and portal adapters with operators.

---

## Built for the Sarvam Year-End Hackathon 2026

The idea came from the e-Sevai centre my aunt runs. A conflicting birth date or an oversized photo can mean a second trip for a customer. I built SevaiDesk to help the operator catch those issues while the customer is still at the counter.

| | |
| --- | --- |
| **Hackathon** | [Sarvam Year-End Hackathon](https://www.sarvam.ai/year-end-hackathon) · 25–30 December 2026 · online |
| **Live app** | https://sevaidesk-ai.vercel.app |
| **Repository** | https://github.com/snegasria3/SevaiDeskAI |
| **Demo script** | [docs/demo.md](docs/demo.md) — a two-minute recording sequence |
| **Coverage and sources** | [docs/coverage.md](docs/coverage.md) |
| **Deployment** | [docs/deploy.md](docs/deploy.md) |
| **Test evidence** | [docs/testing.md](docs/testing.md) |

**What makes it different** · A source-linked answer can lead directly to a checklist, a file job or a portal handoff in the same workspace. The operator reviews the documents, controls protected portal steps and decides how to contact the customer.

---

<div align="center">

Made with care for the people behind India's service counters.

[MIT License](LICENSE) · © 2026 Snega Sri Anbarasan

</div>
