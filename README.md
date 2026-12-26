# SevaiDesk AI

**Speak. Verify. Prepare. Apply.** A Tamil-first assistant for e-Sevai, CSC and print-shop operators in Tamil Nadu. It shows which documents an application needs, finds names and dates that do not match, and produces files in the right size. The operator then applies on the official site.

**[Open the live app](https://sevaidesk-ai.vercel.app)** · [Demo script](docs/demo.md) · [Service coverage](docs/coverage.md) · [Testing](docs/testing.md)

Built for the Sarvam AI Year-End Hackathon, December 2026.

![Home page in Tamil](docs/home.png)

![A dark, tilted phone photo turned into a straight, bright page](docs/fix.png)

## Why it exists

A certificate application can fail because one paper has a different date of birth, or a photo is 60 KB when the limit is 50 KB. The customer then makes another trip. SevaiDesk finds these problems while the customer is still at the counter.

## Try it in one minute

1. Open the [live app](https://sevaidesk-ai.vercel.app). It starts in Tamil; the button at the top right switches to English.
2. Type `வருமான சான்றிதழ்` or `income certificate` and answer the questions.
3. In **Documents**, choose **Try with sample papers**. They are invented.
4. In **Review**, see the two dates of birth that do not match. Correct one, then download the ZIP.

These steps work without an account or a key. The assistant, voice and document reading use Sarvam, and need an access code on the live app so that credits are protected.

## What it does

- **Finds the service** from Tamil or English, typed or spoken. The catalogue has 50 services in 10 areas.
- **Talks back.** Type or speak in Tamil or English, in any mix. The reply is written and spoken in the language of the screen.
- **Reads official pages live.** Fees, time and papers come from the official e-Sevai list (235 services) at that moment. If an official page changed after we reviewed a checklist, the app says so.
- **Fixes any file in one drop.** It finds the page in a phone photo, straightens it, removes shadows and fits the size limit, with a before-and-after view.
- **Shows the checklist before any upload.** Short questions decide which documents apply. "Not sure" stays open and is never treated as "no".
- **Prepares files to measured limits**: exact pixels, minimum and maximum KB, DPI, and the name and date strip some exams want.
- **Compares names, dates of birth and father's names** by whose document it is, so a father's PAN is not compared with the applicant's.
- **Packs the result**: numbered files, a printable report and a ZIP.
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
Browser tab                              Server (stateless)
files, answers, crops, PDFs, ZIP   --->  checklist rules, search
measured sizes only                      Sarvam calls, spending limit
                                         official pages, read live
```

| Sarvam service | Used for |
|---|---|
| `sarvam-105b` with tools | The assistant: finds and opens services, records stated answers, prepares files, checks what is left |
| `saaras:v4` | Tamil and mixed-language speech to text |
| `bulbul:v4-flash` | Speaking replies and the missing-document list |
| Document AI Extract | Reading name and date from a scan, only after the customer agrees |

The model chooses tools. It does not decide requirements, sizes or readiness; those come from reviewed files in `knowledge/` and code in `backend/rules.py`. An answer is recorded only if the model quotes the operator's own words, and the server checks the quote.

| Folder | Contents |
|---|---|
| `backend/` | API, rules, assistant, Sarvam client, spending limit |
| `backend/official.py`, `knowledge/official.json` | Live reading of official pages, and the dated copy used when they are down |
| `api/` | Entry point for Vercel |
| `knowledge/` | One JSON file per service, with sources |
| `frontend/src/lib/` | File preparation, comparison and workspace state |
| `frontend/src/pages/`, `components/` | Screens |

## Privacy

Customer files stay in the browser tab. There is no login, database or saved history, and Clear removes everything in the tab. Three things leave it: text sent to the assistant, voice recordings, and a page the operator chooses to read with Document AI. Those go to Sarvam. Sarvam keeps documents for 45 days by default, and clearing the tab does not delete that copy.

## Limits

- It does not log in, submit, pay, decide eligibility or check that a document is genuine.
- Some official sites do not answer servers or need a browser. The app then shows a dated copy or only the link.
- The official e-Sevai list says it was last updated on 10/04/2023. "Live" means read now, not that the department updated it now.
- iPhone HEIC photos must be sent as JPG.
- The Tamil Nadu certificate limits come from operator manuals dated 2016 to 2019. Check the live portal.
- The TNPSC Group 4 application window has closed. That list is for practice.
- Reading a document can be wrong. The operator confirms every value.

This is an independent project, not a government service. See [LICENSE](LICENSE). [How it was tested](docs/testing.md). [Documents needed for more testing](docs/test-documents.md).
