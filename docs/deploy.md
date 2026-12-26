# Put SevaiDesk online with Vercel

The project is ready for Vercel: `vercel.json` builds the site and runs the API. You need a free Vercel account. Run each command in PowerShell from the project folder. `npx.cmd` is used because Windows often blocks plain `npx` in PowerShell.

## 1. Sign in

```powershell
npx.cmd vercel@latest login
```

A browser page opens. Approve the sign-in there.

## 2. Publish

Create the project and connect this folder to it (first time only):

```powershell
npx.cmd vercel@latest project add sevaidesk-ai
```

```powershell
npx.cmd vercel@latest link --yes --project sevaidesk-ai
```

Then publish:

```powershell
npx.cmd vercel@latest deploy --prod --yes
```

The last line shows your link. Open it, then open the same link with `/api/health` at the end. You should see `"ok":true,"ai":"off","services":50`.

Everything except AI works now. Your Sarvam key is not uploaded, because `.vercelignore` leaves out `.env`.

## 3. Turn on AI (optional)

Anyone with the link could otherwise spend your credits, so AI needs two values: your key and a code that you choose. Each command asks you to paste the value.

```powershell
npx.cmd vercel@latest env add SARVAM_API_KEY production
```

```powershell
npx.cmd vercel@latest env add DEMO_ACCESS_CODE production
```

Publish again so that they take effect:

```powershell
npx.cmd vercel@latest deploy --prod --yes
```

Visitors see a box for the access code. Give the code only to judges and testers. With a key but no code, AI stays off.

**Spending.** `AI_BUDGET_INR` (default 10) is an estimate that each server copy keeps for itself. Vercel can run several copies and restarts them, so it does not cap your total. Watch the balance in the Sarvam dashboard and remove the key after the event.

## 4. Take it down

```powershell
npx.cmd vercel@latest project ls
```

```powershell
npx.cmd vercel@latest project rm sevaidesk-ai
```

## If something goes wrong

| What you see | What to do |
|---|---|
| The link asks visitors to sign in to Vercel | Use the production link, or turn off Deployment Protection in the project settings |
| `/api/health` shows an error | Run `npx.cmd vercel@latest logs <your link>` |
| `"ai":"off"` after step 3 | Check that both values exist for Production, then publish again |
| `"ai":"locked"` | This is correct. Enter the access code in the app |
| `"ai":"budget"` | The spending limit was reached. Raise `AI_BUDGET_INR` and publish again |
