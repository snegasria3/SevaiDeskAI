# SevaiDesk AI · சேவை டெஸ்க்

**A Tamil-first preparation assistant for Tamil Nadu e-Sevai service counters.**

A customer walks in asking for an income certificate. The operator has to remember what the form needs, collect papers, shrink photos to the size limit and type the same details again at the next visit. SevaiDesk does that preparation: it lists what is required, prepares the files, saves the work and picks up where it stopped. The operator checks everything and submits on the official portal.

Built for the Sarvam AI Year-End Hackathon · Track: **Stop Procrastinating**

> Independent project. It is not a government portal and submits nothing. Use made-up sample data only.

![Service dashboard in Tamil](docs/dashboard.png)

## What it does

| | |
|---|---|
| **Seven services** | Income, community, nativity, first graduate and legal heir certificates, TNPSC application, duplicate SSLC certificate |
| **Forms with sources** | Required fields and documents, each with the official document it came from |
| **File preparation** | Photo, signature and PDF sized to the published limits; blurred scans are flagged |
| **Customer records** | SevaiDesk ID, official CAN, search, duplicate warning |
| **Document vault** | Encrypted on the operator's computer, with consent, expiry, versions and deletion |
| **Second visit** | Saved details and checked documents are reused; unfinished applications resume |
| **Assistant** | Commands such as `continue pannu` or `என்ன ஆவணங்கள் விடுபட்டன?` |
| **Review and handoff** | Open-item list, printable worksheet, ZIP package, copy buttons for the official portal |

![What an application still needs](docs/readiness.png)

## Where Sarvam AI is used

| Product | Model | Job | Code |
|---|---|---|---|
| Sarvam 105B | `sarvam-105b` | Picks the service or tool through tool calling | [assistant_api.py](backend/app/assistant_api.py), [agent.py](backend/app/centre/agent.py) |
| Saaras | `saaras:v4` | Tamil speech to text | [assistant_api.py](backend/app/assistant_api.py) |
| Bulbul | `bulbul:v3` | Spoken Tamil prompt | [assistant_api.py](backend/app/assistant_api.py) |
| Document AI | `sarvam-vision-v1` | Reads names and dates from a document, only with consent | [vault.py](backend/app/centre/vault.py), [evidence_api.py](backend/app/evidence_api.py) |

The model only proposes a typed tool call. The server checks who is signed in, which centre and customer are open, and validates the arguments before anything runs. Requests containing numbers or contact details are never sent to the model.

**Tested so far:** one live Sarvam 105B tool call. The other Sarvam paths are covered by offline tests or not yet tested with the live API.

## Run it

You need **Python 3.12** and **Node.js 22.12 or newer (22.x)**. No Sarvam key is needed for this part.

**Windows (PowerShell)**

```powershell
git clone https://github.com/snegasria3/SevaiDeskAI.git
cd SevaiDeskAI
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r backend/requirements.txt
cd frontend
npm ci
cd ..
python -m scripts.provision_operator --username demo
python -m scripts.run_local
```

**macOS / Linux**

```sh
git clone https://github.com/snegasria3/SevaiDeskAI.git
cd SevaiDeskAI
python3.12 -m venv .venv
. .venv/bin/activate
pip install -r backend/requirements.txt
cd frontend && npm ci && cd ..
python -m scripts.provision_operator --username demo
python -m scripts.run_local
```

`provision_operator` asks you to choose a password (10 characters or more). Then open:

- <http://127.0.0.1:8172/> for quick one-time jobs
- <http://127.0.0.1:8172/#centre> for the centre workspace

### Turn on Sarvam AI

`run_local` always keeps paid calls off. To use them, copy `.env.example` to `.env` and set:

```ini
SARVAM_API_KEY=your-key
SARVAM_PROCESS_CALL_LIMIT=30
SARVAM_MAX_CALLS_PER_TURN=4
VAULT_ENABLED=true
LOCAL_UPLOADS=true
```

Then build and start:

```sh
cd frontend && npm run build && cd ..
python -m scripts.serve
```

The two limits cap how many calls the server can make. In Windows PowerShell, run the three commands on the first line one at a time.

## Try this in two minutes

1. Open `/#centre`, sign in and choose **Customers → New customer**.
2. Enter a made-up name, choose to keep documents, and tick both boxes.
3. Under **Documents**, add a sample file and mark it as checked.
4. Under **Overview**, start an **Income certificate** and use the saved file.
5. Sign out, sign in again, search the name and type `continue pannu`.

## How it is built

```text
React + TypeScript (Vite)
          │  same origin
FastAPI ──┼── knowledge/     sourced services and form definitions
          ├── file tools     Pillow, OpenCV, pypdf
          ├── vault          SQLAlchemy + SQLite, AES-256-GCM files
          └── Sarvam APIs    server side only
```

Passwords use Argon2id. Sessions are server-side with HttpOnly cookies and CSRF tokens. Every record belongs to one centre. The encryption key is kept outside the project, in `~/.sevaidesk/vault.key`; without it saved records cannot be read.

## Checks

```sh
pip install -r backend/requirements-dev.txt
python -m pytest -q
python -m ruff check backend scripts
cd frontend
npx playwright install chromium --only-shell
npm run lint
npm run typecheck
npm test
npm run build
npm run test:e2e
```

## Limits

- Revenue certificate fields come from 2017 operator manuals. The live portal may differ.
- Portals are filled by hand. The app never handles login, OTP, CAPTCHA, payment or submission.
- The [Chrome extension](extension) is a prototype that fills one sample name on a local practice form.
- Aadhaar numbers are refused.
- Not reviewed for DPDP or UIDAI compliance, and not ready for real customer data.

## Licence

[MIT](LICENSE). Icons by [Lucide](https://lucide.dev/license).
