# Testing

Last full run: 27 December 2026, Windows 11.

| Check | Result |
|---|---|
| Backend tests | 106 passed |
| Unit tests | 75 passed |
| Browser tests, 1440×900 and 390×844 | 56 passed, 9 of them with the real extension in Edge |
| Rule search, 44 fixed questions | 43 correct |
| Type checks and lint | No errors |

These tests use a fake Sarvam service or a server without a key, so they cost nothing.

```powershell
.venv\Scripts\python.exe -m pytest -q
npm.cmd --prefix frontend test
npm.cmd --prefix frontend run test:e2e
```

Run `npm.cmd --prefix frontend run build` before the browser tests.

## Form filling

The built extension runs in Microsoft Edge against the practice portals. In these tests its panel is opened in a tab, because a test cannot click the browser's side panel. The tests cover:

- A long certificate form: names, a date over three lists, a table with two addresses, late district lists, a photo and a signature
- Three pages in a row with unclear labels, then the next customer without AI
- A missing detail, typed once and kept for the customer
- A shop licence job, recorded once and run for someone else
- A renamed button, and a portal that logs the operator out
- Passwords, CAPTCHA and Submit refused when the page script is asked directly
- What is sent to AI and what is stored on disk, searched for the customer's details

They found five faults, now fixed: "Confirm" was read as "firm"; after a submit, opening the form again would have gone on with the last customer; an edit during filling stopped it halfway; a job typed into a login page just before it reloaded; and an open app page lost its connection when the extension was reloaded.

AI answers in these tests are invented. **How well the real model matches boxes has not been measured**, because the Sarvam key on the test computer is refused.

## Sign-in

An invented Supabase answers in these tests. They check that every working request is refused without a session, that cookies are hidden from scripts, that a copied cookie stops working after signing out, that password guessing is stopped after eight tries, that a Google link opened in another browser fails, and that errors never repeat what was typed. That last test found a real fault: a refused sign-up sent the password back in the error message. It is fixed.

`supabase/schema.sql` was run twice in a throwaway Postgres. A signed-in person could open and delete only their own account. Reading or changing the table directly was refused. **It has not been run on a real Supabase project yet, and Google sign-in has not been tried for real.**

## Rule search

The first version was adjusted on 28 questions until all were right. On 16 fresh questions it then got 11. When no single rule stands out, the agent now receives the whole short checklist of that service. With both sets together 43 of 44 are right. The one miss asks about a PAN correction but only says "PAN". This measures what reaches the model, not what the model then says.

The answers of the real model with this search have not been checked: the Sarvam key on the test computer was refused that evening.

## Finding the page in difficult photos

Six invented photos with known page corners were sent to three vision models. The error is the worst corner's distance from its true place, as a share of the photo size.

| Model | Worst corner error |
|---|---|
| `deepseekv4.1-flash-1214` (used) | 0 to 1.5% |
| `gemma4` | 3 to 20% |
| `glm5.3-flash` | about 20% |

The photos were: a tilted page on wood, a white page on a white table, a sideways page, a page with a strong shadow, a Tamil page on patterned cloth, and an ID card. The chosen model also gave the right direction for all six. It misread one Tamil name by one letter, which is why each page is read a second time by Document AI. Six drawn photos are a small sample; real photos may do worse.

## The agent with real AI

| Case | Time | Estimated cost | Result |
|---|---|---|---|
| Built-in sample, 5 photos, run twice | 27 to 29 s | ₹4.43 | All 5 placed, wrong date found, 5 of 6 items ready, reply spoken |
| Shadowed page, Tamil page on cloth, ID card, message in Tamil | 37 s | ₹3.49 | 2 placed, the card left for the operator, 3 differences found |
| "Give the package, and a note in Hindi" | 5 s | ₹0.61 | Package waiting for approval, Hindi note shown |

These runs were made before the chat-only screen. After that change, one more live run read all 5 papers, then stopped at the test spending limit before the final reply. The app said so, and went on asking its questions without AI. The final reply with the new screen has not been checked live yet.

The runs found three problems, now fixed: the reply did not mention the difference, so the app now asks about it itself; the reply used internal file ids; and a long run pushed the message box off the screen.

## Live Sarvam check

Run on invented data only. All four services answered: chat with tools, text to speech, speech to text, and Document AI. Total estimated cost was ₹3.02, over several runs.

Live runs found three problems that the fake service could not show. All are fixed:

1. The model sometimes ended without a reply. The last call now has to answer, and the rules supply a reply if it is still empty.
2. The model once recorded "no business" when nobody said so. Each answer now needs a quote that the server finds in the operator's message.
3. A bare "இல்லை" had no context. The previous reply is now sent with each message.

After fixes 2 and 3, chat was checked live again, but speech and Document AI were not, because their code did not change.

**Spoken replies, 27 December.** English words on the Tamil screen were answered in spoken Tamil with the fee from the official list. Tamil words on the English screen were answered in spoken English. Saaras, with automatic language detection, understood both recordings. This added about ₹2.

## Official pages

Read for real from India: the e-Sevai list loaded in 2 to 3 seconds, and 23 of 24 source pages answered. Once, the list did not load and the dated copy was shown; a failed page is now tried twice, then again after a minute. The same check from the Vercel server has not been done yet.

To repeat the live check (about ₹5), start the server and run:

```powershell
$env:LIVE_SARVAM=1; $env:E2E_URL="http://localhost:8200"; npm.cmd --prefix frontend run test:e2e -- live --project desktop
```

## Live site

The first deployment showed the pages but its API failed, because Vercel installed packages from `pyproject.toml`, which lists none. That file is now left out of the upload, so Vercel uses `requirements.txt`. To test the live site again:

```powershell
$env:E2E_URL="https://sevaidesk-ai.vercel.app"; npm.cmd --prefix frontend run test:e2e
```

## Not tested

- Real customer documents or real phone photos
- Real microphones in a noisy shop, or real operators
- Firefox and Safari
- An independent security review of sign-in and the encrypted cases
- Filling or uploading on any real portal, and the question the browser asks before the extension may work on a new site
- The extension in Chrome, and its microphone
