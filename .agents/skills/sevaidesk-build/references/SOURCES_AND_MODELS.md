# Verified source starting points and API integration guide

Research date: 25 December 2026. Links below were located in official documentation. Model availability, prices, rules and forms may change. Reopen and validate before using. No live API requests or authenticated government portals were tested when preparing this kit.

## 1. Sarvam integration

First read https://docs.sarvam.ai/api/developer-tools/build-with-ai and https://docs.sarvam.ai/api/getting-started/quickstart. Install official coding skills using `npx skills add sarvamai/skills`; see https://docs.sarvam.ai/api/developer-tools/agent-skills. Current docs say Document AI has separate documentation; do not assume the skill covers every API. Use official SDK examples and API explorer rather than guessing. Fetch https://api.sarvam.ai/v2/models with key server-side to confirm accessible Token Factory models, then run a tiny request for each chosen capability. Keep `SARVAM_API_KEY` in server env, never `VITE_*` or extension. Log only status, provider request id, latency, feature name and approximate usage (if available), not input/output or headers. Preserve usage budget; verify current credit limits in Indus, do not assume free credits cover every product.

| Feature | Recommended model/API | Use and fallback |
|---|---|---|
| Agent | `sarvam-105b` via `/v2/chat/completions` | Actual tool calling, bounded reasoning; use supported low/none setting after confirming docs and test. `sarvam-105b-conversations` optional for short dialogue, not primary deep reasoning. |
| OCR/structured fields | Document AI Extract `/doc-ai/v1/job/extract` | Extract per-document values with page/source evidence. Nullable fields, no invented data. Use Parse for official instructions; don't merge separate customers/docs into one extraction. |
| Document reading | Document AI Parse `/doc-ai/v1/job/parse` | Structured text/layout. Use local PDF text first where adequate to save credits; remote parsing for scanned docs and demonstrate genuine API use. |
| Voice input | Saaras `saaras:v4` | `/speech-to-text`, Tamil `ta-IN` or documented code-mixed/auto mode. 30-second REST cap, record <=25s; check supported audio MIME, convert only with tested method. Fallback text entry; use v3 only if verified and configured. |
| Voice output | Bulbul `bulbul:v3` | `/text-to-speech`, `ta-IN`/`en-IN`, verified compatible speaker e.g. ritu for Tamil if available, test playback. Optional v4-flash only with matching persona. Native Tamil script, short prompts, no PII in public readback. |
| Visual reasoning | Token Factory `gemma4` | Image input as base64 data URI per model docs; assess visible framing/blur/glare and return structured reasons, not edited image. Actual crop/resize uses local CV. Treat image judgement as advisory; never overrule deterministic limits. |
| Optional classification | Prism `/v2/systemone` | Closed-choice service routing with unknown option and abstention. Test Tamil examples; probabilities not guarantees. |
| Optional translation | `sarvam-translate:v1` or `mayura:v1` | Operator-facing instructions only. Preserve service codes, names, dates and amounts; no translating confirmed identity fields without consent. |

Official references:
- Model overview https://docs.sarvam.ai/api/getting-started/models
- Sarvam 105B https://docs.sarvam.ai/api/token-factory/models/sarvam-105b
- Chat/tool calling https://docs.sarvam.ai/api/token-factory/chat-completions and https://docs.sarvam.ai/api-reference/chat/chat-completions-v2
- Gemma https://docs.sarvam.ai/api/token-factory/models/gemma-4-31b
- Document AI https://docs.sarvam.ai/doc-ai/getting-started/overview ; https://docs.sarvam.ai/doc-ai/extract/overview ; https://docs.sarvam.ai/doc-ai/parse/overview ; https://docs.sarvam.ai/api/api-guides-tutorials/document-ai/how-to/extract ; https://docs.sarvam.ai/api/api-guides-tutorials/document-ai/best-practices
- Retention https://docs.sarvam.ai/doc-ai/resources/data-retention (default 45 days for uploads and results; enterprise configuration differs; local deletion does not delete vendor copies)
- Speech https://docs.sarvam.ai/api/api-guides-tutorials/models/saaras ; https://docs.sarvam.ai/api/api-guides-tutorials/models/bulbul ; https://docs.sarvam.ai/api/api-guides-tutorials/models/sarvam-translate
- Prism https://docs.sarvam.ai/api/token-factory/decisions-api

### API smoke-test contract
Create `scripts/smoke_sarvam.py` with argparse flags per product and `--all` only after user budget approval. Load env from root safely. Test 105B with synthetic text and one benign tool round-trip, Document AI with one synthetic PDF per task and bounded job polling, Saaras with short synthetic/consented non-personal Tamil audio, Bulbul with generic Tamil phrase, Gemma with synthetic image, Prism with two service choices + unknown, Translate with generic instruction. Confirm real returned values/actual audio file and response schema. Save redacted evidence JSON with model, timestamp, request id when available, success/error and usage only. If 401/403 check key/eligibility; 404 confirm model; 400/422 validate payload; 429 use bounded exponential backoff; 5xx retry safe idempotent calls only. Never report mocked smoke as live. Keep unit tests offline via provider adapter injection. No blanket `except: pass`.

For chat, official docs use v2 and permit Bearer or subscription key. Prefer documented SDK or OpenAI-compatible client with `base_url=https://api.sarvam.ai/v2`; never default OpenAI endpoint. For Document AI follow documented submit/poll/results workflow; test whether API accepts chosen image type, use per-document schema and source evidence; enforce result ZIP extraction security. Do not invent method names or response fields. For ASR, MediaRecorder MIME detection with supported types; if no compatible format use short WAV via browser recording or file upload. Don't require ffmpeg unless confirmed necessary. For TTS use actual documented language/speaker parameter names and return playable audio. Use fixed test fixture recorded or synthesized with consent.

## 2. Tamil Nadu knowledge base

Use official sources first, not LLM memory or competitor data. Do not scrape protected portals, bypass access controls, auto-import customer data, or claim fresh rules from an old PDF. No need for training/fine-tuning or a vector database. Small JSON records + keyword/Tamil alias search + model selection among known services is sufficient. Optional local text search if catalogue expands. Retrieve only relevant records to fit budget. Keep static snapshots with source date and exact section references; refresh manually when changes are detected. Only permitted public fetching; no open-ended URL fetch from AI or untrusted user URL. In custom mode upload official instructions and require operator confirmation of extracted rules before application; if origin cannot be verified mark user-supplied/unverified. No form submission.

| Source | What to use |
|---|---|
| https://www.tnesevai.tn.gov.in/Pages/UserManual.aspx | Official operator manuals and service codes. |
| https://www.tnesevai.tn.gov.in/Pages/EsevaiServiceList.aspx | Service names and published fee table. Confirm currency and date; older lists may differ. |
| https://www.tnesevai.tn.gov.in/Pages/ServiceList.aspx | Required document lists and service links. Cross-check operator manual for conditional evidence. |
| https://www.tnesevai.tn.gov.in/NewIndex.html | Official overview/operator process; never use as evidence of automation permission. |
| https://salem.nic.in/service/e-sevai-services-for-citizens/ | District government corroboration. |
| https://www.tnpsc.gov.in/ | TNPSC official portal; navigate Notifications and Instructions to Applicants. Pin exact chosen notification and current corrigenda; do not hardcode universal photo rules. |
| https://www.dge.tn.gov.in/ | Official DGE downloadable forms; locate SSLC duplicate certificate application form and verify its current relevance. |
| https://apply1.tndge.org/en/services | DGE service description; compare current online pathway with older paper forms. |
| https://apply1.tndge.org/online-public-service | DGE public service page; link only unless explicitly authorized. |
| https://www.tnesevai.tn.gov.in/Pages/Terms.aspx | Verify current portal terms and seek explicit permission; no embedding or unapproved automation. |

Other catalogue categories: verify official department sites for TNPDS, civil registration, employment, land records, Aadhaar/PAN and passport. Do not fill them with invented URLs/fees. Start with ~8–12 records and three fully implemented services. For unavailable data use `guidance_only` or `unverified`; do not spend sprint ingesting all services. Do not copy full manuals into public repo unless redistribution allowed; use short derived facts, links, hashes and local ignored cache.

Example schema shape (placeholder values intentionally incomplete, not actual official rules):

```json
{
  "id": "tn-rev-103",
  "name_en": "Income Certificate",
  "name_ta": "வருமானச் சான்றிதழ்",
  "jurisdiction": "Tamil Nadu",
  "service_code": "REV-103",
  "support_level": "guidance_only",
  "portal_mode": "link_only",
  "sources": [{"url": "https://www.tnesevai.tn.gov.in/Pages/UserManual.aspx", "section": "REV-103", "retrieved_at": null, "effective_date": null, "verification": "pending"}],
  "rules": [], "form_fields": [], "file_specs": [], "correction_paths": [], "official_fee": null,
  "unknowns": ["Verify applicable documents, rules and fees before implementing"]
}
```

For each primary service, fill with manually checked rules, source IDs, source section/page, date accessed and version; distinguish mandatory / optional / alternatives / conditional; specify authority, application type, explicit supported output format; verified numeric file sizes/dimensions only. Capture official form fields and tested coordinates separately; note if application is portal-only. If an instruction does not specify a file size or dimension, never invent it; user-entered custom values must be labelled. For exams, date/time/cycle and corrigendum supersession required. Archived example must be labelled. Validate via script (`check_kb.py`) rejecting missing provenance for any active rule, invalid ranges, cycles, unknown source id, invented/default requirement. Corrections: user confirms correct record based on evidence; provide verified issuing authority steps, not automatic record alteration. No legal guarantees.

## 3. Chrome and deployment docs

- https://developer.chrome.com/docs/extensions/develop/concepts/messaging — web app external messages, runtime messages, JSON serialization.
- https://developer.chrome.com/docs/extensions/develop/concepts/activeTab — temporary tab grant, user gesture.
- https://developer.chrome.com/docs/extensions/reference/api/storage — session memory storage.
- https://developer.chrome.com/docs/extensions/reference/api/sidePanel — optional side panel.
- https://developer.chrome.com/docs/extensions/develop/security-privacy/stay-secure — narrow permissions and validate sender.
- https://vite.dev/guide/ — Node version requirements.
- https://render.com/docs/deploy-fastapi ; https://render.com/docs/free — free instance restarts/cold starts and ephemeral local filesystem. Demo only; no permanent citizen vault or production guarantees.

## 4. Competitor positioning (not a novelty guarantee)

Previous research leads to recheck if needed: Formiqo (https://formiqo.online/), ApplyN (https://www.applyn.in/), FormsPilot (https://formspilot.in/), Sahayak (https://github.com/ShibamKhadanga/sahayak). These are adjacent tools for document preparation / autofill. No assumption that their features are absent or that code is reusable; inspect licence and source if borrowing, attribute required notices, do not depend on commercial extension APIs without verified access. Proposed value: Tamil-first operator job preparation with source-backed requirements, quality-preserving actual file processing, field evidence, mismatch resolution and one approved browser handoff. Validate with actual benchmark, not marketing claims of world's first.
