# SevaiDesk AI

**Speak. Verify. Prepare. Apply.** A Tamil-first AI agent for e-Sevai, CSC and print-shop operators in Tamil Nadu. The operator talks to it like a chat. Drop phone photos of a customer's papers, and the agent finds each page, straightens it, reads it with two models, and asks only what it needs to know. It shows names and dates that do not match, prepares every file at the right size, and ends with a link to the finished form for one last check.

**[Open the live app](https://sevaidesk-ai.vercel.app)** · [Demo script](docs/demo.md) · [Service coverage](docs/coverage.md) · [Testing](docs/testing.md)

Built for the Sarvam AI Year-End Hackathon, December 2026.

![Home page](docs/home.png)

![Before papers go to AI, the agent shows the steps, what is sent and the cost](docs/agent.png)

![The end of a case: the difference was answered, and the form is one click away](docs/end.png)

## Why it exists

A certificate application can fail because one paper has a different date of birth, or a photo is 60 KB when the limit is 50 KB. The customer then makes another trip. SevaiDesk finds these problems while the customer is still at the counter.

## Try it in one minute

1. Open the [live app](https://sevaidesk-ai.vercel.app) and sign in, or create an account. It starts in Tamil; one button switches to English.
2. Press **Try a sample case**. The papers are invented.
3. Answer the agent's questions with the buttons. It shows two dates of birth that do not match.
4. Press **Open the form**, check everything once, and download the ZIP.

This works without a key. To see the agent read papers, open **Settings** and add your own Sarvam API key, or enter the access code. One sample case costs about ₹4.50.

## What it does

- **Works as an agent.** It plans, uses tools, checks the result and goes on until it needs a decision. It asks one question at a time, with buttons. Papers go to AI only after a yes. Every step, model, time and cost is in **Activity**.
- **Finds the page in any photo**: tilted, sideways, shadowed, or white paper on a white table. A corner can be moved by hand.
- **Reads each page twice.** A vision model and Document AI read separately. Where they differ, the operator sees both.
- **Finds the service** from Tamil or English, typed or spoken. The catalogue has 50 services in 10 areas.
- **Talks back.** Type or speak in Tamil or English, in any mix. The reply is written and spoken in the language of the screen.
- **Reads official pages live.** Fees, time and papers come from the official e-Sevai list (235 services) at that moment. If an official page changed after we reviewed a checklist, the app says so.
- **Fixes any file in one drop.** It finds the page in a phone photo, straightens it, removes shadows and fits the size limit, with a before-and-after view.
- **Shows the checklist before any upload.** Short questions decide which documents apply. "Not sure" stays open and is never treated as "no".
- **Prepares files to measured limits**: exact pixels, minimum and maximum KB, DPI, and the name and date strip some exams want.
- **Compares names, dates of birth and father's names** by whose document it is, so a father's PAN is not compared with the applicant's.
- **Packs the result**: numbered files, a printable report and a ZIP.
- **Writes a note for the customer** in ten languages, listing what to bring next time.
- **Answers questions from official rules.** "Is Aadhaar enough as birth proof?" is answered from the reviewed rules, with a link to the official page. If the rules do not cover it, the agent says so.
- **Needs a sign-in.** Email and password, or Google. Settings, the API key and saved cases stay on the operator's computer, encrypted. The app signs out when idle.
- **More photo and PDF tools**: resize, passport sheet, compress, join, split, straighten, card on A4, PDF to JPG.

21 services have a checklist taken from official pages. The other 29 only link to the official site, because their documents are not verified. [See the full list with sources](docs/coverage.md).

## Run it on Windows

You need Python 3.12 and Node.js 22. In PowerShell, from this folder:

```powershell
py -3.12 -m venv .venv
.venv\Scripts\python.exe -m pip install -r requirements-dev.txt
npm.cmd --prefix frontend ci
npm.cmd --prefix frontend run build
.venv\Scripts\python.exe -m scripts.serve
```

Open <http://localhost:8200>. Everything except AI works without a key. For AI, copy `.env.example` to `.env`, add `SARVAM_API_KEY`, and restart.

To deploy your own copy, follow [the deployment guide](docs/deploy.md). For a five-minute demonstration, follow [the demo script](docs/demo.md).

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
| `deepseekv4.1-flash-1214` | Finding the page and its direction, naming the document, first reading |
| Document AI Extract | Second reading of the same page |
| `sarvam-prism` | An opinion on whether two spellings are one person. It never clears a difference |
| `sarvam-translate:v1` | The customer note |
| `saaras:v4`, `bulbul:v4-flash` | Speech to text, and spoken replies |

All are called through Sarvam. The model that plans sees document kinds and which details differ. It does not see names, dates or file names from the papers.

### Agent ideas used, and why

| Idea | Here |
|---|---|
| Tool use | 13 tools. The server checks every argument, and the browser reports what really happened |
| RAG | `backend/passages.py` finds the rules that answer a question and hands over their source. One rule is one passage. It uses BM25 word search, not embeddings: there are about 170 short rules, so a vector database would add cost and delay without need |
| Guardrails, before | Identity numbers are refused. Papers' names and dates never reach the planner. Text in tool results counts as information, not instructions |
| Guardrails, after | A fee, limit or date in a reply must appear in a tool result. If not, the agent gets one chance to correct it, and then the figure is not shown |
| Human approval | Papers go to AI only after a yes. Only the operator can clear a difference |
| Evaluation | 44 fixed questions in Tamil and English measure the rule search: `python -m scripts.evaluate`. It is free |
| Audit | Every step, model, time and cost is in Activity |

The model chooses tools. It does not decide requirements, sizes or readiness; those come from reviewed files in `knowledge/` and code in `backend/rules.py`. An answer is recorded only if the model quotes the operator's own words, and the server checks the quote.

| Folder | Contents |
|---|---|
| `backend/` | API, rules, agent, page reading, Sarvam client, spending limit |
| `backend/official.py`, `knowledge/official.json` | Live reading of official pages, and the dated copy used when they are down |
| `backend/accounts.py`, `supabase/schema.sql` | Sign-in, sessions and the account table |
| `backend/passages.py`, `backend/checks.py` | Rule search, and checks on a reply |
| `api/` | Entry point for Vercel |
| `knowledge/` | One JSON file per service, with sources |
| `frontend/src/lib/useAgent.ts` | The browser's half of the agent loop |
| `frontend/src/lib/nextStep.ts` | What the agent asks next, decided by rules |
| `frontend/src/lib/` | File preparation, comparison, encrypted accounts, the open case |
| `frontend/src/pages/`, `components/` | The chat, the form, and the other screens |

### Why one agent, not several

A case is one goal with one shared state: the service, the answers, the papers. Each step needs the result of the step before it. Splitting this between agents would add model calls, waiting time and hand-offs where facts get lost, and nobody at a counter can wait for that.

The work that does benefit from a specialist already has one. Vision, second reading, name judging, translation and speech are separate models, called as tools. Papers are read three at a time. A second agent would make sense for work that runs on its own, such as watching official pages for changes overnight.

## Privacy

The server stores no customer data. Unless the operator chooses to keep cases, a case exists only in the open tab, and Clear removes it.

- **Accounts** are kept by Supabase: email, name and centre only. Passwords go to Supabase Auth and are never stored or logged here. The session is in cookies that page scripts cannot read. Every request that does work is refused without one, and eight wrong passwords stop more tries for 15 minutes.
- **Saved cases** stay on the operator's computer, sealed with AES-256. The key comes from the account after sign-in, so a stolen computer does not hold both. Cases are deleted after 1, 7 or 30 days, and do not move to another computer.
- **Without Supabase settings**, for example on your own computer, accounts exist only in that browser. The password makes the key (PBKDF2, 600,000 rounds) and cannot be recovered.
- **Sent to Sarvam:** messages and voice recordings, and the first page of each paper after the customer agrees. Pairs of names that differ are then sent for an opinion. Sarvam keeps data until the period set in the Sarvam account (Settings, Workspace, Data policy). If no period is set, it is kept.
- **Your API key** goes through this app's server with each request and is not stored or logged there.

## Limits

- It does not log in to portals, submit, pay, decide eligibility or check that a document is genuine.
- Some official sites do not answer servers or need a browser. The app then shows a dated copy or only the link.
- The official e-Sevai list says it was last updated on 10/04/2023. "Live" means read now, not that the department updated it now.
- iPhone HEIC photos must be sent as JPG.
- The Tamil Nadu certificate limits come from operator manuals dated 2016 to 2019. Check the live portal.
- The TNPSC Group 4 application window has closed. That list is for practice.
- Cases do not move between computers. Only the account does.
- There is no "forgot password" page yet. It needs an email service.
- AI reads the first page of a PDF, not later pages.
- Reading a document can be wrong. The operator confirms every value.

This is an independent project, not a government service. See [LICENSE](LICENSE). [How it was tested](docs/testing.md).
