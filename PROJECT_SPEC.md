# SevaiDesk AI product specification

## Purpose

Help a Tamil Nadu service counter operator turn a spoken or typed request and supporting evidence into a reviewed preparation package. The operator remains responsible for official review, authentication, declarations, payment, submission and receipts. SevaiDesk is independent of the government. [STATUS.md](STATUS.md) records what actually works. This specification describes the target.

## Operator journey

1. Start a customer session on the dashboard. Display the independent status, demo mode, service support level, recent jobs without names, official links and extension availability.
2. Collect explicit consent. In the workspace record a short Tamil request with a visible timer, allow stopping, playback, transcript correction and confirmation. Offer typed input throughout. Clarify unknown or ambiguous services and let the operator correct the selection.
3. Retrieve only the relevant dated official sources and conditions. Each rule cites its section, page or cycle. Keep mandatory, optional, alternative, conditional and unknown evidence distinct. Do not guess fees, deadlines, eligibility or file sizes.
4. Accept a bounded batch of documents. Keep immutable originals. Extract one record at a time, retain source page, original text, candidates, supplied confidence and operator confirmations. Compare relevant names, dates and addresses conservatively. Show initial variations for review. For conflicts show both sources and verified correction options, or explicitly say guidance is unavailable.
5. In the studio inspect rotation, framing, brightness, blur, format, pixels and bytes. Allow reviewed crop and resize with aspect ratio preserved. Show retake guidance when quality is uncertain. Verify actual encoded files and PDF pages. Preserve signatures, attestations, seals, live-capture requirements and digital signatures. Never generate replacement facts or pad file sizes.
6. Edit draft values and show their evidence and state. Review blockers, warnings, verified checks and remaining unknowns. Export a print-ready A4 draft and ZIP with the actual files, source dates and operations. Mark partial exports clearly. Readiness requires resolved mandatory checks. Only reviewed confirmed values may go to an authorized form.
7. Switch or close jobs from jobs/settings. Invalidate stale transfers, revoke temporary access and clean up expired files. Session-only history is sufficient. No permanent citizen vault.

Tamil is the initial interface language. Provide an English switch, visible keyboard focus, 44px controls, labelled fields, screen-reader announcements, accessible errors and retry actions. Target 1366×768 desktop and 360px mobile. Display only events and measurements that actually occurred. No automatic audio playback.

## Delivery order and evidence

| Workflow | Acceptance target |
| --- | --- |
| Income certificate, REV-103 | First complete workflow. A source-backed intake, evidence comparison, review, print and ZIP preparation with a manual link to the official portal. Never create a certificate. |
| TNPSC recruitment | Pin a notification, version and amendments. Apply only the permitted specifications for that cycle. Label expired examples as archived. |
| DGE duplicate SSLC | Check the current procedure and the exact official form. Map only permitted fields and leave declarations, signatures and attestations blank. Use a visibly generic worksheet if verification fails. |
| Guidance and custom mode | Start with verified government links. Review the supplied instructions and confirm extracted rules before processing. Never imply that guidance is supported preparation. |

See [the source registry](knowledge/sources.json) and [service records](knowledge/services). The [TNeGA operator index](https://www.tnesevai.tn.gov.in/Pages/UserManual.aspx) and [Salem district list](https://salem.nic.in/service/e-sevai-services-for-citizens/) corroborate REV-103. The [service list](https://www.tnesevai.tn.gov.in/Pages/ServiceList.aspx) alone does not establish applicability to every customer. Check form versions through [DGE](https://apply1.tndge.org/en/services) and amendments through [TNPSC](https://www.tnpsc.gov.in/).

## Technical boundaries

- React, strict TypeScript and Vite with plain responsive CSS. FastAPI and Pydantic v2 serve a single-origin app with one worker. SQLite holds non-sensitive metadata only. Ephemeral memory and private per-job files hold evidence. Enforce owner, permitted origin, version, expiry and bounded resource use.
- Sarvam 105B selects typed tools. Validate arguments, ownership, permissions and budget before execution. Return observed results to the model when budget allows. Reject arbitrary model-selected code, URLs and paths. Treat all external content as untrusted. Offer a clearly labelled manual route on provider failure.
- [Current model IDs](https://docs.sarvam.ai/api/getting-started/models) checked 25 December 2026. Use [v2 chat](https://docs.sarvam.ai/api/token-factory/chat-completions) with `sarvam-105b`, [Saaras](https://docs.sarvam.ai/api/api-guides-tutorials/models/saaras) with `saaras:v4`, [Bulbul](https://docs.sarvam.ai/api/api-guides-tutorials/models/bulbul) with `bulbul:v3` and an account-tested Tamil voice, and [Document AI](https://docs.sarvam.ai/doc-ai/getting-started/overview) with `sarvam-vision-v1` for Extract and Parse. Reserve Gemma, Prism and translation for later evidence-based enhancements.
- Disclose [Document AI retention](https://docs.sarvam.ai/doc-ai/resources/data-retention) before any transfer. The default is 45 days for uploads and results. Local deletion cannot remove vendor copies. Do not send credentials, unrelated evidence or full identity numbers to a model. No secrets, citizen records, raw transcripts or provider bodies in logs or version control.
- OpenCV and Pillow perform deterministic image operations. Use pypdf and ReportLab for PDF processing and print layouts. Reject unsafe formats and preserve source content. Test Tamil shaping before claiming PDF language support.
- The Chrome Manifest V3 popup uses activeTab, scripting and session storage with a short TTL. Require an explicit handoff, approved origin, field preview and recheck. Block stale, unknown, hidden, nonempty, financial, credential and declaration fields. Test only on a neutral authorized fixture. Government pages default to manual links. Never automate CAPTCHA, OTP, login, payment, submission or navigation.

## Quality and scope

The [architecture contract](.agents/skills/sevaidesk-build/references/ARCHITECTURE.md), [integration notes](.agents/skills/sevaidesk-build/references/SOURCES_AND_MODELS.md), [engineering rules](.agents/skills/sevaidesk-build/references/ENGINEERING_RULES.md) and [test matrix](.agents/skills/sevaidesk-build/references/TEST_RELEASE.md) remain in force. Public demos use unmistakably synthetic fixtures. Include failure and retry cases and reopen exported files. A passing mock cannot establish live compatibility. No deployment or publication without authorization.

Exclude scheme recommendations, exam coaching, nationwide rollout, billing and permanent storage. Keep the first workflow usable when optional features are unavailable.
