# SevaiDesk AI

## Run in VS Code on this Windows PC

1. Choose **File → Open Folder** and open the project root (the folder containing AGENTS.md).
2. Press **Ctrl+Shift+B** to run **SevaiDesk: Run local demo**. The task uses the project's Python interpreter, builds the current frontend and starts a synthetic-only server with provider requests disabled. If it detects an existing server, refresh the browser instead of starting a second copy.
3. Open [SevaiDesk](http://127.0.0.1:8172/) on the same PC. If this terminal started the server, keep it open. Ctrl+C stops it and discards temporary jobs. The local URL requires a running server.

The same task can be run from **Terminal → New Terminal** in PowerShell with `.\.venv\Scripts\python.exe -m scripts.run_local`. The health route is [here](http://127.0.0.1:8172/api/health). Port 8000 belongs to a different service.

For a sample, switch to English, select **Income certificate**, confirm synthetic use and start the job. Open **Document studio**, try a blurred image, then inspect the clear samples. Choose a date from the two fictional notes and review the draft to download its printable PDF or ZIP.

A Tamil-first preparation assistant for Tamil Nadu service counters. This setup build runs locally with synthetic data only. It is independent of government services.

## Try the installed workspace

In PowerShell at the repository root, run

```powershell
.\.venv\Scripts\python.exe -m scripts.serve
```

Open [the local dashboard](http://127.0.0.1:8172/). Switch to English if needed. Choose **New customer**, pick a service, read the sources and confirm synthetic use. Create a demo job, close it with Escape, then reopen it from recent jobs. Delete the job from its detail dialog. Ctrl+C stops the server. No account or API key is needed.

This machine has project-local Python, Node and Playwright installations under ignored directories. For development or tests in this PowerShell session, use

```powershell
$env:Path = "$PWD\.venv\Scripts;$PWD\.tools\node\node_modules\node-win-x64\bin;$env:Path"
$env:PLAYWRIGHT_BROWSERS_PATH = "$PWD\.tools\browsers"
```

## Install from a fresh checkout

Use Python 3.12 and Node 22.12+ on the 22 line. Exact package versions are locked in the two backend requirements files and frontend/package-lock.json. The following commands assume those runtimes are on PATH. The full browser tests use a separate temporary server on port 8173.

### Windows PowerShell

```powershell
python -m venv .venv
$env:Path = "$PWD\.venv\Scripts;$env:Path"
python -m pip install -r backend/requirements.txt -r backend/requirements-dev.txt
Set-Location frontend
npm.cmd ci
npm.cmd run build
npx.cmd playwright install chromium --only-shell
Set-Location ..
python -m scripts.serve
```

### macOS and Linux

```sh
python3.12 -m venv .venv
. .venv/bin/activate
python -m pip install -r backend/requirements.txt -r backend/requirements-dev.txt
cd frontend
npm ci
npm run build
npx playwright install chromium --only-shell
cd ..
python -m scripts.serve
```

On Linux, Playwright may also need system libraries. See [.github/workflows/ci.yml](.github/workflows/ci.yml). The CI definition has not run on GitHub.

## Development

For live reload, run `python -m uvicorn backend.app.main:app --reload --host 127.0.0.1 --port 8172 --no-access-log` in the active virtual environment. In another terminal, use `npm.cmd run dev` from frontend on Windows or `npm run dev` elsewhere. Visit [the Vite origin](http://127.0.0.1:5173/). Vite proxies /api to FastAPI. Keep PERMITTED_ORIGIN set to the exact browser origin, without a trailing slash. The single-process launcher overrides this for port 8172 and requires an existing build. Rebuild after UI edits.

The React/TypeScript dashboard reads [six catalogue entries](knowledge/README.md) from FastAPI. The main services are income certificate (REV-103), TNPSC recruitment documents and DGE duplicate SSLC. Community, nativity and legal heir certificates are guidance only. All six are link-only. No confirmed requirement lists, eligibility decisions, open exam dates or supported official forms are claimed.

Only the selected service and temporary job metadata are held in process memory. The HttpOnly session lasts 30 minutes by default. Expired records are discarded on the next job request. A restart discards all jobs. Use a single worker. The studio accepts built-in synthetic samples only. Local speech and routing require separate explicit consent and provider budget. The VS Code task keeps provider calls disabled. Do not use personal documents. Official sites open separately for manual review.

## Sarvam verification

[.env.example](.env.example) documents the server settings. The application defaults to synthetic mode and zero paid calls. The single approved setup inference passed. A separately authorized one-request Tamil lookup uses `SARVAM_SMOKE_MAX_REQUESTS=1` and `python -m scripts.smoke_sarvam --once --live`. The receipt stays in ignored artifacts/sarvam-once.json. For the longer round-trip check only, copy the example to an ignored root .env if one does not exist. Add SARVAM_API_KEY locally, check account credits and set SARVAM_SMOKE_MAX_REQUESTS to 4. Never send a key in chat. Run `python -m scripts.smoke_sarvam --chat --live`. The cap applies per invocation. Return it to zero afterwards.

The probe checks the public [model catalogue](https://docs.sarvam.ai/api/getting-started/models), then makes up to three [v2 chat requests](https://docs.sarvam.ai/api/token-factory/chat-completions) including a constrained REV-103 lookup and response check. It writes redacted results to ignored artifacts/sarvam-chat.json. Exit 2 indicates a missing opt-in, key or budget. Exit 1 indicates a failed check. The setup receipt confirms 105B tool selection and local lookup. The full round trip is verified offline only. Document AI, Saaras, Bulbul and optional integrations follow the [build plan](.agents/skills/sevaidesk-build/references/BUILD_PLAN.md). Verify retention and obtain consent before enabling uploads.

## Checks

From the project root with your virtual environment on PATH, run

```powershell
python -m pip check
python -m ruff check backend scripts
python -m ruff format --check backend scripts
python -m pytest -q
python -m scripts.check_kb
.\frontend\node_modules\.bin\pyright.cmd
Set-Location frontend
npm.cmd run lint
npm.cmd run typecheck
npm.cmd test
npm.cmd run build
npm.cmd run test:e2e
```

On macOS/Linux use `frontend/node_modules/.bin/pyright`, `cd frontend` and `npm` in place of their Windows equivalents. Browser screenshots are saved under frontend/test-results. See [STATUS.md](STATUS.md) for measured results and open checks. Use [AGENTS.md](AGENTS.md) and `$sevaidesk-build resume` for Codex.

The project is released under the [MIT licence](LICENSE). No public deployment has been selected. Planned deployment uses a single ephemeral HTTPS service and may have cold starts. Icons come from [Lucide](https://lucide.dev/license). Third-party licence review remains a release gate.
