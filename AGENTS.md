# Working on SevaiDesk AI

README.md describes the code. The `sevaidesk-readiness` skill defines document preparation. On 27 December 2026 the owner added customers, a browser extension and form filling, so this file wins where the skill forbids them. The product is for operators only, never for citizens.

- Requirements come only from `knowledge/services/*.json`, each with an official source. Never invent one. Use `directory_only` when unsure, and run `python -m scripts.coverage` after a change.
- `backend/official.py` reads official pages live. Show that text as theirs, beside the checklist; it never changes a requirement by itself. Run `python -m scripts.refresh_official` only after a person has reviewed what changed.
- Questions about rules are answered through `search_rules` with a source. After changing it, run `python -m scripts.evaluate`.
- A question that only matters after another answer needs `ask_if`. A question that a date of birth answers needs `known_by`: `frontend/src/lib/facts.ts` then answers it from the papers, and the operator can change it.
- The model may choose tools. Rules, sizes and readiness stay in code.
- The agent page is a conversation only. Open questions and differences come from `frontend/src/lib/nextStep.ts`. The form is at `/prepare`.
- Keep screen text short. Put explanations behind `Info`, the (i) button.
- Every page uses `components/Page.tsx`: a top bar, then content on the same two edges. Rows go in a `.panel`, filters in one `.toolbar`.
- The server stores nothing about customers and never logs request text or keys. Added papers are read by Sarvam without a question each time (owner, 28 December 2026). The switch "Read papers with AI" in Settings turns that off, and it must be obeyed.
- Sign-in is compulsory. `backend/accounts.py` is the only code that talks to Supabase, with the publishable key. Tokens stay in HttpOnly cookies. Supabase holds operators, never customers.
- On the device, store data only through `frontend/src/lib/vault.ts`, encrypted, for an operator who chose it.
- The chat gets the last lines that were typed or that the model wrote, never the text of pressed buttons, which may hold a name or date. The app never writes a message in the operator's name, except the labelled example in the sample. The screen asks the checklist question; `one_question` in `agent.py` removes a second one from the reply.
- The planning model gets document kinds, mismatch reasons and the names of missing details, never names, dates, numbers or file names from papers.
- The number on an Aadhaar is read once with the rest of the card, so nobody has to type it (owner, 28 December 2026). Its check digit must be right. It goes only to the operator's browser.
- Attached files wait in the message box until the operator sends them.
- Details typed in the chat are taken out by `frontend/src/lib/chatDetails.ts` before AI gets the message. A line with an OTP, password or CAPTCHA goes nowhere.
- When a service opens, `components/Brief.tsx` puts its checklist into the talk, with short notes, cost and official sources.
- `matching` and `fees` in a service file hold only what an official page says. Where it is silent, say so. A difference stops nothing only when the rule is `free`.
- `frontend/src/lib/formDetails.ts` lists what forms usually ask. These are not requirements. The operator types them in the chat or fills a form.
- AI may point out a difference between papers. Only the operator can clear it. A third reading may settle how one page was read.
- On the hosted app AI runs only on the key an operator adds in Settings (owner, 28 December 2026). A key in `.env` serves this computer only, for development.
- Every paid call goes through `backend/sarvam.py` and the ledger. Tests must not reach the network.
- Use invented data only. Never print or commit `.env`.
- The extension fills boxes and presses "Next". Passwords, OTP, CAPTCHA, declarations and payment always belong to the operator. `frontend/extension/page.ts` refuses them in code, so no plan, job or model can do them.
- Submit (allowed by the owner on 27 December 2026) is pressed only after the operator filled every box that is theirs, or said "submit". The form is read back first, a countdown can be stopped, and nothing is pressed on a page that asks for money.
- A detail that AI worked out, such as a name in Tamil letters, is `guessed` until the operator confirms it. Passwords are never read, recorded or stored.
- The extension keeps customers in memory only (`chrome.storage.session`). The web app's vault is their one home. Saved forms and jobs hold box names, never a customer's details.
- To match boxes, AI gets the words on the form and the names of the details, never their values.
- **Fill on the portal** is the operator's go-ahead, so the extension fills the first real form in that tab by itself (`auto` in `store.ts`).
- What the operator says beside a form is read by `frontend/src/lib/spoken.ts` first. Only sentences it does not understand go to AI, with long numbers replaced by marks (`hideNumbers`). A sentence about a password, OTP or CAPTCHA goes nowhere.
- The PAN trial (`panTrial` in `samples.ts`, `job.trial`) must work without AI and never offer a real portal.
- Test form filling only on the practice portals in `frontend/public/practice`. They must look invented and say so.
- Text shown to users needs both languages. Tamil is the default.
