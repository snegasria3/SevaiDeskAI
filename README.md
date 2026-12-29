# SevaiDesk AI

**Speak. Verify. Prepare. Apply.** A Tamil-first AI agent for the operators of e-Sevai centres, CSCs and print shops across India, in ten languages. The operator talks to it like a chat, for applications and for the small jobs of a shop: passport photo sheets, ID cards, letters, PDFs. For an application it first asks the two or three questions that decide everything, then shows the papers, cost and steps. Drop phone photos of the papers, and it finds each page, straightens it and reads it with two models. It shows names and dates that do not match, prepares every file at the right size, and ends with a link to the finished form for one last check. A browser extension then fills the portal's own form from those checked details, page after page, and waits for the operator at every password, OTP, CAPTCHA and declaration. Once those are done, it checks the form again and submits.

**[Open the live app](https://sevaidesk-ai.vercel.app)** · [Demo script](docs/demo.md) · [Service coverage](docs/coverage.md) · [Testing](docs/testing.md)

Built for the Sarvam AI Year-End Hackathon, December 2026. The idea comes from an aunt who runs an e-Sevai maiyam.

![A practice portal filled by the extension. The declaration and the CAPTCHA are left to the operator](docs/images/extension.png)

![After the submission the assistant asks what was paid and has a WhatsApp message ready](docs/images/submitted.png)

![Home page](docs/images/home.png)

![What a new PAN needs: which papers count as each proof, and the size of each file](docs/images/agent.png)

![Earnings: what was earned each day of the month, and by service](docs/images/earnings.png)

## Why it exists

A certificate application can fail because one paper has a different date of birth, or a photo is 60 KB when the limit is 50 KB. The customer then makes another trip. SevaiDesk finds these problems while the customer is still at the counter.

## Try it in one minute

1. Open the [live app](https://sevaidesk-ai.vercel.app) and sign in, or create an account. It starts in Tamil. The first page and the side menu have ten languages, and a light and a dark look.
2. Type "make an id card", add any photo, then type "Meena Ravi, teacher, Example School". The card is ready to print. No key is needed.
3. Open **Fill forms** and add the extension once, as described below. Then press one of the **10 practice applications**. The customer, the papers and the portal are invented.
4. Press **Fill the practice portal**. The extension fills every box and attaches the papers. You type the OTP or CAPTCHA and tick the declaration, and it submits.
5. The panel reads the number from the portal and asks what the customer paid. Type "200 paid, 107 fee". It then has a WhatsApp message ready.
6. Open **Earnings** in the app. The day and the month are counted. The application itself is under **Customers**.

**More to try**, below the ten, has a sample case with phone photos and two dates of birth that do not match. To see the agent read papers, open **Settings** and add your own Sarvam API key. One sample case costs about ₹6.

## A day at the counter

| When | What the operator does | What is kept |
|---|---|---|
| A customer comes | Says what they want in the chat: "பான் கார்டு புதுசா எடுக்கணும்" | Nothing yet |
| Papers | Adds photos of all papers at once and answers short questions | Once the papers give a name, the customer is saved under **Customers** by itself |
| The form | Presses **Fill on the portal**. The portal opens with the assistant beside it, which asks for what is missing. The operator does the OTP, CAPTCHA, declaration and payment | The number from the portal |
| Submitted | Says what the customer paid and what the official fee was: "200 paid, 107 fee". Sends the ready WhatsApp message, or gives a missed call | The money, for **Earnings** |
| Between customers | "8 passport photos", "print this Aadhaar front and back", "make this PDF 100 KB" | Nothing |
| The office decides | Opens the portal's status page beside the assistant, or types "Lakshmi's certificate is approved" | The new status. A message to come and collect, or to bring what is missing, is ready |
| The same customer again | "Lakshmi-க்கு வருமானச் சான்றிதழ்". The saved details are used, so nothing is typed twice | A new line for that customer |
| Evening | "What is pending?" shows what to submit, follow up or hand over. **Earnings** shows the day and the month | Nothing new |

Saving customers is not needed to fill a form. It helps when somebody comes back, for telling them the news, and for the earnings. It can be turned off in Settings.

## Fill a portal form

1. Open **Fill forms** in the app, download the extension and unzip it.
2. Open `edge://extensions` or `chrome://extensions`, turn on **Developer mode**, press **Load unpacked** and choose the unzipped `sevaidesk-extension` folder, not the `assets` folder inside it.
3. Press one of the ten practice applications, or add a customer under **Customers**.
4. Open a practice portal, press the SevaiDesk button in the browser bar, choose the customer, and press **Fill this form**.

From checked papers it is one press: **Fill on the portal** saves the customer, opens the real portal in a new tab, opens the assistant beside it, and fills the first form it finds. On a site you use for the first time, press **Allow** once in the panel. **Practice portal** opens our invented copy of the form instead. Invented customers can only look at the real portal, never fill it.

One sign-in covers both: the extension takes it from the app, so keep the app open in a tab.

## What it does

**Beside the portal**

- **Talks instead of showing a form.** The panel says what it filled and asks for what is missing, by voice or text. A button at the top opens the boxes for whoever wants to fill by hand.
- **Asks about the money and tells the customer.** After the submission it asks what was paid and what the official fee was. Then WhatsApp opens with the message ready, and the operator presses send.
- **Fills whole applications by itself.** It matches each box to a detail, fills it, reads it back, presses "Next" and goes on. It waits for a district list that loads late, splits dates over three lists, and attaches the photo and signature.
- **Fits each file to the portal.** It reads the limit written beside the upload ("20 KB to 50 KB, 200 x 230 px"), crops, resizes or converts a copy, and tries again if the portal names a different limit.
- **Works on a form it has never seen.** Words in Tamil and English are matched first. AI is asked only about unclear boxes, a second model checks each match, and both see the words on the form, never the customer's details. The operator confirms a doubtful one. A known form needs no AI.
- **Waits where a person is needed, then goes on.** Passwords, OTP, CAPTCHA, declarations and payment are refused in code (`frontend/extension/page.ts`). When the operator has done their part, it reads the whole form back, counts down four seconds and presses Submit. **Wait** stops it, and Settings can turn it off. If the portal says no, it shows why and waits. A page that asks for money is never pressed.
- **Records a job once and runs it for anyone**, or for several customers in a row. If the portal logs out, it starts again. If a button was renamed, the operator points at it and the job learns it. A job can belong to a service: **Fill on the portal** then opens the portal and runs that job by itself.
- **Talks while it works.** It asks for one missing detail at a time and writes the answer into the box. "Mobile is 9000000009" or "மாவட்டம் சேலம்" changes the form at once, without AI. Longer sentences go to AI, with long numbers replaced by marks such as #1. Speaking uses Sarvam speech recognition.
- **Takes orders by name**, typed or spoken: "Lakshmi-க்கு வருமானச் சான்றிதழ் நிரப்பு".
- **Keeps customers** encrypted on the operator's computer. They come from checked papers or are added by hand.

**At the counter**

- **Does the jobs of a shop inside the chat.** Say "make an id card", "8 passport photos", "hide the Aadhaar number" or "write a letter to the bank". It asks for the photo or the words, makes the file and offers print and download. These jobs run in the browser, free and without AI; only a letter draft uses AI. It never makes a card or certificate that looks like the government's.
- **Remembers the customer.** Once the papers give a name with a date of birth, mobile or Aadhaar, and no difference about it is open, the customer is saved or updated by itself. Every application has a line with its number, status, reminder and money.
- **Shows the earnings.** What customers paid, less the official fee, by day, month and service, with the number of applications. The month can be downloaded.
- **Calls the customer.** When an application is submitted, approved or sent back, an AI voice can phone the customer from the centre's number and say what to do next. The words hold no name, number or amount, and say that an AI is speaking. A countdown of ten seconds can be stopped. This needs the operator's own calling agent at Sarvam ([how to set it up](docs/deploy.md#part-5-calls-to-customers-optional)). Without it, the operator sends the ready WhatsApp message or gives a missed call from their own phone.
- **Notices the result.** The extension reads "approved" or "returned" from a portal's status page beside the application number, and says so in the chat.
- **One voice button.** Press **Talk** and keep your hands on the scanner. It listens, notices when you have finished, answers aloud and listens again.
- **Keeps the checklist in view.** Beside the talk stand the papers that are ready, what differs, and the next step.
- **Shows its work.** Each reply opens to the steps it took, the models, the time and the cost, and that record can be saved.
- **Knows what a paper is.** A full Aadhaar letter, a card or a PDF is named by what it shows, not by its file. The address, mobile number and date of birth on it are used, so nobody types them again.
- **Works as an agent.** It plans, uses tools, checks the result and goes on until it needs a decision. It asks one question at a time, with buttons. Papers are read as soon as they are added; Settings can turn that off.
- **Finds the page in any photo**: tilted, sideways, shadowed, or white paper on a white table. A corner can be moved by hand.
- **Understands both sides of a card**, in one photo or two. It keeps front and back and puts them on one page.
- **Reads each page three times.** The first look finds the page in the photo. Two models of different families then read the straight, enlarged page. Where they differ, the first look decides, and after that Document AI. If nothing settles it, the operator chooses. A mobile number, email, PAN or account number is used only when both models read the same.
- **Finds the service** from Tamil or English, typed or spoken. Only services with a checked list are offered, and only those of the operator's own state.
- **Speaks ten languages**: Tamil, English, Hindi, Telugu, Kannada, Malayalam, Marathi, Bengali, Gujarati and Punjabi. Type or speak in any mix. The reply is written and spoken in the language of the screen.
- **Reads official pages live, PDFs too.** Ask "how many days does it take?" or paste a link from an official site. The agent opens the page, follows the links that fit, reads PDFs with text in them, and answers with the source and today's date. For Tamil Nadu, fees, time and papers come from the official e-Sevai list (235 services) at that moment. If an official page changed after we reviewed a checklist, the app says so.
- **Fixes any file in one drop.** It finds the page in a phone photo, straightens it, removes shadows and fits the size limit, with a before-and-after view. A signature is freed of empty paper and never cut or stretched.
- **Asks first, then explains.** "Does the applicant already have a PAN?" comes before any list. If an official rule says that this is the wrong application, it says why and opens the right one. Then one card shows the papers that apply, the cost and the steps. The full notes list every accepted proof, the cost, the time, and what happens if papers differ, with links to the official pages. "Not sure" stays open and is never treated as "no".
- **Prepares files to measured limits**: exact pixels, minimum and maximum KB, DPI, and the name and date strip some exams want.
- **Compares names, dates of birth and father's names** by whose document it is, so a father's PAN is not compared with the applicant's. For each service it shows the reviewed official rule: which paper decides, or that the detail needs no proof. Where the official pages give no rule, it says so.
- **Asks for the rest once.** Mobile, address, community and other details that forms usually ask are collected in the app, and one paper can serve several proofs. The extension then fills the boxes and attaches each file.
- **Packs the result**: numbered files, a printable report and a ZIP.
- **Writes a note for the customer** in ten languages, listing what to bring next time.
- **Answers questions from official rules.** "Is Aadhaar enough as birth proof?" is answered from the reviewed rules, with a link to the official page. If the rules do not cover it, the agent says so.
- **Needs a sign-in.** Email and password, or Google. Settings, the API key and saved cases stay on the operator's computer, encrypted. The app signs out when idle.
- **Crops a portrait by the face.** Printed rulers, frames and size labels around a photo are left out. AI only points at the face; the picture itself is not changed.
- **18 photo and print tools**, by chat or from **Photo & PDF**: fix any file, resize, passport sheet, white background, pictures on A4, ID card maker, card front and back, hide a number, compress, join, split, straighten, PDF to JPG, rename many files, letter, bio-data, QR code for UPI or WhatsApp, and age on a date.

21 services have a checklist taken from official pages: 6 for all of India (new PAN, PAN correction, voter registration, PM-Kisan, Udyam, e-Shram) and 15 for Tamil Nadu. In other states the app offers the six and links to the state's portal. Nothing is guessed from Tamil Nadu's rules. [See the full list with sources](docs/coverage.md).

## Run it on Windows

You need Python 3.12 and Node.js 22. In PowerShell, from this folder:

```powershell
py -3.12 -m venv .venv
.venv\Scripts\python.exe -m pip install -r requirements-dev.txt
npm.cmd --prefix frontend ci
npm.cmd --prefix frontend run build
.venv\Scripts\python.exe -m scripts.serve
```

Open <http://localhost:8200>. Everything except AI works without a key. For AI, open **Settings** in the app and add your Sarvam API key.

To put it online with Supabase and Vercel, follow [the setup guide](docs/deploy.md). For a five-minute demonstration, follow [the demo script](docs/demo.md).

## How it works

```text
Browser                                   Server (keeps nothing)
  papers, crops, PDFs, ZIP                  agent loop, tools, checklist rules
  comparison of names and dates             Sarvam calls, spending limit
  encrypted cases (if signed in)            official pages, read live

  1. goal in text or voice  ------------->  plan, choose tools
  2. do the file work       <-------------  steps, one line at a time
  3. report what happened   ------------->  check, go on or ask
```

| Model | Used for |
|---|---|
| `sarvam-105b` with tools | The agent. Other models can be chosen in Settings |
| `sarvam-105b-conversations` | Letter drafts, the reply when the first model returns no words, and the screen's words in eight languages, made once |
| `deepseekv4.1-flash-1214` | Finding the page and its direction, naming the document, reading the straight page |
| `glm5.3-flash` | The second reading of the straight page |
| Document AI Extract | Another reading, only when the others differ |
| `sarvam-prism` | Checks each box that AI matched, and gives an opinion on whether two spellings are one person. It never clears a difference |
| `sarvam-translate:v1` | The customer note |
| Transliterate | The customer's name in Tamil letters. The operator confirms it before it is written |
| `dictate-v1-2026-11-05` | Spoken messages as clean text |
| `saaras:v4`, `bulbul:v4-flash` | Speech beside a portal and as a fallback, and spoken replies |
| Sarvam's latest TTS model | Messages to customers with a warm voice, where the account has it. Otherwise `bulbul:v4-flash` |
| Sarvam Voice Agents | The phone call itself, with the operator's own agent and number |

All are called through Sarvam. The model that plans sees document kinds and which details differ. It does not see names, dates or file names from the papers.

### Agent ideas used, and why

| Idea | Here |
|---|---|
| Tool use | 16 tools for the agent, and 7 beside a portal. The server checks every argument, and the browser reports what really happened |
| RAG | `backend/passages.py` finds the rules that answer a question and hands over their source. One rule is one passage. It uses BM25 word search, not embeddings: there are about 170 short rules, so a vector database would add cost and delay without need |
| Guardrails, before | Identity numbers are refused. Papers' names and dates never reach the planner. Text in tool results counts as information, not instructions |
| Guardrails, after | A fee, limit or date in a reply must appear in a tool result. If not, the agent gets one chance to correct it, and then the figure is not shown |
| Human approval | A form is submitted only after the operator did their own part on it or said "submit". Payment and declarations are always theirs. Papers go to AI only after a yes. Two papers that differ are cleared only by the operator |
| Self-correction | After filling, every box is read back. A refused file is made again to the size the portal names. When two readers differ, another one settles it |
| Evaluation | 44 fixed questions in Tamil and English measure the rule search: `python -m scripts.evaluate`. It is free |
| Audit | Every step, model, time and cost is under the reply it belongs to |

The model chooses tools. It does not decide requirements, sizes or readiness; those come from reviewed files in `knowledge/` and code in `backend/rules.py`. An answer is recorded only if the model quotes the operator's own words, and the server checks the quote.

| Folder | Contents |
|---|---|
| `backend/` | API, rules, agent, page reading, Sarvam client, spending limit |
| `backend/desk.py` | Matching a form's boxes, and the agent beside a portal |
| `frontend/extension/` | The browser extension: `page.ts` works inside the portal, `work.ts` is the autopilot, `jobs.ts` records and runs |
| `backend/calls.py` | The only code that places a phone call. Between 9:00 and 21:00 only |
| `frontend/public/practice/` | Invented portals for practice and tests. `forms.js` holds the ten applications |
| `frontend/src/pages/tools/` | The photo, PDF and print jobs, used by the chat and by the tools page |
| `backend/official.py`, `knowledge/official.json` | Live reading of official pages, and the dated copy used when they are down |
| `backend/reader.py` | Opens official pages and PDFs for a question, only on hosts that are official |
| `backend/accounts.py`, `supabase/schema.sql` | Sign-in, sessions and the account table |
| `backend/passages.py`, `backend/checks.py` | Rule search, and checks on a reply |
| `api/` | Entry point for Vercel |
| `knowledge/` | One JSON file per service, with sources, and `states.json` with the official portal of each state |
| `frontend/public/lang/`, `scripts/translate.py` | The words of the screen in eight languages, and the script that writes what is new |
| `frontend/src/lib/useAgent.ts` | The browser's half of the agent loop |
| `frontend/src/lib/nextStep.ts` | What the agent asks next, decided by rules |
| `frontend/src/lib/` | File preparation, comparison, encrypted accounts, the open case |
| `frontend/src/pages/`, `components/` | The chat, the form, and the other screens |

### Why one agent, not several

A case is one goal with one shared state: the service, the answers, the papers. Each step needs the result of the step before it. Splitting this between agents would add model calls, waiting time and hand-offs where facts get lost, and nobody at a counter can wait for that.

The work that does benefit from a specialist already has one. Vision, a second reading, name judging, translation and speech are separate models, called as tools. Papers are read three at a time. A second agent would make sense for work that runs on its own, such as watching official pages for changes overnight.

## Privacy

The server stores no customer data. Customers and applications are saved only on the operator's computer, and only if the operator chose to keep them. **Delete** removes an unsent application; its customer stays until deleted.

- **Accounts** are kept by Supabase: email, name, and the centre's name, phone number and state only. Passwords go to Supabase Auth and are never stored or logged here. The session is in cookies that page scripts cannot read. Every request that does work is refused without one, and eight wrong passwords stop more tries for 15 minutes.
- **Saved cases** stay on the operator's computer, sealed with AES-256. The key comes from the account after sign-in, so a stolen computer does not hold both. Cases are deleted after 1, 7 or 30 days, and do not move to another computer.
- **Customers** are kept the same way until the operator deletes them. The extension holds a copy in memory only; signing out or closing the browser empties it. Forms and jobs it learns hold the names of boxes, not what was written.
- **Without Supabase settings**, for example on your own computer, accounts exist only in that browser. The password makes the key (PBKDF2, 600,000 rounds) and cannot be recovered.
- **Sent to Sarvam:** messages and voice recordings, and the first page of each paper that is added while **Read papers with AI** is on in Settings. The app does not ask each time, so tell your customers. Turn it off and papers stay on the computer. Pairs of names that differ are then sent for an opinion. Sarvam keeps data until the period set in the Sarvam account (Settings, Workspace, Data policy). If no period is set, it is kept.
- **Calls:** the customer's mobile number and the message go to Sarvam's calling service through this app's server, which keeps neither. Call only customers who agreed to be called.
- **Your API key** goes through this app's server with each request and is not stored or logged there. The hosted app has no key of its own.

## Limits

- It does not do literally everything that is asked. It has the jobs listed here; for others it says so. It opens official sites only, not the whole web, and it never makes government cards.
- It does not type passwords, pass a CAPTCHA, tick a declaration, pay, decide eligibility or check that a document is genuine. The operator does.
- It submits after your part, so look at the form before you type the CAPTCHA. Some offices may not allow this; turn it off in the panel's settings.
- Sarvam Cowork and Content Studio are not part of this app, because they are websites without an API. No real phone call has been made in our tests: that needs a rented number and identity papers (KYC) from the centre.
- It learns of an approval only when the operator opens the portal's status page beside the assistant, or says so. It does not sign in to portals to look.
- With an Aadhaar, birth certificate or similar paper, "Indian citizen" is chosen on a form. An Aadhaar is not legal proof of citizenship, so look at that box before the declaration.
- It has document lists for only six services outside Tamil Nadu. For 7 states and union territories we found no portal that we could check, and it says so.
- Eight of the ten languages were translated by a model, and no native speaker has read them yet. Corrections go into `frontend/public/lang`.
- A Sarvam API key cannot ring a phone. WhatsApp opens with the text ready, but the operator presses send, and a missed call goes out from the operator's own phone.
- Form filling was tested only on our own practice portals. A real portal may be built differently, change, or block extensions. Try each one with care, and check its rules on such tools.
- The extension is loaded from a folder. It is not in the Chrome Web Store. It needs a computer with Edge or Chrome.
- Customers do not sync between computers or with Google Sheets.
- Some official sites do not answer servers, or draw their words only in a browser: Passport Seva, FSSAI and myAadhaar among them. Scanned PDFs have no text to read either. The app then shows a dated copy or only the link, and says so.
- The official e-Sevai list says it was last updated on 10/04/2023. "Live" means read now, not that the department updated it now.
- iPhone HEIC photos must be sent as JPG.
- The Tamil Nadu certificate limits come from operator manuals dated 2016 to 2019. Check the live portal.
- The TNPSC Group 4 application window has closed. That list is for practice.
- Cases do not move between computers. Only the account does.
- There is no "forgot password" page yet. It needs an email service.
- AI reads the first page of a PDF, not later pages.
- Reading a document can be wrong. The operator confirms every value.

This is an independent project, not a government service. See [LICENSE](LICENSE). [How it was tested](docs/testing.md).
