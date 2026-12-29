<div align="center">

# SevaiDesk AI

### One AI workbench for every CSC and e-Sevai counter

**A Tamil-first desk that takes a spoken request to a submitted application: questions, papers, files, portal fill and follow-up in one place.**

Built for the **Sarvam Year-End Hackathon 2026** (25–30 December, online) · by **Snega Sri Anbarasan**

[![Live demo](https://img.shields.io/badge/live%20demo-sevaidesk--ai.vercel.app-0F766E?style=flat-square&logo=vercel&logoColor=white)](https://sevaidesk-ai.vercel.app)
[![Sarvam Year-End Hackathon 2026](https://img.shields.io/badge/Sarvam%20Year--End%20Hackathon-2026-F59E0B?style=flat-square)](https://www.sarvam.ai/year-end-hackathon)
[![License: MIT](https://img.shields.io/badge/license-MIT-2F6FED?style=flat-square)](LICENSE)
[![Backend tests](https://img.shields.io/badge/backend%20tests-244%20passed-16A34A?style=flat-square)](#test-evidence)
[![Unit tests](https://img.shields.io/badge/unit%20tests-313%20passed-16A34A?style=flat-square)](#test-evidence)
[![Browser tests](https://img.shields.io/badge/browser%20checks-82%20passed-16A34A?style=flat-square)](#test-evidence)

![SevaiDesk AI home screen](docs/images/home.png)

</div>

---

## The problem

At an e-Sevai or Common Service Centre (CSC) counter, one operator serves dozens of applicants a day across certificates, pensions, PAN, voter ID, scholarships and more. Every service has its own document list, fee, photo size and file limit — and the rules change by state.

One conflicting birth date between Aadhaar and a certificate, or a photo 40 KB over the limit, means the customer makes a second trip. The operator's real knowledge lives in memory, official PDFs and WhatsApp forwards.

**SevaiDesk AI puts that whole counter in one workspace** — and keeps the operator in charge of every decision that matters.

> For e-Sevai, CSC and digital service counter **operators** — not a citizen-facing portal, and not a government website.

---

## What the operator gets

| Step | What SevaiDesk does |
| --- | --- |
| **Ask** | Type or speak in Tamil, English or a mix. The agent finds the service and opens it. |
| **Check** | Asks the one question that can stop or redirect the case first, then shows the document checklist, the fee and the steps — each rule with its official source link. |
| **Read** | Reads the customer's papers with Sarvam AI and shows a name, date or Aadhaar number that does not match. The operator decides which value to use. |
| **Prepare** | Crops, straightens, resizes and compresses photos, signatures and PDFs in the browser, measured against the portal's own limits. |
| **Apply** | The Chrome extension fills the portal form beside the operator, reads it back, and stops at the password, OTP, CAPTCHA, declaration and payment. Record the portal's own steps once and replay them for the next customer. |
| **Follow up** | Records the portal receipt, drafts the WhatsApp message, can place a call, and counts what the centre earned. |

**One application, first question to submission:** a spoken request → 2–3 questions → papers read and cross-checked → files fitted to size → form filled → operator submits → receipt saved → customer informed → earnings counted.

---

## Try it live

**▶ [https://sevaidesk-ai.vercel.app](https://sevaidesk-ai.vercel.app)**

> **Judge's test account** — email `guest@gmail.com`, password `Guestcheck@1`. Sign in with it and skip sign-up.
> The workspace starts empty on purpose: customers, settings and keys live in each browser, never on our server.
> **AI is off until a key is added** — paste your own Sarvam API key in **Settings** to turn on document reading and the agent.
> You can skip it: the ten practice applications, the checklists and the 18 file tools all work with AI off.

1. Open the link and sign in with the test account above, or create a free operator account. Tamil is the default; the language menu has English and eight more Indian languages.
2. Open **Fill forms**, download and unzip the extension. In Chrome or Edge go to `chrome://extensions` or `edge://extensions`, enable **Developer mode**, then **Load unpacked** the extracted `sevaidesk-extension` folder.
3. Choose **New PAN** → **Fill the practice portal**. Watch the extension fill fields and attach files. Type the practice CAPTCHA and tick the declaration yourself; the extension reads the form back before submitting and shows the practice receipt.
4. Optional: open **Settings → Sarvam AI** and paste a Sarvam API key to turn the agent and document reading on. Without a key the app still runs everything else, including the ten practice applications.
5. Try a file job without the extension: open **Agent**, attach an invented photo and say *"Resize this photo to 200 × 230 px and under 50 KB."* Or attach a PDF and say *"Split this PDF. Keep pages 2–3."*
6. **On a portal you use at the counter:** open the extension's side panel, press **Record**, do the routine once yourself (we did this with a New PAN application on the live e-Sevai portal), then tick the next customer and **Run** it.

The guided demo uses **invented customers, invented papers and invented practice portals** — nothing is submitted to a real government portal for you. On a real portal the operator is signed in, presses submit, and handles the CAPTCHA, OTP and payment.

---

## Screenshots

| | |
| --- | --- |
| ![Agent home](docs/images/home.png) **Agent home** — say what the customer needs, or pick a service | ![New PAN checklist](docs/images/agent.png) **Checklist beside the chat** — every item with its size limit and source |
| ![Extension filling a practice portal](docs/images/extension.png) **Extension filling the practice portal** — 27 of 30 boxes filled and checked, the rest handed to the operator | ![Practice receipt](docs/images/submitted.png) **Receipt to WhatsApp** — reference number saved, fee counted, message drafted |
| ![Earnings](docs/images/earnings.png) **Earnings** — what the centre kept, by day, month and service | |

---

## Features

### Applications and rules
- **50 services in 10 categories** — revenue certificates, exams and recruitment, welfare and pensions, education, identity, family, land and property, employment, business, agriculture.
- **21 services with a reviewed document checklist** taken from official pages (6 national, 15 Tamil Nadu). The rest open the official directory link for the operator's state.
- **Questions before checklists.** The question that can end an application comes first — for example, *"Does the applicant already have a PAN?"* — and can redirect the case to the right service.
- **Every rule carries its source** and the date it was checked. Rules come from reviewed files, never from the model's memory.
- **36 states and union territories** with an official portal link; a state's own rules never show for another state.

### Documents and AI reading
- Reads the first page of every paper added and compares them: **name, date of birth, father's name, address, income**.
- **Two independent vision models** read each page; where they disagree, **Sarvam Document AI** settles it. Exact numbers count only when both agree.
- Finds the page in a hard photo (tilted, shadowed, on cloth) and straightens it before reading.
- Flags a mismatch and asks the operator to choose. AI points out a difference; **only the operator clears it**.

### Files, photos and PDFs — 18 in-browser tools
- Resize a photo or signature to an exact size in KB and pixels; passport photo sheet; white background; straighten a scan.
- Compress, merge, split, reorder and rotate PDFs; PDF pages to JPG; rename many files; hide a number by drawing over it.
- Make an ID card, a bio-data, a formal letter, a QR code; print pictures on A4; age on a date.
- Everything is made **in the browser** and measured; the app shows the real output size and offers a ZIP.

### Portal filling — Chrome extension (Manifest V3)
- Fills the portal form in the browser side panel, attaches the prepared files, and reads the form back before submission.
- **Passwords, OTP, CAPTCHA, the declaration and payment are refused in code** (`extension/page.ts`) — no plan, job or model can do them. Nothing is pressed on a page that asks for money.
- **Record a routine once, replay it for the next customer.** Press **Record** on the portal, do the job once yourself, and the extension saves the steps as a job. Tick one or more customers and press **Run**; a job tied to a service starts itself after **Fill on the portal**.
- **Tested on the real e-Sevai portal with a New PAN application.** The routine was recorded on the live e-Sevai portal an operator actually uses, then replayed for another customer — so the record-and-run path has been exercised on a real government portal, not only the invented practice sites.
- Works with **AI off**: ten practice applications run end-to-end with the real extension.

### Record once, run for every customer

This is the part that turns a one-off job into a counter routine: **record the work once, then just add customers and press Run.**

1. Open the portal for one customer and press **Record** in the extension's side panel.
2. Do the work once yourself. The extension watches your own clicks, typing and dropdown choices and turns them into steps — *Open page · Fill 12 boxes · Press "Next" · Your turn: CAPTCHA*.
3. Press **Finish recording** and save the job. Each recorded box is mapped to a customer detail (name, date of birth, address, Aadhaar…), or marked **Always the same** for a value that never changes.
4. Next time, choose a customer — or tick several — and press **Run for N**. Every step replays with each customer's own details; **Ask before each step** keeps it stepwise when you want to check as you go.
5. Passwords, OTP, CAPTCHA, the declaration and payment stay in **Your turn**, and file uploads pause for you — the job never fills or presses them.

We recorded a New PAN application on the live e-Sevai portal this way and ran it for the next customer: add the customer, press Run, and the portal fills itself.

### Customers, money and follow-up
- A customer is saved automatically once the papers give a name with a mobile, date of birth or Aadhaar and no open difference.
- **Earnings** = shop charge − official fee, counted by day, month and service.
- A submitted application drafts the **WhatsApp message** in the app's language, with the reference number and the centre's contact; the operator sends it.
- **Calls to customers** after "approved", "sent back" or "submitted" through a Sarvam calling agent — the words never contain the customer's name, number or amount, and they say an AI is speaking. A countdown can stop a call that starts by itself.
- **Voice**: one Talk button — speak, the app answers aloud, listens again, and stops on **End**.
- **Letters** drafted in the chat, reviewed, then exported to PDF to print or download.

### Languages
Tamil (default), English, Hindi, Telugu, Kannada, Malayalam, Marathi, Bengali, Gujarati and Punjabi — **10 languages** across the whole interface.

---

## How Sarvam AI powers it

| Capability | Model / API | What it does here |
| --- | --- | --- |
| Agent planning | `sarvam-105b` | Chooses tools — open a service, ask a question, check a paper, make a file — in a loop capped at 5 model calls and 8 tool runs. |
| Writing | `sarvam-105b-conversations` | Drafts letters and closing words, without a thinking budget that can swallow the answer. |
| Vision, first reader | `deepseekv4.1-flash-1214` | Finds the page in a photo and reads it. |
| Vision, second reader | `glm5.3-flash` | A second model family reads the same page; numbers count only when both agree. |
| Document AI | Sarvam Document AI (extract) | An extra reading when the two vision results differ; extracts name, date of birth, father's name, address and income. |
| Field matching | `sarvam-prism` | Judges whether a form box matches a detail. Above 0.8 the box is filled without asking; below it, the operator is asked. |
| Speech to text | `saaras:v4` | Transcribes the operator's voice. |
| Dictation | `dictate-v1` | Same, tuned with counter vocabulary — *e-Sevai, TNeGA, patta, chitta, adangal*. |
| Text to speech | `bulbul:v4-flash` | Spoken replies and instructions, in Tamil and English. A more expressive voice is used for messages to customers when the key allows it. |
| Translate & Transliterate | Sarvam Translate / Transliterate | Builds the eight additional interface languages and suggests Tamil spellings for names — the operator confirms every spelling. |
| Calling agents | Sarvam Indus | Places the follow-up call to the customer after a decision. |

**Sarvam does the reading and the talking. The rules, the file sizes and the readiness checks run in code** — so a confident model cannot invent a requirement. When the planner answers a document-proof question without a source, the app retrieves the reviewed rule and asks it to answer from that. Every paid call goes through one module (`backend/sarvam.py`) and a cost ledger; an operator's key is used for that request only and never stored.

---

## Architecture

```mermaid
flowchart LR
    subgraph Browser["Operator's browser"]
        UI["React 19 app<br/>Agent · Customers · Earnings<br/>18 file tools"]
        EXT["Chrome MV3 extension<br/>side panel · fills forms"]
        VAULT[("Encrypted vault<br/>customers, saved forms, jobs")]
        UI --- VAULT
        EXT --- UI
    end

    subgraph Server["FastAPI on Vercel (bom1)"]
        API["24 API endpoints<br/>stateless · stores no customer data"]
        RULES["Reviewed rules<br/>50 services · 21 checklists"]
        API --- RULES
    end

    subgraph Sarvam["Sarvam AI"]
        LLM["sarvam-105b · conversations<br/>deepseekv4.1 · glm5.3<br/>Document AI · Prism"]
        VOICE["saaras:v4 · dictate<br/>bulbul:v4-flash"]
        CALL["Indus calling agent"]
    end

    SUPABASE[("Supabase<br/>operator accounts only")]

    UI -->|"HTTPS + operator's own key"| API
    EXT -->|"reads the open portal"| PORTAL["Government / practice portal"]
    API --> LLM
    API --> VOICE
    API --> CALL
    API --> SUPABASE
```

**Why it is built this way**

- **Stateless server.** The API keeps no customer records and logs no request text or keys. Papers, answers and the vault stay in the operator's browser tab.
- **AI can propose, code decides.** Document sizes, fees, eligibility notes and readiness checks are deterministic; the model never sets a requirement.
- **Nothing private reaches the model.** The planner gets document kinds, mismatch reasons and the names of missing details — never names, dates, numbers or file names from papers. A line with an OTP, password or CAPTCHA goes nowhere. Long numbers are masked before a sentence is sent.
- **One key per operator.** The hosted app runs AI only on the key an operator adds in Settings; the key passes through for one request and is not stored.

---

## Service coverage

| | |
| --- | --- |
| Services in the catalogue | **50**, in 10 categories |
| With a reviewed checklist from official pages | **21** (6 national, 15 Tamil Nadu) |
| States and union territories covered | **36** (29 with a checked official portal) |
| Rules retrieval set | **44** fixed questions, 43 answered correctly |
| Practice applications that run end-to-end | **10** (income, community, nativity, first graduate, old-age pension, new PAN, PAN correction, voter registration, PM-Kisan, Udyam) |

Every checklist item, fee and file limit links to the official page it was read from, with the date it was checked. Sources and limits per service are listed in **[docs/coverage.md](docs/coverage.md)**; regenerate with `python -m scripts.coverage`.

---

## Privacy and safety

SevaiDesk handles identity documents, so the guardrails are in the code, not only in the prompt.

- **No customer data on the server.** The API is stateless; accounts live in Supabase (operators only), and optional customer saving is encrypted on the operator's device.
- **Operator's hands on the last mile.** Passwords, OTP, CAPTCHA, the declaration and payment are refused by the extension's page script. Submit is pressed only after the operator filled every box that is theirs, or said "submit" — and never on a page that asks for money.
- **AI points, the operator decides.** A difference between papers stops nothing until the operator clears it. A Tamil name spelled by AI is marked `guessed` until confirmed.
- **Sources, not memory.** Requirements come only from `knowledge/services/*.json`, each with an official source. Where an official page is silent, the app says so.
- **Practice only.** The demo portals are invented and say so. The extension never fills a real portal for a practice case. The app is labelled "Not a government website."
- **Hardened by default.** Strict Content-Security-Policy, `nosniff`, no-referrer, HttpOnly session cookies, rate-limited sign-in, a request size cap, and a per-key AI budget that switches AI off when reached.
- **No imitation of official documents.** The app refuses to draw a card, certificate or seal that looks like the government's.

---

## Tech stack

| Layer | What it uses |
| --- | --- |
| Frontend | React 19, TypeScript 5.9, Vite 8, plain CSS with light and dark tokens |
| Backend | Python 3.12, FastAPI, Pydantic v2, httpx, pypdf, `sarvamai` SDK |
| AI | Sarvam AI — chat, vision, Document AI, speech to text, text to speech, translate |
| Auth | Supabase (publishable key only; HttpOnly cookies) |
| Extension | Chrome Manifest V3 side panel, service worker, content script |
| Files in the browser | pdf-lib, pdfjs-dist, fflate, qrcode-generator |
| Hosting | Vercel serverless (`bom1`, Mumbai) + Vercel static build |
| Testing | pytest, Vitest, Playwright (desktop and phone), ruff, pyright, eslint |

---

## Run it locally

**Requirements:** Python 3.12 and Node.js 22.12 or newer.

```bash
# from the repository root
python3.12 -m venv .venv
source .venv/bin/activate            # Windows: .venv\Scripts\activate
pip install -r requirements-dev.txt
npm --prefix frontend ci
npm --prefix frontend run build
python -m scripts.serve
```

Open <http://localhost:8200> and create a local operator account.

```bash
# checks
pytest -q backend/tests
npm --prefix frontend run lint
npm --prefix frontend test
npm --prefix frontend run test:e2e
python -m scripts.evaluate      # rules retrieval set
python -m scripts.coverage      # regenerate the coverage table
```

Optional settings live in `.env` — copy `.env.example`. A Sarvam key there serves this computer only; on the hosted app each operator adds their own key in Settings.

| Variable | Purpose |
| --- | --- |
| `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` | Online operator accounts. Empty means accounts exist only in the browser. |
| `SARVAM_API_KEY` | Development only. Never needed on the hosted app. |
| `AI_BUDGET_INR` | Estimated rupees a development key may spend before AI switches itself off (default ₹10). |
| `EXPRESSIVE_TTS_MODEL`, `EXPRESSIVE_TTS_SPEAKER_TA`, `EXPRESSIVE_TTS_SPEAKER_EN` | Optional newer voice for messages to customers. Empty means the usual voice. |

Hosted sign-in and Vercel deployment: **[docs/deploy.md](docs/deploy.md)**.

---

## Test evidence

Measured on **29 December 2026**, the release day, with providers mocked or a server without a key — so the suite costs nothing.

| Check | Result |
| --- | --- |
| Backend (pytest) | **244 passed** |
| Frontend unit (Vitest) | **313 passed** |
| Browser (Playwright, desktop 1440×900 and phone 390×844) | **82 passed**; 27 of the earlier run used the real extension in Edge |
| Ten practice applications, real extension, AI off | **All 10 reached a receipt** |
| Real e-Sevai portal, New PAN application — record a job, run it for another customer | Recorded on the live portal and replayed |
| Rule retrieval, 44 fixed questions | **43 correct** |
| Live Sarvam agent run (Tamil, invented text) | Opened New PAN, replied, reserved ≈ ₹0.37 |
| Type checks and lint | No errors |

The suite is not decoration: the browser tests found and fixed nine real form-filling faults — including a file name typed into an Aadhaar box, "Confirm" read as "firm", and a slow fill undoing an operator's choice. Full notes, costs and known misses: **[docs/testing.md](docs/testing.md)**.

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

SevaiDesk is an independent operator tool, built and tested with invented data. Being honest about the edge is part of the design:

- **Real-portal testing covers the record-and-run path, not a full matrix.** It was run on the live e-Sevai portal with a New PAN application; the automated end-to-end fill tests still run on the invented practice portals, so an unseen portal may need its own recording first.
- **No operator pilot yet** and no independent security review.
- Rule retrieval misses one of 44 questions (an ambiguous "PAN" that means PAN correction).
- The eight translated language lists have not been read by a native speaker, and speech was not tried with the real service in them.
- **No real customer call has been placed**; Google sign-in has not been tried for real; Aadhaar reading on a real card is untested.
- Next: more state rule sets, a pilot at one counter, a second reviewer for the translated strings, and portal adapters verified with operators.

---

## Built for the Sarvam Year-End Hackathon 2026

The idea came from my aunt's e-Sevai maiyam — the e-Sevai centre she runs. A conflicting birth date or an oversized photo there can mean a second trip for the customer. I took a New PAN application on the real e-Sevai portal and built SevaiDesk around that counter: catch the problem **while the customer is still standing there**.

| | |
| --- | --- |
| **Hackathon** | [Sarvam Year-End Hackathon](https://www.sarvam.ai/year-end-hackathon) · 25–30 December 2026 · online |
| **Live app** | https://sevaidesk-ai.vercel.app |
| **Repository** | https://github.com/snegasria3/SevaiDeskAI |
| **Demo script** | [docs/demo.md](docs/demo.md) — a two-minute recording sequence |
| **Coverage and sources** | [docs/coverage.md](docs/coverage.md) |
| **Deployment** | [docs/deploy.md](docs/deploy.md) |
| **Test evidence** | [docs/testing.md](docs/testing.md) |

**What makes it different:** it does not stop at an answer. It carries one real counter job end to end — spoken request, source-linked checklist, papers read and cross-checked, files fitted to size, portal filled, receipt saved, customer messaged, earnings counted — with the operator holding every decision that carries legal or financial weight.

---

<div align="center">

Made with care for the people behind India's service counters.

[MIT License](LICENSE) · © 2026 Snega Sri Anbarasan

</div>
