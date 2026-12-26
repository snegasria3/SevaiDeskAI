# SevaiDesk AI

A Tamil-first assistant for operators at Tamil Nadu e-Sevai centres. Start with a spoken request, review the supporting documents and save a draft that another visit can pick up. Operators can switch between Tamil and English.

**[Operator walkthrough](docs/demo.md) / [Test results](docs/testing.md) / [Government source registry](knowledge/sources.json)**

![Tamil service dashboard with an empty job history](docs/dashboard-ta.png)

## What to try

1. Create a sample customer and link a synthetic CAN. The internal customer reference stays separate.
2. Start an income certificate draft. Review proposed details, correct mismatches and check missing evidence.
3. Prepare photos and PDFs, then export the files with application data and a readiness report. Return later to resume the draft.
4. Preview a reviewed transfer in the Chrome extension on the [local training form](fixtures/browser-form.html).

This independent hackathon demo uses synthetic records only. The extension works on a local fixture. Government login, attachments, declarations, payment and submission remain manual.

## Setup

The offline demo needs no API key. Use Python 3.12 and Node.js 22.12+ (22.x).

```sh
git clone https://github.com/snegasria3/SevaiDeskAI.git
cd SevaiDeskAI
python -m venv .venv
```

Activate the environment:

```powershell
.\.venv\Scripts\Activate.ps1
```

On macOS or Linux, use `. .venv/bin/activate`.

```sh
pip install -r backend/requirements.txt
cd frontend
npm ci
cd ..
python -m scripts.provision_operator --username demo
python -m scripts.run_local
```

Open <http://127.0.0.1:8172/>, or <http://127.0.0.1:8172/#centre> for customer records.

## Service coverage

| Preparation workflow | Scope |
| --- | --- |
| Income certificate (REV-103) | Reviewed fields and supporting evidence |
| Old age pension (REV-201) | Public eligibility guidance and historical operator instructions |
| Full field patta transfer (REV-501) | Partial public form prompts |
| Employment registration (EMP-503) | Historical registration instructions |
| Duplicate SSLC | Worksheet and optional partial DGE B3 draft |
| TNPSC Group IV | Archived 07/2025 practice only |

Four additional services provide guidance only. Verify current requirements and fees on the official portal.

## Inside the project

| Directory | Contents |
| --- | --- |
| [frontend](frontend/) | React, TypeScript and Vite operator workspace |
| [backend](backend/) | FastAPI, encrypted local records, SQLite migrations, OpenCV and Pillow processing |
| [knowledge](knowledge/) | Service descriptions, source links and field definitions |
| [extension](extension/) and [fixtures](fixtures/) | Manifest V3 extension and synthetic training page |
| [scripts](scripts/) | Local launch, operator setup and verification tools |

With [optional provider access](docs/demo.md#optional-sarvam-ai), Saaras transcribes speech, Sarvam 105B proposes tool calls, Document AI extracts fields and Bulbul reads prompts aloud. The server validates proposed operations and keeps credentials out of the browser.

Read the [privacy and retention notes](docs/demo.md#architecture-and-privacy) before testing. Keep local keys, downloaded packages and records private.

[MIT License](LICENSE)
