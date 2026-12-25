# SevaiDesk AI status

## 25 December 2026 · Authenticated setup check passed

**Current milestone** — Setup passed. REV-103 synthetic intake, document review and draft export verified. Web spending stays at zero. The four development days are Dec 26–29. See [the detailed plan](.agents/skills/sevaidesk-build/references/BUILD_PLAN.md).

### Setup recheck

- Began with a clean main branch at c7b3f35. Rechecked Python 3.12.16, Node 22.24.0, SQLite 3.55.0, Pillow 13.0.0 and OpenCV 5.1.0. `python -m pip check` passed. No key detected in process, user or machine settings. Created an ignored .env from the template because none existed.
- Reviewed Sarvam model, v2 chat, speech, document and retention documentation again. Confirmed TNeGA and Salem agree on REV-103. Added a separate one-request mode and validated all 13 offline CLI and provider tests after correcting message order.
- Setup rerun passed 26 pytest tests, three Vitest tests and two Chromium tests. Launcher, lint, type checks, skill validation, dependency checks and production build passed. The root plan matches the skill reference byte for byte. The TNeGA manual download timed out and the linked DGE form returned 404. Use the public TNeGA FAQ and service list for a review checklist only.
- The user configured a local key and approved one inference. This approval has been used. Do not repeat live tests or enable further billable calls without fresh authorization.

### Implemented

- Migrated the supplied project skill and its five reference files into .agents/skills/sevaidesk-build. Preserved explicit invocation, added AGENTS.md and removed obsolete platform-specific instructions. No existing application, Git history, remote or configuration was present. Initialized local main. No publication, deployment, hackathon updates or points claimed.
- Python 3.12.16, Node 22.24.0, system npm, Playwright Chromium shell and two pinned Python requirement files plus npm lock. Installation is workspace-local. Python 3.14 and Node 24 system defaults were left intact. Project runtime includes FastAPI 0.168.4, Pydantic 2.14.4, sarvamai 0.1.52, React 19.3.1, TypeScript 5.9.3 and Vite 8.4.6. A CI workflow is present and has not run remotely.
- Synthetic-only Tamil/English dashboard, source links, consent, isolated in-memory job creation/list/read/delete, owner cookies, origin checks, expiry, caps and versioned deletion. No documents, personal values or conversation histories collected. Expired server sessions are removed on subsequent job access. One process only.
- Run `.\.venv\Scripts\python.exe -m scripts.serve` and visit http://127.0.0.1:8172/ after startup. Port 8000 was occupied by a different service during verification. Left that process alone. The app launcher and Vite proxy now use 8172. Browser tests use 8173. Test servers were stopped.

### Original bootstrap verification

Commands below ran from the root with project Python and Node on PATH, except the npm checks run from frontend. All checks listed here exited 0 unless noted.

| Command | Observed result |
| --- | --- |
| `python "$HOME/.codex/skills/.system/skill-creator/scripts/quick_validate.py" .agents/skills/sevaidesk-build` | Valid skill, all five references present |
| `uv pip sync backend/requirements.txt backend/requirements-dev.txt` and `uv pip check` | Compatible |
| `python -m pip install -r backend/requirements.txt -r backend/requirements-dev.txt` and `python -m pip check` in fresh venv | No broken requirements |
| `npm.cmd ci` and `npm.cmd run build` in isolated copy | 247 packages installed, npm reported 0 vulnerabilities. All four dist files byte-identical. No test key, SARVAM_API_KEY or api-subscription-key found in dist |
| `python -m ruff format --check backend scripts` and `python -m ruff check backend scripts` | 12 formatted files, lint clean |
| `.\frontend\node_modules\.bin\pyright.cmd` | Zero errors and warnings |
| `python -m scripts.check_kb` | Six link-only services, no active rules |
| `python -m pytest -q --tb=short` | 22 passed, no skips. Isolated install also passed the 19 tests present before adding three settings and CLI tests |
| `npm.cmd run format`, `npm.cmd run lint`, `npm.cmd run typecheck`, `npm.cmd test`, `npm.cmd run build` | Formatting, ESLint, TypeScript and Vite passed. Three Vitest tests passed |
| `python -m scripts.serve` | Root HTML, health and consented synthetic job creation passed on 8172 |
| `npm.cmd run test:e2e` | Two Playwright Chromium tests passed. 1366×768 and 360×768, Tamil screenshots inspected, keyboard language switch, official links, consent, two jobs, reload, separate session and deletion |

### Live Sarvam evidence

- Public unauthenticated GET https://api.sarvam.ai/v2/models returned HTTP 200 and listed sarvam-105b. This catalogue request verified metadata only.
- `python -m scripts.smoke_sarvam --once --live` exited 0 at 2026-12-25 16:30:39 UTC. One authenticated sarvam-105b completion, 224 tokens, request ID 20261225_def7bb8a-39d1-4689-b637-ae7fd5a39dd5. A synthetic Tamil request led to a validated lookup_service call for REV-103 and local catalogue lookup. Redacted evidence in ignored artifacts/sarvam-once.json. No follow-up inference or retry.
- Four-request `--chat` flow tested offline only. Document AI Extract/Parse, Saaras, Bulbul and optional products remain unverified.

### Sources and open work

Read the official Sarvam quickstart, agent skills, model overview, 105B and chat v2 docs. [Source registry](knowledge/sources.json) records public pages checked and pending links. TNeGA and Salem confirm REV-103. Row 64 needs conditional evidence checks. REV-104 labels differ across sources. TNPSC has no selected cycle yet. DGE services lists a duplicate SSLC form, but the main DGE site could not be opened by the research tool. Form currency, permissions and field mapping are unverified.

At the initial setup checkpoint only the synthetic catalogue and intake were present. See the later verification entries for current coverage. No live portal access or compatibility claims. Deployment and public repository require user authorization. No macOS/Linux execution, real operator testing or release audit yet.

### Setup issues resolved

Windows blocked the initial uv launcher and mypy module. Used standard Python venv and Pyright. The local npm 10 resolver failed, so the successful install used system npm with Node 22. The first sandboxed async pytest run stalled and was stopped. Ordinary Windows execution passed. Fixed demo flag parsing, initial dialog closing, SDK typing and the local port collision.

### Document studio and local launch verification

Concurrent changes detected in the workspace. Preserve current provider and intake work. The separate synthetic processing slice uses backend/app/studio.py, backend/app/studio_api.py, frontend/src/Studio.tsx and the /api/jobs/{job_id}/studio namespace. It is attached to the REV-103 job view. The demo runs with web spending disabled. Recovered the public 2017 TNeGA REV-103 manual via HTTP 200. Its family-income section on PDF page 13 and upload instructions on page 14 are historical guidance. Current applicability remains unverified. DGE form URL returned HTTP 404. The archived TNPSC Group IV 07/2025 PDF was accessible.

- The reported link failed because no server was listening on 8172. Started the app on loopback, including the current checklist and studio routes. The earlier setup-only process was replaced and its temporary jobs expired. Confirmed HTTP 200 on / and /api/health. Port 8000 was untouched.
- VS Code task in .vscode/tasks.json runs `.\.venv\Scripts\python.exe -m scripts.run_local` with a Vite build and offline defaults. Command tested against the existing server. Use Ctrl+Shift+B after opening the repository folder. Reopen http://127.0.0.1:8172/ on the same computer.
- Local verification on 25 December 2026 at 22:10 IST with the provider budget off. `python -m pytest -q --tb=short` passed 38. `npm.cmd test` passed 3. `npm.cmd run test:e2e` passed 5 including the ZIP workflow at 1366 and 360 pixels. All exited 0. Ruff format/check, Pyright, TypeScript, lint, Vite build and knowledge validation passed. Separate Chromium check on 8172 searched a Tamil request, changed a checklist item, downloaded the reviewed PDF and deleted the isolated synthetic test job.
- The studio examines synthetic JPEG and PDF bytes only. Verified blur refusal, crop and resize to an illustrative 300 × 400 target, re-opened JPEG, page order and compression, conflict review, checked A4 PDF fields/appearances, ZIP contents and cross-session rejection. Rendered and visually inspected the English worksheet with pdftoppm. No official certificate, form or portal submission.
- Remaining gates include live speech and Document AI verification with authorization, private upload policy, sourced corrections, TNPSC amendments, DGE form verification, restricted MV3 handoff and release QA. No additional paid calls were made.

### Pre-commit cleanup and recheck · 25 December 2026

- Fixed import order and formatting in scripts/fixture.py, which failed the CI Ruff steps. Removed ignored scratch downloads (tmp/), test results and caches. Demo logs stay in ignored artifacts/ because a running process holds them.
- Passed: `python -m ruff check backend scripts`, `python -m ruff format --check backend scripts`, `python -m scripts.check_kb`, `python -m pip check`, `python -m pytest -q` (43), `npm run lint`, `npm run typecheck`, `npm test` (3), Pyright, `npm run build`, `npm run test:e2e` (5). pytest also passed (43) on a clean copy of only the committable files.
- Pattern scan of committable files found no secrets, and the local .env key appears in none of them. All checks offline or simulated. No live provider calls. GitHub CI has not run. Nothing committed or pushed.
