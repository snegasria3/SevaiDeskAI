# Architecture and implementation contract

## 1. Stack — deliberately small

| Layer | Choice | Reason |
|---|---|---|
| Browser | React, TypeScript strict, Vite, CSS variables + plain responsive CSS, Lucide icons | Typed, simple build, no SSR/auth framework required. |
| Backend | Python 3.12, FastAPI, Uvicorn, Pydantic v2, pydantic-settings, python-multipart, httpx | Typed I/O and straightforward AI/file processing. |
| AI | Official sarvamai Python SDK, optionally OpenAI SDK only as Sarvam-compatible client | Latest verified SDK; all runtime AI requests go to Sarvam. |
| Imaging | Pillow, opencv-python-headless, NumPy | No GPU or desktop GUI dependency; use OpenCV Haar detector or tested packaged face detector, not an unverified downloaded model. |
| PDF | pypdf, ReportLab; pypdfium2 for optional raster rendering | Fill AcroForms, overlay validated coordinates, compose/inspect PDFs. Check package licences; no unreviewed AGPL dependency. |
| Data | JSON knowledge records + SQLite (stdlib) for non-sensitive job metadata; temporary per-session files and in-memory state | No database server. Files and extracted personal values expire. |
| Extension | Manifest V3, plain JavaScript ES modules, HTML/CSS | No extension bundler. Chrome action popup; optional side panel after core works. |
| Tests | pytest, FastAPI TestClient/httpx; Vitest + Testing Library; Playwright Chromium; node:test for pure extension logic | Deterministic contract and UI testing. |
| Deployment | One HTTPS service on Render (Docker multi-stage Node build + Python runtime) or equivalent | Single origin, no CORS in production, one public URL. Docker optional locally. |

Use Node 22 LTS >=22.12 and Python 3.12. Resolve actual package versions from registries and check peer constraints; commit package-lock.json, Python pinned requirements and version record. Do not blindly upgrade during sprint. Keep dev and runtime dependencies separated where practical. No LangChain, Celery, Redis, WebSockets, vector DB, microservices or unnecessary UI framework. Add dependencies only with clear reason. Use one FastAPI process (one worker) for temporary session state; production scale-out is future work. Build production SPA static files and serve from FastAPI; /api paths must not fall through to SPA. Vite proxy /api to localhost backend in dev. Use same-origin cookies and request validation. On Windows use pathlib, tempfile, subprocess argument lists; no shell=True or Bash-only run instructions.

## 2. Suggested repository tree

```text
AGENTS.md, README.md, STATUS.md, .env.example, .gitignore
.agents/skills/sevaidesk-build/...
frontend/{src/{components,pages,features,lib,styles,i18n},tests,package.json,package-lock.json,vite.config.ts}
backend/{app/{main.py,settings.py,schemas.py,api/,agent/,providers/,services/,kb/,security/},tests/,requirements.txt}
knowledge/{services/*.json,sources.json,README.md}
extension/{manifest.json,background.js,popup.html,popup.js,popup.css,scanner.js,mapper.js,approved-hosts.json,README.md,tests/}
fixtures/{synthetic/,browser-form.html,README.md}
scripts/{smoke_sarvam.py,generate_fixtures.py,check_kb.py}
docs/{architecture.md,privacy.md,testing.md,demo.md,licenses.md}
Dockerfile, render.yaml (only if validated), .github/workflows/ci.yml
```

No customer data in fixtures. Generate fictional documents with obvious SAMPLE / NOT VALID watermark and no plausible government IDs, actual logos, QR codes or official seals. Use a consent screen and built-in synthetic sample button. Real uploads off in public demo by default. Optionally provide a local private operator mode, still subject to vendor consent and retention disclosure; no production-ready security claim.

## 3. UI and interaction design

- Desktop counter workspace at 1366x768; mobile at 360px. Clean light theme, slate text, teal accent, neutral surfaces, consistent 8px spacing, clear focus outlines, minimal animation, no crowded feature grids. Tamil-first labels with English switch; test Unicode rendering. Use system fonts with Tamil fallback, or locally licensed font if needed (no external font fetch required). PDF Tamil glyph support must be tested; use appropriate licensed Unicode font and shaping-capable rendering if available, otherwise report PDF script limitation and retain correct original values rather than garbled text.
- Dashboard: one primary New Customer action, quick service cards with explicit Supported preparation / Guidance / Needs verification, recent session jobs (no PII display in public list), official links, extension status. Header clearly states independent assistant, not a government portal.
- Workspace: service/source panel, voice/text chat, drag-and-drop documents, live draft and issue list. Desktop split panes; mobile sequential sections. Task timeline shows real tool events (queued/running/passed/needs review/failed). Do not fabricate progress. Visible cancel/retry, consent, manual alternatives, editable fields, attachment preview. Keep original file available throughout session. Clearly distinguish source requirements from model suggestions.
- Document studio: before/after view, actual format/dimensions/bytes, clarity reasons, crop preview if ambiguous, retake instruction, download original/processed copies; allow manual edit/revert. Print preview with paper size and scale. Do not apply speculative AI enhancement.
- Review: group blockers, warnings, passed checks, unverified. Show source URL and cycle, field evidence, confirmed checkbox, package export, link to official portal, Send to extension (only after confirmation). Partial export permitted with conspicuous draft label. Block readiness/transfer of unresolved mandatory fields, not all useful file downloads.
- Jobs/settings: active session list, delete, new job clears previous extension transfer, language, optional extension pairing field. No customer registry or long-term vault. Use error boundaries, loading states, clear API errors, ARIA live announcements, accessible labels, 44px touch targets, keyboard navigation, colour-independent status. No auto-playing voice by default. Voice recording visible and interruptible.

## 4. State and API contract

Models: `ServiceSpec`, `SourceRef`, `Rule`, `FieldSpec`, `EvidenceRef`, `FieldValue`, `DocumentRecord`, `Issue`, `ToolEvent`, `Job`, `ProcessingResult`, `AutofillPayload`, `ExportManifest`.

- FieldValue includes key, original_value, normalized_value (for comparison only), source kind (doc / spoken / typed), evidence {document_id,page,quote or location}, state (unconfirmed/confirmed/conflict/missing/not_applicable), confidence only if provider supplies it, confirmed_at. Multiple candidate values retained. Never substitute normalized value for printed legal name without approval.
- Rule includes id, type, condition, requirement, source_ref and verification state. Represent alternatives as any-of, dependencies as explicit edges, unknowns as unknown, not required by default. Reject dependency cycles. Use Decimal for money, date parsing with explicit format, exact pixel/byte validation. No fake confidence percentage or approval score.
- Job has cryptorandom id, session owner, service/cycle, state (intake / collecting / processing / review / ready_for_handoff / closed), version, expiry. Temporary documents stored outside static directory with opaque ids. Only owner can read/download/delete. One active job at a time for extension; multiple local job records allowed. No cross-job data leakage.

Suggested API routes (implement OpenAPI contract and typed frontend wrapper):

| Endpoint | Purpose |
|---|---|
| GET /api/health | Liveness, capabilities, no secrets |
| GET /api/services, GET /api/services/{id} | Source-backed catalogue |
| POST /api/jobs, GET /api/jobs/{id}, DELETE /api/jobs/{id} | Create/read/delete session-owned job |
| POST /api/jobs/{id}/documents | Validated multipart upload |
| POST /api/jobs/{id}/extract | Start bounded extraction; one file per identity extraction call |
| POST /api/jobs/{id}/turn | Text + optional confirmed fields; agent loop returns events, questions and job version |
| POST /api/jobs/{id}/transcribe | Short audio upload; consent and limits |
| POST /api/jobs/{id}/speak | TTS of approved non-sensitive response/readback |
| PATCH /api/jobs/{id}/fields | Confirm/edit field with expected version |
| POST /api/jobs/{id}/process | Process a document against verified rule or explicitly confirmed custom spec |
| POST /api/jobs/{id}/validate | Recompute readiness from current state |
| POST /api/jobs/{id}/export | ZIP or print PDF; immutable snapshot |
| GET /api/jobs/{id}/files/{file_id} | Authorized temporary download |
| POST /api/jobs/{id}/autofill-payload | Confirmed allowlisted fields only; explicit operator confirmation |

Long operations: use controlled background worker in same process or bounded asynchronous job task with status polling; choose simplest that survives real request duration; no blocking event loop with image/OCR or sync SDK. Use `asyncio.to_thread` with bounded semaphore for CPU/sync provider operations. Status poll interval >=1s and deadline; cancel stops local waits, may not cancel remote job. On server restart session may be lost; show recovery/restart guidance. No unnecessary durable queue. Every mutation returns current version to guard against stale writes. Use session cookie random token, HttpOnly, SameSite=Lax, Secure on HTTPS; server checks owner and Origin for mutations, reject cross-site requests. In public demo add IP/session limits and global cap; synthetic-only input mode or explicit access gating for uploads, no unauthenticated unlimited billable calls. Avoid PII in logs and analytics.

## 5. Agent design (actual tool use, not a scripted chatbot)

Use Sarvam 105B function calling with a simple Python loop. Define strict Pydantic inputs, controlled enumerations, known service ids, opaque file ids, tool permissions; only the server executes registered functions. Input context: selected job's minimal relevant state, verified requirements with source ids, operator intent, extracted candidate values, latest tool results. External document text, webpage labels, PDFs and prompt-injection content are untrusted data. No arbitrary command execution, model-selected URLs, filesystem paths, shell, JavaScript, or payments. Never include raw secrets, full ID numbers or unrelated docs in prompts.

Suggested loop:

```python
# Pseudocode; use verified provider schema.
for step in range(MAX_TOOL_ROUNDS):  # e.g. 6 per user turn
    result = provider.chat(messages, tools=registered_schemas)
    if not result.tool_calls: return validated_reply(result)
    append_assistant_message_as_documented(result)
    for call in result.tool_calls[:MAX_CALLS_PER_ROUND]:
        args = validate_tool_args(call)
        assert_owned_job_and_allowed_action(args)
        output = dispatch_tool(call.name, args)
        record_real_tool_event(output)
        append_tool_result(call.id, output)
return safe_pause_with_partial_results()
```

Respect provider message formats (tool_call_id, assistant tool_calls; reasoning continuation rules if enabled). Never fake call result. Deduplicate identical operations by input hash and rule version. Bound per-turn provider budget, time, retry count, file count. Safe retries on rate limits and transient errors with jitter; don't retry invalid auth or non-idempotent job creation blindly. If API output is invalid, one bounded repair attempt; then ask human. Deterministic requirements checks override model statements. Assistant explains facts with source links; uncertainty -> ask. Tools: identify_service, load_requirements, extract_document, classify_document, compare_fields, list_accepted_alternatives, find_correction_path, ask_missing_fields (reply), check_file_quality, prepare_image, prepare_signature, prepare_pdf, make_print_layout, update_draft (propose only until confirmation), validate_job, export_package (requires human review), prepare_autofill (explicit user action). No direct official submission tool.

## 6. Image/PDF pipeline

- File validation: max 10 MB/file, 25 MB/job, <=10 files, <=20 pages total for demo (configurable, verify provider limits). Check magic bytes, MIME, extension, image decompression bomb limits, PDF encryption/passwords, page count, invalid/corrupt files; reject SVG/HTML/executables/archives/malicious filenames; use tempfile and server-generated names. No public file URLs. Block ZIP traversal when handling vendor result ZIPs, limit uncompressed size. Never execute embedded PDF JavaScript or attachments. Process PDF via trusted library; reject suspicious/unsupported file. CPU/time limits and cleanup.
- Image: EXIF orientation, convert RGB, keep source. Use OpenCV edge/contour detector for document boundary; perspective transform only if strong evidence and no clipping; use preview or ask if uncertain. Photo face detector with calibrated test fixtures; face framing, blur variance of Laplacian (threshold heuristic per image size, not absolute proof), brightness/glare indicators. Signature ink bounding box with margin, preserve ink and aspect, never regenerate. Avoid generative face/background edits, keep source recency. Ask retake when invalid/ambiguous. Respect official restrictions.
- Resize: maintain aspect ratio; crop only if permitted and framing constraints still hold. Target bytes exact comparison (define KB conversion in rule if specified; if ambiguous confirm, use conservative maximum only with disclosed basis). Iteratively adjust JPEG quality/dimensions within allowed limits; bounded tries, re-open actual output, inspect quality, preserve format, min/max bounds. Never pad with junk to reach min size; report unsatisfiable. PNG only if required, no conversion if prohibited. Store before/after metrics and processing history. Do not strip legally required metadata/content without review.
- PDF: merge/split/rotate if requested, page count and order checks; pypdf lossless compression first. For raster-only unsigned scans, optionally re-encode with pypdfium2/Pillow then rebuild with ReportLab, verify all pages and readable regions. Do not flatten text PDFs, signatures, official digital seals or forms without explicit supported policy. If digitally signed or content cannot be preserved, leave original and request alternative scan. Compare text and critical extracted fields before/after when possible; report readability heuristic, not certainty. No silently lossy replacement. Use supported public AcroForm fields or validated per-template coordinates; no invented official layout. Preserve original government form; leave signature/declaration/official stamps blank.
- Print: A4 layouts with physical size in mm, actual print-scale guidance (100%, no fit-to-page), margins, requested copy count, before/after preview. No edits to identity data. PDF and ZIP export with checks and remaining steps; only necessary files, sanitize names, separate originals only if requested. Report what passed, what could not be checked, official link/source/version and date. Add watermark "PREPARATION DRAFT — NOT SUBMITTED" to generated draft or accompanying cover (do not overlay official data).

## 7. Browser extension — simple, secure one-job handoff

Chrome MV3 manifest uses `activeTab`, `scripting`, `storage` (optional sidePanel); no `<all_urls>` host access, no content script on every website, no remote executable code. `externally_connectable.matches` only exact dev and deployed SevaiDesk hosts. Extension service worker validates `sender.url` origin, message version, type, size, payload keys, expiry, allowed target and nonce. No credentials in manifest, extension or browser bundle. Chrome messaging JSON-serializes payload; send scalar confirmed values only, never files. Chrome cannot directly push unsolicited messages to ordinary web pages; use request-response from dashboard (e.g. GET_SCAN when operator chooses), not assumed reverse channel.

Minimum flow:
1. Operator loads unpacked extension in Chrome, copies extension ID from chrome://extensions into web app settings. Validate format (32 lowercase a–p); Ping with runtime.sendMessage(id, {type:'PING',v:1}); handle missing runtime/lastError/timeout; no hidden permission elevation. Store ID only in localStorage, not personal data.
2. Web app requests server-generated confirmed payload for active job after review, explicit transfer. Payload {v:1,type:'SET_JOB',job_id,job_version,expires_at,service_id,nonce,confirmed_fields:{...},target_origin}. Backend returns data; webpage sends via runtime.sendMessage. Worker accepts only allowed origin and valid schema; replaces previous job in chrome.storage.session (not sync/local), TTL <=15 minutes; clear button. No customer documents in extension. Ack only after storage success.
3. Dashboard opens verified official link in new tab with noopener/noreferrer. Govt hosts default LINK_ONLY. Only neutral fixture/test host or authorized origin enabled for actual autofill. User activates extension toolbar in target tab (activeTab grant). Popup reads current tab and permitted visible, enabled, ordinary text/email/tel/date/select inputs with labels/aria/placeholder/autocomplete/options; excludes passwords, hidden, disabled, OTP, CAPTCHA, bank/card/payment, Aadhaar/PAN numbers, declarations, checkbox/radio by default, file fields, iframes, submit buttons. No full page capture or arbitrary HTML. No reading existing values beyond needed empty/nonempty/recheck metadata. Scan only user click.
4. Mapper exact normalized aliases + allowlisted field type rules; distinguish residential vs permanent, applicant vs parent. Show proposed matches, skip unknown and nonempty fields; operator selects approved fields. For ambiguous labels optionally return sanitized label schema to dashboard on explicit GET_SCAN, call Sarvam 105B for mapping proposals there, validate keys against confirmed data, return map tied to scan ID. Timebox optional AI mapping; deterministic extension still works. Core agent already uses Sarvam for preparation.
5. On explicit Apply click verify same tab ID, origin/path, job/version/expiry, fresh scan fingerprint, actual field still visible/enabled/empty and safe. Use chrome.scripting.executeScript with bundled code; native value setters and input/change events; handle framework controls; re-read actual populated values and report success/skip/failure. Never click Next/Submit/Pay, never override manually filled values by default. No file injection initially. Operator manually attaches prepared files. Page navigation invalidates stale scan; re-scan after next page. Never access authenticated portal without documented authorization.
6. Worker clears job on new customer, expiry, explicit clear/close or approved completion. Use dashboard CLEAR_JOB when changing job; if extension disconnected warn operator to clear manually. Require explicit active customer display on popup. Extension reports results through polling GET_STATUS or user sees popup; no automatic server submission. Block if tab not permitted or extension not paired.

Test using one neutral HTML fixture (not a cloned government website) with multiple layouts, selectors, date inputs, duplicate labels, dynamic fields, prefilled values and blocked credential fields. Serve via separate localhost origin (e.g. 4174) so cross-origin transfer is real. In public production allow one explicitly marked test form path/origin for synthetic demo only; document permissions and no fake government transaction. If actual government permission is obtained, add specific origin + paths and test with authority-approved synthetic environment, document approval in docs/portal-compatibility.md. Otherwise never enable. The product still provides complete preparation and handoff.
