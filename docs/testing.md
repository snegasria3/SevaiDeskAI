# Testing

Last full run: 27 December 2026, Windows 11.

| Check | Result |
|---|---|
| Backend tests | 41 passed |
| Unit tests | 19 passed |
| Browser tests, 1440×900 and 390×844 | 17 passed |
| The same browser tests against the [live app](https://sevaidesk-ai.vercel.app) | 17 passed |
| Type checks and lint | No errors |
| Hosted mode from a clean install | API started, AI stayed off |

These tests use a fake Sarvam service or a server without a key, so they cost nothing.

```powershell
.venv\Scripts\python.exe -m pytest -q
npm.cmd --prefix frontend test
npm.cmd --prefix frontend run test:e2e
```

Run `npm.cmd --prefix frontend run build` before the browser tests.

## Live Sarvam check

Run on invented data only. All four services answered: chat with tools, text to speech, speech to text, and Document AI. Total estimated cost was ₹3.02, over several runs.

Live runs found three problems that the fake service could not show. All are fixed:

1. The model sometimes ended without a reply. The last call now has to answer, and the rules supply a reply if it is still empty.
2. The model once recorded "no business" when nobody said so. Each answer now needs a quote that the server finds in the operator's message.
3. A bare "இல்லை" had no context. The previous reply is now sent with each message.

After fixes 2 and 3, chat was checked live again, but speech and Document AI were not, because their code did not change.

To repeat the live check (about ₹2), start the server and run:

```powershell
$env:LIVE_SARVAM=1; $env:E2E_URL="http://localhost:8200"; npm.cmd --prefix frontend run test:e2e -- live --project desktop
```

## Live site

The first deployment showed the pages but its API failed, because Vercel installed packages from `pyproject.toml`, which lists none. That file is now left out of the upload, so Vercel uses `requirements.txt`. To test the live site again:

```powershell
$env:E2E_URL="https://sevaidesk-ai.vercel.app"; npm.cmd --prefix frontend run test:e2e
```

## Not tested

- Real customer documents, real microphones in a noisy shop, or real operators
- Firefox and Safari
- Upload to any government portal
