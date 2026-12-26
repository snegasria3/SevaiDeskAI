# SevaiDesk AI

A Tamil-first preparation assistant for Tamil Nadu e-Sevai service counters, built with Sarvam AI (Sarvam 105B, Saaras, Bulbul and Document AI). It lists what each application needs, prepares photos and documents, keeps sample customer records and resumes unfinished work. The operator submits on the official portal; this is not a government site.

## Setup

Requires Python 3.12 and Node.js 22.12+ (22.x).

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

### Sarvam AI

Only with an authorized request budget, create a local `.env` if missing. Never overwrite an existing one. The following is an example cap for a separately authorized session. A process restart resets it.

```ini
SARVAM_API_KEY=your-key
SARVAM_PROCESS_CALL_LIMIT=30
SARVAM_MAX_CALLS_PER_TURN=4
VAULT_ENABLED=true
LOCAL_UPLOADS=true
```

Then, instead of `run_local`:

```sh
cd frontend
npm run build
cd ..
python -m scripts.serve
```

## Local two-visit demo

Use fabricated data throughout. The offline launcher disables all provider calls. Centre records persist on this computer. Quick jobs are temporary. Neither mode submits to government systems.

1. Sign in at [Centre](http://127.0.0.1:8172/#centre). Create **Sample Kavin** with a synthetic CAN, choose retention and record consent. CAN association is manual. See the [e-Sevai FAQ](https://www.tnesevai.tn.gov.in/citizen/Pages/FAQ.aspx).
2. Upload synthetic evidence under Documents, check it and choose Mark as checked. For simple PDFs, choose page ranges in output order. The download is a separate unencrypted copy. Never mix customers. With separate AI consent and an authorized budget, Read with Sarvam proposes fields for review. Offline, enter values by hand.
3. Start REV-103, select eligible saved evidence, edit and save. Review blockers before downloading the worksheet ZIP. Sign out and return. Search by the internal SD reference, then enter `continue pannu`. Use `history` to reopen an earlier draft.
4. Start a separate TNPSC application. The [Group IV 07/2025 notice](https://www.tnpsc.gov.in/Document/english/Grp%20IV%20English.pdf) is archived. Practice only. Confirm the actual photo date and inspect the generated image. Other notifications need separate verification. The DGE workspace has a separate optional paper template described below.
5. For the training handoff, run `python -m scripts.fixture` in a second project terminal. Load the `extension` folder unpacked through Chrome developer mode. On a saved income or TNPSC application for Sample Kavin, review the name, expand Chrome training transfer, paste the extension ID, pair and send. Open the linked training form, then the toolbar popup. Scan, check the one mapping and apply. Close or sign out to clear it. The fixture is loopback-only. No government host is enabled. Never automate authentication, OTP, CAPTCHA, declarations, payment or submission.

## DGE paper option

The [DGE services directory](https://www.dge.tn.gov.in/) lists a [five-page B3 scan](https://www.dge.tn.gov.in/docs/services/Duplicate_Certificate_form_for_sslc.pdf). To install this optional template from the root in PowerShell, use the following commands. The runtime checks the exact reviewed edition by SHA-256. A missing or changed PDF gives worksheet-only output.

```powershell
New-Item -ItemType Directory -Path artifacts -Force
Invoke-WebRequest -UseBasicParsing -Uri https://www.dge.tn.gov.in/docs/services/Duplicate_Certificate_form_for_sslc.pdf -OutFile artifacts/dge-b3-check.pdf
```

Choose Duplicate Certificate and SSLC. Check all entries and download the ZIP. The partial B3 draft can place the English name, mobile, short month and year, and register number on page one. Check the manifest for omissions and verify the correct application route with DGE. All signatures, declarations and official sections remain manual. The template is kept out of Git.

## Architecture and privacy

Vite builds a React client served with FastAPI by one worker. Form sources are in `knowledge/forms`. Rules are preparation aids, including historical manuals. Verify current requirements and fees directly. Operator sessions, CSRF checks, centre isolation, encrypted record fields and encrypted files live under `backend/app/centre`. Alembic revision 0001_centre handles SQLite setup. Keep the data folder and vault key separately protected. Identifiers, timestamps, document types and status metadata are readable. Temporary files expire after at most 24 hours. Purging runs on access. Withdrawal removes linked files, prepared copies and proposed fields. Confirmed facts and saved drafts can persist until separately removed. Owner erasure excludes external backups, downloaded copies and provider storage.

Use synthetic data only. [Sarvam Document AI retention](https://docs.sarvam.ai/doc-ai/resources/data-retention) defaults to 45 days. External processing requires separate approval. Avoid identifiers in commands or speech. The prior live smoke covered one 105B tool call. Speech, extraction and centre routing are offline-tested or unverified live. This build has no public deployment or approval for personal records.

## Verification

Run with the project environment active. Install test dependencies with `python -m pip install -r backend/requirements-dev.txt` and run `npx playwright install chromium` inside frontend. Browser tests use a disposable vault, disabled AI and ports 8173 and 4174.

```sh
python -m pip check
python -m ruff check backend scripts
python -m ruff format --check backend scripts
python -m scripts.check_kb
python -m pytest -q
node --test extension/tests/contract.test.mjs
npm --prefix frontend run lint
npm --prefix frontend run typecheck
npm --prefix frontend test
npm --prefix frontend run build
npm --prefix frontend run test:e2e
```
