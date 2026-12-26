# Working on SevaiDesk AI

Product scope is defined by the `sevaidesk-readiness` skill. README.md describes the code.

- Requirements come only from `knowledge/services/*.json`, each with an official source. Never invent one. Use `directory_only` when unsure, and run `python -m scripts.coverage` after a change.
- `backend/official.py` reads official pages live. Show that text as theirs, beside the checklist; it never changes a requirement by itself. Run `python -m scripts.refresh_official` only after a person has reviewed what changed.
- The model may choose tools. Rules, sizes and readiness stay in code.
- Customer files and values stay in the browser. Do not add storage, accounts, history or logging of request text.
- Every paid call goes through `backend/sarvam.py` and the ledger. Tests must not reach the network.
- Use invented data only. Never print or commit `.env`.
- No portal login, OTP, CAPTCHA, payment or submission.
- Text shown to users needs both languages. Tamil is the default.
