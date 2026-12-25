# QA, release and acceptance checklist

Test offline first; provider calls opt-in using explicit test flag. Use synthetic documents throughout public testing. Never use actual citizen data on GitHub or demo. Keep evidence redacted. Record actual pass/fail/skip and reason in STATUS.md. No claim of zero defects.

## Required tests

| Area | Acceptance cases |
|---|---|
| Setup | Clean install using documented commands; .env missing -> actionable message; wrong key -> safe error; no key in frontend dist or extension; reproducible build. |
| Service registry | Known Tamil/English aliases; ambiguous service -> clarification; unsupported service -> unknown; source and cycle on every verified rule; unknown spec not treated as mandatory; alternatives/conditions correctly evaluated. |
| Agent | Real 105B function call with benign tool and observed response; malformed args rejected; unknown tool rejected; max loop enforced; provider error preserves state; mock mode explicitly labeled. |
| Speech | Short Tamil audio transcribed; edit before confirmation; microphone denial and unsupported codec -> text fallback; long audio rejected; TTS actual audio playable; no auto-submit from transcript. |
| Document extraction | Synthetic fixture known fields, null missing fields, per-file attribution; confidence/evidence displayed if returned; provider timeout/cancel, malformed ZIP; no mixed customer data. |
| Identity comparison | Same name accepted; initials/order marked review not automatic conflict; DOB mismatch flagged; address different may be valid based on type; conflicting field never transferred unconfirmed; operator confirms with source; correction path cites official procedure. |
| Imaging | EXIF orientation, crop retains content, no face/blur/low light flagged, single-face framing heuristic, exact dimensions/format/min/max bytes, impossible spec -> blocked, original hash unchanged, signature ink not clipped. |
| PDF | Merge/split page order, lossless compression, encrypted/corrupt PDF rejection, digital signature preservation/refusal, actual output opens, all pages retained, readability uncertainty reported, no unapproved content modification. |
| Print/form | A4 dimensions/physical layout, page count, supported PDF fields map correctly, actual output opens, unfilled mandatory/signature/declaration fields noted, Tamil rendering checked; if unsupported label worksheet. |
| Export | ZIP contains actual expected files only, manifest links/source versions, no other job files, safe filenames, draft blockers marked; compare hashes and re-open output. |
| Privacy | Job A cannot access Job B with guessed id, delete removes local files and fields, session expiry clears, no raw PII in logs, user consent before AI call, provider retention notice displayed, CSRF/origin validated. |
| Abuse | Oversized image/PDF rejected; path traversal names sanitized; invalid MIME; zip traversal; prompt injection inside document ignored; arbitrary URL/path/tool rejected; rate limits; public synthetic-only restrictions. |
| Extension | Valid/invalid external origin, wrong schema, expired nonce/job, wrong target origin, activeTab grant, prefill preserved, labels/aliases, ambiguous mapping, hidden/password/payment/OTP/declaration ignored, dynamic field recheck, stale job version rejected, no submit event, data cleared on job switch. |
| Browser E2E | Actual separate webapp/fixture origins; pair extension and send job; user scans/fills; verify DOM values; denied origin no action; popup closes/reopens safely; no fake success. Test with persistent Chromium context and unpacked extension (see Playwright extension docs) or manual Chrome with screenshots and exact steps if automation impossible. |
| UI | Dashboard -> new job -> chat -> upload -> inspection -> edit -> review -> export; desktop and mobile; keyboard only, focus labels, Tamil, error/loading states, extension missing; no dead buttons. |
| Deployment | Public HTTPS link and API health, refresh deep route, asset paths, synthetic demo works, secret not exposed, cold start recovery, budgets/rate limits; extension origin correct, install README usable. |

Suggested commands once generated (adjust to actual scripts): `python -m pytest backend/tests -q` (configure import path), `npm --prefix frontend run lint`, `npm --prefix frontend run typecheck`, `npm --prefix frontend run test -- --run`, `npm --prefix frontend run build`, `node --test extension/tests/*.test.js`, `npm --prefix frontend run test:e2e`. Install Playwright Chromium via `npx playwright install chromium` within frontend. Linux CI may need browser OS deps. Use `.venv` interpreter, not globally installed packages. Include tests for actual route ownership and upload cleanup. Tests must assert behavior, not only status code. For extension E2E consult https://playwright.dev/docs/chrome-extensions (persistent bundled Chromium context; don't assume branded Chrome accepts automation flags). If no graphical/browser tool, state manual verification pending; no screenshot fabrication.

## Evaluation dataset and measurements
Generate at least 12 synthetic cases: 3 clean documents, 3 identity variation/conflict cases, 3 image quality cases, 2 file spec impossible or boundary cases, 1 unknown service/instruction. Include at least 2 complete jobs with differing requirements. Document the expected field values and rule outcomes in fixture JSON before running tests. Measure exact field accuracy (correct expected fields / evaluated fields), mandatory missing detection, mismatch precision and recall on labelled cases, final file compliance (pass / attempted, failures visible), median task time over 3 repeats if feasible. Distinguish heuristic clarity vs exact byte/pixel checks. Record actual times using same files, task and network conditions; not a clinical or government acceptance study. No invented claim of 100% approval or operator savings.

## Release gates
P0: no critical security/PII leak, cross-job leakage, wrong confirmed values, hidden failure, unauthorized website action, corrupted documents, or app startup failure. P1: no broken core workflow; tests pass or explicitly documented missing external credentials; core demo must use real Sarvam calls, not mock-only. P2: responsive UI, clean readme, source links, visible limitations. Extension may be marked experimental or omitted from core release if unverified; never activate unapproved government origins.

README minimum: problem/target users, setup commands for Windows and macOS/Linux, env names and test mode, model selection and actual calls, official source registry, supported workflows and guidance-only categories, architecture, extension pairing/install and restrictions, deployment and cold-start note, privacy and deletion/retention, tests and measured results, known limitations, screenshots/demo link only if produced, licences/attributions. No fake testimonials or badge counts.

`STATUS.md` format:

```text
Date / milestone:
Implemented:
Verified locally (command, exit code, counts):
Live Sarvam integrations (feature, model, request id/status; no payload):
Official sources checked and unknowns:
Browser/manual tests:
Deployment URL verified (or blocked):
Open bugs / unsupported cases / decisions:
Next command:
```

## Human handoff
Operator reviews and submits on official site; application readiness is not approval. User alone handles final declarations, identity proof, OTP/CAPTCHA, official fee/payment, submission and receipts. Do not capture these credentials or claim official registration. Public web app should be marked independent and synthetic demonstration only. Production use requires authority permissions, security review, privacy/legal assessment, vendor retention controls, maintained official rules and operator user testing.
