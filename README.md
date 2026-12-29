# SevaiDesk AI

**A Tamil-first AI workbench for e-Sevai, CSC and digital service counter operators.** Ask about an application, check the papers, prepare files and fill a portal from one workspace.

[Open SevaiDesk](https://sevaidesk-ai.vercel.app) · [Record the demo](docs/demo.md) · [Service coverage](docs/coverage.md) · [Deployment](docs/deploy.md) · [Test evidence](docs/testing.md)

Built for the **Sarvam AI Year-End Hackathon**. The idea came from watching a relative run an e-Sevai counter. A conflicting birth date or an oversized photo can mean a second trip for the customer. SevaiDesk helps the operator catch those problems while the customer is still at the counter.

![SevaiDesk extension filling an invented practice application](docs/images/extension.png)

## Try it

1. Sign in to the [live app](https://sevaidesk-ai.vercel.app). Tamil is the default. The language menu also has English and eight other Indian languages.
2. Open **Fill forms**, download and unzip the extension. In Edge or Chrome, open `edge://extensions` or `chrome://extensions`, enable **Developer mode**, and **Load unpacked** from the extracted `sevaidesk-extension` folder.
3. Choose **New PAN**, then **Fill the practice portal**. Watch the extension fill fields and attach files. Enter the practice CAPTCHA and declaration yourself. The extension reads back the form before submission and then shows the practice receipt.
4. For live AI, add your own Sarvam key under **Settings**. Under **Fill forms → More to try**, open the invented income-certificate sample. It includes two papers with conflicting birth dates. The ten regular practice applications require no AI key.

Try a file job in **Agent** without the extension. For example, attach an invented portrait and say “Resize this photo to 200 × 230 px and under 50 KB,” or attach a PDF and say “Split this PDF. Keep pages 2–3.” The agent asks for any missing input, makes the file in your browser and shows the download. **Photo & PDF** has separate controls for edits that need a visual check, such as redaction.

For a document demo, ask “Draft a formal letter to my school requesting a transfer certificate.” Use invented names to answer the follow-up questions, review the letter, then choose **Prepare letter PDF** to print or download it.

**Fill on the portal** starts ordinary autofill for the selected customer. To replay a routine, record it under **Jobs** in the extension, choose a customer, and select **Run**. The extension pauses at upload fields so you can select the documents yourself. A submitted application's WhatsApp draft follows the app language and includes its reference number and the centre's contact details.

## What the operator sees

| Step | What SevaiDesk does |
| --- | --- |
| Ask | Accepts Tamil, English, or mixed-language requests. Ranked rules come from reviewed service records and carry official links. |
| Check | Asks the question that can stop or redirect the case first. The checklist, fee information and steps follow the answers. |
| Review | With AI reading enabled, compares document readings and flags disagreements. The operator chooses which value to use. |
| Prepare | Uses browser tools to crop, straighten, resize and validate files. Shows the actual output sizes and offers a ZIP. |
| Apply | The extension fills the form and reads it back. Passwords, OTPs, CAPTCHAs, declarations and payment stay with the operator. |
| Follow up | Records portal receipts and can prepare an operator-sent WhatsApp message. Earnings are the shop charge less the official fee. |

The catalogue has **50 entries**. **21** have reviewed checklists: six national and 15 for Tamil Nadu. Elsewhere, operators see the national checklists and any reviewed directory links for their state. See [coverage and sources](docs/coverage.md).

## Sarvam in the workflow

| Capability | Role |
| --- | --- |
| Token Factory | The planner chooses tools, and separate vision models read document pages. |
| Document AI | An additional reading when vision results differ. |
| Saaras and Dictate | Speech input for the operator and the extension. |
| Bulbul | Spoken responses and instructions. |
| Translate, Transliterate and Prism | Customer notes, reviewable Tamil spellings and verification of ambiguous form-field matches. |

Reviewed rules, file specifications and readiness checks run in code. If the planner answers a document-proof question without consulting a source, the app retrieves the reviewed rules and asks it to answer from those. The planner receives document types and missing-field names. Raw pages go to Sarvam when AI reading is enabled. SevaiDesk does not store customer records on its server. Supabase handles operator accounts, and optional customer saving is encrypted on the operator’s device. Sarvam’s [Document AI retention policy](https://docs.sarvam.ai/doc-ai/resources/data-retention) applies to files it processes.

## Run locally

Use Python 3.12 and Node.js 22.12 or newer. From the repository root in PowerShell:

```powershell
py -3.12 -m venv .venv
.venv\Scripts\python.exe -m pip install -r requirements-dev.txt
npm.cmd --prefix frontend ci
npm.cmd --prefix frontend run build
.venv\Scripts\python.exe -m scripts.serve
```

Open <http://localhost:8200> and create a local operator account. Use `.env.example` as a reference for optional local settings. For hosted Supabase sign-in and Vercel deployment, follow [the setup guide](docs/deploy.md).

```powershell
.venv\Scripts\python.exe -m pytest -q backend/tests
npm.cmd --prefix frontend run lint
npm.cmd --prefix frontend test
npm.cmd --prefix frontend run test:e2e
.venv\Scripts\python.exe -m scripts.evaluate
```

## Release scope

SevaiDesk is an independent operator tool. Demonstrations use invented papers and practice portals. Real government portal compatibility, independent security review and an operator pilot remain to be verified. See [test evidence](docs/testing.md) and the [recording checklist](docs/demo.md).

[MIT license](LICENSE)
