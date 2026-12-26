# Verification

## Recorded local run (26 December 2026)

| Check | Result |
| --- | --- |
| Backend | 70 passed, one TestClient deprecation warning |
| React component tests | 3 passed |
| Chrome messaging contract | 4 passed |
| Playwright | 11 passed, including Chromium extension handoff and desktop/mobile workflows |
| Ruff, ESLint, Pyright, TypeScript and production build | Passed |

The offline suite exercises repeat visits, consent and document review, application isolation, exports and the training form. It cannot establish compatibility with authenticated portals.

## Separate live Sarvam checks

Bulbul v3 generated synthetic Tamil, English and mixed speech. Saaras v4 transcribed it. After a routing fix, Sarvam 105B proposed the expected service in each case. Document AI extracted the expected name from one synthetic PDF. These were isolated provider checks. Full live browser workflows and natural customer speech remain unverified.

## Reproduce the offline checks

Run with the project environment active. Install test dependencies with `python -m pip install -r backend/requirements-dev.txt` and run `npx playwright install chromium` inside frontend. Browser tests use a disposable vault, disabled AI and ports 8173 and 4174.

```sh
python -m pip check
python -m ruff check backend scripts
python -m ruff format --check backend scripts
python -m scripts.check_kb
python -m pytest -q
node --test extension/tests/contract.test.mjs
frontend/node_modules/.bin/pyright
npm --prefix frontend run lint
npm --prefix frontend run typecheck
npm --prefix frontend test
npm --prefix frontend run build
npm --prefix frontend run test:e2e
```
