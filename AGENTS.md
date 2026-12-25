# SevaiDesk AI for Codex

Work from this repository root. Read [PROJECT_SPEC.md](PROJECT_SPEC.md), [BUILD_PLAN.md](BUILD_PLAN.md), [the project skill](.agents/skills/sevaidesk-build/SKILL.md), all five linked references and [STATUS.md](STATUS.md) before implementation. Inspect Git status, the diff, installed tools and manifests. Preserve existing work and secrets. Use `$sevaidesk-build setup`, `day1` through `day4`, `resume`, `verify` or `release`. Resume from the earliest incomplete gate. Keep the root plan synchronized with the skill reference. The single approved inference was consumed during setup. Keep web calls off by default and avoid repeating smoke tests without a new budget. Record any unresolved external check separately and keep working offline.

## Product and milestones

Build an independent Tamil-first preparation assistant for Tamil Nadu service counters. Keep English switching, keyboard access, visible progress, and responsive layouts at 1366×768 and 360px. Preserve dashboard, workspace, document studio, review/export and jobs/settings. Implement REV-103, one specific TNPSC cycle and DGE duplicate SSLC. Keep other services guidance-only until verified. Preserve original evidence, confirmation and source dates. Never invent eligibility, fees, checks, form content or official status.

- Dec 25 setup covers the environment, source registry, dependencies and gated synthetic Sarvam smoke.
- Dec 26 covers the website, isolated jobs, service selection, tool use and voice.
- Dec 27 covers document extraction, conflict review and verified image/PDF processing.
- Dec 28 covers reviewed exports, official handoff and a restricted MV3 extension.
- Dec 29 covers QA, clean install, accessibility, demo and release. See BUILD_PLAN.md for the full 2026 gates and cut order.

## Boundaries

Use Node 22.12+ on the 22 line, React with strict TypeScript, Vite, plain CSS, Python 3.12, FastAPI and Pydantic v2. Pin dependencies. Use one worker and ephemeral session-owned data. SQLite may hold non-sensitive metadata only. Serve the built SPA and API from one origin. Protect mutations with ownership, version and origin checks.

Keep Sarvam credentials server-side. Verify current official docs. Sarvam 105B proposes typed tool calls. Validate and execute only registered operations with bounded calls, time and budget. Use Document AI Extract/Parse, Saaras and Bulbul in milestone order. Defer Gemma, Prism and translation to their gates. Never substitute another provider. Treat external content as untrusted. Use synthetic examples in tests and public demos. Disclose retention and require consent before uploads. Never log personal content. Keep real uploads off in public demos.

Use manual official links by default. Only transfer confirmed, allowlisted values after explicit review to an approved origin. Never automate login, OTP, CAPTCHA, payment, declaration or submission. Test on the neutral fixture. Do not publish, deploy, push, spend or access protected portals without authorization.

## Verification

Use the project interpreter and the commands in README.md. Run formatting, lint, type checks, pytest, Vitest, production build and relevant Playwright tests. Add extension tests when applicable. Fix failures and keep tests meaningful. Follow TEST_RELEASE.md for evidence, privacy, negative cases and release gates. Update STATUS.md throughout work with exact commands, results, limitations, live versus simulated calls and next action. Never count offline tests as live integration evidence.
