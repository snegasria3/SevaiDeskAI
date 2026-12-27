# Deployment

**Live app:** <https://sevaidesk-ai.vercel.app>

Run the commands below in PowerShell from the project folder. `npx.cmd` is used because Windows often blocks plain `npx`.

## Update the site automatically

Do this once:

1. Open [Vercel login connections](https://vercel.com/account/settings/authentication) and connect GitHub.
2. Connect the repository:

   ```powershell
   npx.cmd vercel@latest git connect --yes
   ```

   If it says that Vercel cannot access the repository, install the [Vercel app for GitHub](https://github.com/apps/vercel), allow `SevaiDeskAI`, and run the command again.

After that:

| You push to | Result |
|---|---|
| `main` | The live app updates in about a minute |
| Any other branch | Vercel makes a separate preview link |

A commit alone changes nothing online. It must be pushed:

```powershell
git add -A
git commit -m "Describe the change"
git push
```

## Turn on online accounts

Until this is done, sign-in is still required, but each account exists only in one browser.

1. Create a free project at [supabase.com](https://supabase.com/dashboard), region Mumbai.
2. Open **SQL Editor**, paste all of [`supabase/schema.sql`](../supabase/schema.sql), and press **Run**.
3. Open **Authentication → URL Configuration**. Set the Site URL to `https://sevaidesk-ai.vercel.app` and add the redirect URL `https://sevaidesk-ai.vercel.app/api/auth/callback`.
4. Open **Authentication → Sign In / Providers → Email**. Set the minimum password length to 10. Supabase's own email service is only for trying things out and does not write to everyone. For the hackathon, turn **Confirm email** off, or connect your own email service.
5. Copy the project URL and the **publishable** key from the API settings. Never use the secret key here.

```powershell
npx.cmd vercel@latest env add SUPABASE_URL production
```

```powershell
npx.cmd vercel@latest env add SUPABASE_PUBLISHABLE_KEY production
```

Then publish again. To use the same accounts on your computer, put both lines in `.env` too.

**Google button (optional).** Turn on Google under Sign In / Providers. It needs a client ID from the Google Cloud console. The button appears by itself.

## Turn on AI

Your Sarvam key stays in `.env` and is never uploaded. Add it to Vercel, with an access code that you choose. Each command asks for the value.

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

With a key but no code, AI stays off. Visitors enter the code on the home page or in Settings.

Without either, a visitor can still use AI by adding their own Sarvam key in Settings. That spends their credits, not yours.

**Spending.** `AI_BUDGET_INR` (default 10) is an estimate that each server copy keeps for itself. Vercel can run several copies and restarts them, so it does not cap your total. Watch the balance in the Sarvam dashboard, and remove the key after the event.

## Check it

Open [/api/health](https://sevaidesk-ai.vercel.app/api/health). `services` should be 50.

| `ai` value | Meaning |
|---|---|
| `off` | The key or the code is missing |
| `locked` | Working. Enter the access code |
| `live` | Working, and the code was accepted |
| `budget` | The spending limit was reached |

On the income certificate page, the official panel should say "Live". The server runs in Mumbai (`bom1` in `vercel.json`) because some government sites refuse visitors from abroad.

For errors, run `npx.cmd vercel@latest logs`. To publish without GitHub, run `npx.cmd vercel@latest deploy --prod --yes`.

## The extension

The site's build also makes `sevaidesk-extension.zip`, which the **Fill forms** page offers. After a change, operators download it again and press **Reload** on the extensions page.

If your copy has another address, add it in three places before you build: `APP_ORIGINS` in `frontend/extension/store.ts`, `host_permissions` and `content_scripts` in `frontend/extension/manifest.json`, and the address list in `frontend/extension/background.ts`. Keep the `key` in the manifest: the server accepts only the extension id that follows from it.

## Deploy your own copy

```powershell
npx.cmd vercel@latest login
npx.cmd vercel@latest project create my-sevaidesk
npx.cmd vercel@latest link --yes --project my-sevaidesk
npx.cmd vercel@latest deploy --prod --yes
```
