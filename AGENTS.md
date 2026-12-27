# Working on SevaiDesk AI

Product scope is defined by the `sevaidesk-readiness` skill. README.md describes the code.

- Requirements come only from `knowledge/services/*.json`, each with an official source. Never invent one. Use `directory_only` when unsure, and run `python -m scripts.coverage` after a change.
- `backend/official.py` reads official pages live. Show that text as theirs, beside the checklist; it never changes a requirement by itself. Run `python -m scripts.refresh_official` only after a person has reviewed what changed.
- The model may choose tools. Rules, sizes and readiness stay in code.
- The agent page is a conversation only. Open questions and differences come from `frontend/src/lib/nextStep.ts`. The form is at `/prepare`.
- Keep screen text short. Put explanations behind `Info`, the (i) button.
- Every page uses `components/Page.tsx`: a top bar, then content on the same two edges. Rows go in a `.panel`, filters in one `.toolbar`.
- The server stores nothing about customers and never logs request text or keys. A page goes to Sarvam only after consent.
- On the device, store data only through `frontend/src/lib/vault.ts`, encrypted, for a signed-in operator who chose it. Guests leave nothing behind.
- The planning model gets document kinds and mismatch reasons, never names, dates or file names from papers.
- AI may point out a difference. Only the operator can clear it.
- Every paid call goes through `backend/sarvam.py` and the ledger. Tests must not reach the network.
- Use invented data only. Never print or commit `.env`.
- No portal login, OTP, CAPTCHA, payment or submission.
- Text shown to users needs both languages. Tamil is the default.
