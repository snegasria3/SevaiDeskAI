# Working on SevaiDesk AI

Product scope is defined by the `sevaidesk-readiness` skill. README.md describes the code.

- Requirements come only from `knowledge/services/*.json`, each with an official source. Never invent one. Use `directory_only` when unsure, and run `python -m scripts.coverage` after a change.
- `backend/official.py` reads official pages live. Show that text as theirs, beside the checklist; it never changes a requirement by itself. Run `python -m scripts.refresh_official` only after a person has reviewed what changed.
- Questions about rules are answered through `search_rules` with a source. After changing it, run `python -m scripts.evaluate`.
- A question that only matters after another answer needs `ask_if`.
- The model may choose tools. Rules, sizes and readiness stay in code.
- The agent page is a conversation only. Open questions and differences come from `frontend/src/lib/nextStep.ts`. The form is at `/prepare`.
- Keep screen text short. Put explanations behind `Info`, the (i) button.
- Every page uses `components/Page.tsx`: a top bar, then content on the same two edges. Rows go in a `.panel`, filters in one `.toolbar`.
- The server stores nothing about customers and never logs request text or keys. A page goes to Sarvam only after consent.
- Sign-in is compulsory. `backend/accounts.py` is the only code that talks to Supabase, with the publishable key. Tokens stay in HttpOnly cookies. Supabase holds operators, never customers.
- On the device, store data only through `frontend/src/lib/vault.ts`, encrypted, for an operator who chose it.
- The planning model gets document kinds and mismatch reasons, never names, dates or file names from papers.
- AI may point out a difference. Only the operator can clear it.
- Every paid call goes through `backend/sarvam.py` and the ledger. Tests must not reach the network.
- Use invented data only. Never print or commit `.env`.
- No portal login, OTP, CAPTCHA, payment or submission.
- Text shown to users needs both languages. Tamil is the default.
