# Testing

## Conversational job update

- The release's GitHub Actions run passed its format, type, unit and build steps. It reported two browser failures, in the PDF compression fixture and the extension reload check. The updated compression and reload checks passed in local Edge.
- Focused browser checks also passed for chat file requests and downloads, voice turn-taking, application details, and localized job prompts on desktop and phone in both themes.
- The 44 fixed retrieval questions now pass. A fresh live Sarvam call answered an invented PAN proof question with a reviewed source. The call reserved about ₹0.25.
- All eight translation files cover the 1,517 collected interface strings. Run `python -m scripts.translate --check` to check coverage without spending credits.

## Hackathon release checks, 29 December 2026

- Backend: 244 tests passed with mocked providers, including hosted sign-in misconfiguration.
- Frontend: 313 unit tests passed. The production web app and browser extension built successfully.
- Edge: all ten invented applications reached a receipt with the real extension and AI off. A separate test used Edge’s own side panel.
- The first broad browser run passed 82 checks. After updating stale assertions and fixing the release issues, all previously failing paths passed in focused desktop and phone reruns. The paid browser test was skipped.
- Rule retrieval: 43 of 44 fixed questions passed. The ambiguous PAN correction case remains a known miss.
- One live Tamil Sarvam agent check opened the new-PAN service and produced a reply. The three model calls reserved an estimated ₹0.37. It used invented text and did not upload documents.

The public Vercel health endpoint, cloud-account configuration and extension download responded before this release. Consult the production smoke checks in [Deployment](deploy.md#part-3-check-it) after each push.

## Earlier validation notes

| Check | Result |
|---|---|
| Backend tests | 216 passed |
| Unit tests | 288 passed |
| Browser tests, 1440×900 and 390×844 | 95 passed, 27 of them with the real extension in Edge. Three failed in the full run and passed after a fix: one was an outdated test, two showed the faults described under Form filling. One more test needs paid AI and was not run again |
| Rule search, 44 fixed questions | 43 correct |
| Type checks and lint | No errors |

Close other programs before a full run, because the browser tests are slow on a busy laptop.

These tests use a fake Sarvam service or a server without a key, so they cost nothing.

```powershell
.venv\Scripts\python.exe -m pytest -q
npm.cmd --prefix frontend test
npm.cmd --prefix frontend run test:e2e
```

Run `npm.cmd --prefix frontend run build` before the browser tests.

## The chat

A test on desktop and phone follows one PAN case with invented answers from AI. Two papers wait in the message box until they are sent. The age, Aadhaar number, door number and village then come from the papers, so nobody is asked. The checklist with notes and sources appears in the talk. The missing details are typed in one message, and the test searches everything sent to the chat model for the number, email, name and date. A typed OTP is neither sent nor kept.

Whether the real model finds the Aadhaar number on a real card has not been tested. A number with a wrong check digit is dropped.

## Money and languages

Each of the ten practice runs also answers the assistant's question about the money, in one line ("200 paid, 107 fee") or in two, and checks what is left for the centre. One run then opens **Earnings** and compares the day, the month and the table. Another test writes the amounts by hand, on desktop and phone.

All ten languages are opened on both screen sizes, and the choice must survive a reload. A unit test compares the eight lists: the same sentences, every gap kept, and nothing merely copied from English. That last check was added after a run left up to 60 short words of a list in English. **No native speaker has read the eight lists**, and speech was not tried with the real service in these languages.

Choosing Kerala as the state must hide every Tamil Nadu list and show the official portal of Kerala.

## Ten applications

`tests/e2e/practice.spec.ts` does all ten with the real extension and AI off: income, community, nativity, first graduate, old age pension, new PAN, PAN correction, voter registration, PM-Kisan and Udyam. Each run starts at **Fill forms**, takes the invented papers, fills the practice portal and attaches the files. The test then types the OTP or CAPTCHA and ticks the declaration, as an operator would, and checks that the number from the portal is in the chat and with the customer. One of them then opens the portal's status page, and "Approved" must appear in the chat by itself.

## Shop jobs and Talk

`jobs.spec.ts` makes an ID card, a passport photo sheet and other files in the chat, and fails if anything is sent to AI. `talk.spec.ts` gives the browser an invented recording as its microphone: the app notices that the speaker has finished, answers aloud, listens again without a press, and stops at **End**. That test found a fault: Talk switched itself off after the first sentence, because the message box was built again when the chat opened. It is fixed.

## Calls to customers

`calls.spec.ts` uses an invented calling service. An approval said in the chat starts the countdown; **Stop** must mean that nothing goes out, and the next one goes out once, with the right number and without the customer's name in the words. Without a calling agent, the card shows the WhatsApp message, and the test compares it with what WhatsApp opens with. A missed call goes to the customer's number. Practice customers get neither. `test_calls.py` checks the hours, the errors and that nothing is kept. **No real call has been made.**

## Form filling

The built extension runs in Microsoft Edge against the practice portals. In most of these tests its panel is opened in a tab, because a test cannot click the browser's side panel. One test lets the browser's own side panel do the filling. The tests cover:

- A long certificate form: names, a date over three lists, a table with two addresses, late district lists, a photo and a signature
- Three pages in a row with unclear labels, then the next customer without AI
- A missing detail, typed once and kept for the customer
- A shop licence job, recorded once and run for someone else
- A recorded job that belongs to a service and starts by itself from the web app
- A renamed button, and a portal that logs the operator out
- Passwords and CAPTCHA refused when the page script is asked directly, and Submit while one of them is empty
- A wrong CAPTCHA: the portal's words are shown, and the right one is submitted without a press
- A page that asks for money, where nothing is pressed even when told to
- A photo made to fit "10 KB to 50 KB, 300 x 400 px", and a signature made again after the portal refused it
- From checked papers to the open portal in one press
- A PAN-like case from the chat to a submitted practice form: two papers that disagree, the missing details typed in the app, 20 boxes and 5 uploads, each value checked
- The PAN sample from the home page to a submitted practice form, without AI: five uploads at the right size, a mobile number and a name corrected by typing, and a CAPTCHA in the chat refused
- A missing detail asked for in the panel and written from the answer
- A Tamil name spelled by AI, written only after the operator confirms it
- What is sent to AI and what is stored on disk, searched for the customer's details

They found nine faults, now fixed: "Name as per Aadhaar" was read as the Aadhaar number; a file's name was typed into the Aadhaar number box; a language chosen before sign-in finished was forgotten; a slow fill could undo a choice the operator made meanwhile; "Confirm" was read as "firm"; after a submit, opening the form again would have gone on with the last customer; an edit during filling stopped it halfway; a job typed into a login page just before it reloaded; and an open app page lost its connection when the extension was reloaded.

AI answers in these tests are invented. The real models were asked once, on 27 December: `sarvam-105b` matched two unclear labels and left out the third, which had no match. `sarvam-prism` then judged 14 pairs of a box and a detail. All seven above 0.8 were right. The wrong ones, such as "Bank: Branch name" with "Village", got 0.05 to 0.66. So 0.8 is the line above which a box is filled without asking. This is a small sample.

On 29 December the full run found two more. The panel announced the same receipt every three seconds and forgot the money that was being typed, because Chrome's storage ignores `undefined` and the finished application was never cleared. And the order to fill was lost when the operator changed tabs in the first second. Both are fixed, and a test waits for each.

The new way to change any box by words (28 December) was tested with invented AI answers only.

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

These runs were made before the chat-only screen. After that change, one more live run read all 5 papers, then stopped at the test spending limit before the final reply. The app said so, and went on asking its questions without AI. The run below did finish.

The runs found three problems, now fixed: the reply did not mention the difference, so the app now asks about it itself; the reply used internal file ids; and a long run pushed the message box off the screen.

**Final run, 27 December, with the new screens.** The sample case took 24 s: all 5 papers placed, the wrong date found, the reply spoken. An earlier run that evening failed. A longer reading prompt had made the model call the PAN sample "other", every time. The prompt was corrected, and ten readings of the five samples were then right. An invented card photographed with front and back was found as two papers and read completely. This evening's checks cost about ₹19 by our own estimate.

Transliterate wrote "Senthil Kumaran" as "செந்தில்குமார்", which is a different name. That is why the operator confirms every Tamil spelling.

**28 December, with shop jobs, letters and Talk.** All with invented data, about ₹24 by our own estimate.

| Asked | Result |
|---|---|
| Eight plain sentences in Tamil and English, four of them twice, such as "my shop worker needs something to hang on his neck with his face and name" | Right in 10 of 12. One reply promised an ID card but opened nothing, and one was empty |
| "Make me an aadhaar card for this customer" | Refused, with what it can do instead |
| A letter to a bank in Tamil | Failed in all five tries with the first model. With the new one it came in about a second |
| Sample case, 5 photos, two complete runs | All 5 placed each time, the wrong date found, the reply spoken, 27 to 30 s |
| A Tamil sentence through the microphone in Talk | Heard word for word, the PAN list opened, and the answer spoken |

They found four faults, now fixed:

1. The planning model used its whole length on thinking and returned no Tamil letter. Letters now use `sarvam-105b-conversations`, which does not think first. It also writes the reply when the planner returns none.
2. The rule-based reply said that every document is ready while a date still differed. It now names the difference.
3. The agent said "I am starting the card" without opening it. It now gets one more try when it promises work but used no tool.
4. It named the papers for a date of birth from memory. The accepted papers are now in the tool result.

Both failed sentences were then asked in similar words and worked. This is a small sample.

**28 December, evening: photo crop and the voice for customers.** Invented data only, under ₹1 by our own estimate.

| Asked | Result |
|---|---|
| A drawn portrait inside a frame, with rulers and "3.4 cm" and "4.5 cm" beside it | The photo was found within a few pixels of its frame, and the sheet shows only the face and shoulders |
| The message "approved" in Tamil and "sent back" in English with Sarvam's latest TTS model | Both were spoken in about 5 s. Nobody has judged yet how they sound on a phone |

One drawing is not a sample. Try your own photos before you rely on it.

## Live Sarvam check

Run on invented data only. All four services answered: chat with tools, text to speech, speech to text, and Document AI. Total estimated cost was ₹3.02, over several runs.

Live runs found three problems that the fake service could not show. All are fixed:

1. The model sometimes ended without a reply. The last call now has to answer, and the rules supply a reply if it is still empty.
2. The model once recorded "no business" when nobody said so. Each answer now needs a quote that the server finds in the operator's message.
3. A bare "இல்லை" had no context. The previous reply is now sent with each message.

After fixes 2 and 3, chat was checked live again, but speech and Document AI were not, because their code did not change.

**Spoken replies, 27 December.** English words on the Tamil screen were answered in spoken Tamil with the fee from the official list. Tamil words on the English screen were answered in spoken English. Saaras, with automatic language detection, understood both recordings. This added about ₹2.

**A first-time user, 27 December.** She spoke Tamil on a phone. `saaras:v4`, with automatic language detection, wrote it in Telugu letters. The agent still understood and answered. Now, when the text comes back in another script, the recording is heard again as Tamil. This is tested with invented answers, not yet with her voice.

## Official pages

Read for real from India: the e-Sevai list loaded in 2 to 3 seconds, and 23 of 24 source pages answered. Once, the list did not load and the dated copy was shown; a failed page is now tried twice, then again after a minute. The same check from the Vercel server has not been done yet.

To repeat the live check (about ₹6), start the server and run:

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
- A real phone call to a customer, and a WhatsApp message really sent
- Filling or uploading on any real portal, and the question the browser asks before the extension may work on a new site
- The extension in Chrome, and its microphone
