# Setup guide: Supabase and Vercel

**Live app:** <https://sevaidesk-ai.vercel.app>

| Service | What it does here |
|---|---|
| GitHub | Keeps the code |
| Vercel | Runs the website |
| Supabase | Keeps operator accounts. Never customers |
| Sarvam | The AI. **Each operator adds their own key in the app's Settings** |

You need two values for Vercel: `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY`. Do not put a Sarvam key in Vercel; the hosted app ignores it.

## Part 1: Supabase

### 1. Create the project

1. Open [supabase.com/dashboard](https://supabase.com/dashboard) and sign in.
2. Press **New project**. Name it `sevaidesk` and choose the region **Mumbai** and the **Free** plan.
3. Let it generate a database password, and keep it somewhere private. The app does not need it.
4. Press **Create new project** and wait until the project page opens.

### 2. Create the account table

1. On GitHub, open [`supabase/schema.sql`](../supabase/schema.sql) and press the **Copy raw file** icon.
2. In Supabase, open **SQL Editor** and start a new query.
3. Delete anything in the box, paste, and press **Run**.
4. If a warning appears, confirm it. The file removes public access to the table, which Supabase points out.
5. You should see **Success. No rows returned**. Running it again does no harm.

### 3. Set the website address

1. Open **Authentication → URL Configuration**.
2. Set **Site URL** to `https://sevaidesk-ai.vercel.app` and save.
3. Under **Redirect URLs**, add `https://sevaidesk-ai.vercel.app/api/auth/callback` and save.

### 4. Set up email sign-in

1. Open **Authentication → Sign In / Providers**.
2. For real operator accounts, configure [custom SMTP](https://supabase.com/docs/guides/auth/auth-smtp) and keep **Confirm email** enabled. For an isolated hackathon rehearsal, you can use an operator account you create in the dashboard and verify ahead of time.
3. Open **Email**, set the minimum password length to `10`, and save.

### 5. Copy two values

1. Open **Project Settings → API Keys** and copy the **publishable** key. It starts with `sb_publishable_`.
2. The project URL is `https://YOUR-PROJECT-ID.supabase.co`. The project id is in the address bar, after `/project/`.

Never use the **secret** or `service_role` key.

## Part 2: Vercel

### 6. Connect the repository

Skip this if the project is already in Vercel.

1. Open [vercel.com/new](https://vercel.com/new) and sign in with GitHub.
2. Press **Import** beside `SevaiDeskAI`. If it is missing, give the Vercel app access to it on GitHub.
3. Change no build settings; `vercel.json` has them. Press **Deploy**.

### 7. Add the two values

1. Open the project, then **Settings → Environment Variables**.
2. Add each one for **Production** and save it:

| Key | Value |
|---|---|
| `SUPABASE_URL` | The project URL from step 5 |
| `SUPABASE_PUBLISHABLE_KEY` | The publishable key from step 5 |

### 8. Publish again

New values work only after a new deployment.

1. Open **Deployments**.
2. On the top row press **⋯**, then **Redeploy**, and confirm.
3. Wait until it says **Ready**.

## Part 3: Check it

1. Open [/api/auth/options](https://sevaidesk-ai.vercel.app/api/auth/options). `accounts` should say `cloud`. A 503 means the deployed function does not have both Supabase settings.
2. Open the app and create an account.
3. Sign in with the same account on another device.

## Part 4: Turn on AI, for each operator

1. Create a key at [indus.sarvam.ai](https://indus.sarvam.ai/key-management).
2. In the app, open **Settings**, paste it under **Your Sarvam API key**, and press **Save key**.

The app checks the key with Sarvam. It is kept encrypted in that browser and passes through the server with each request, where it is not stored or logged. AI is paid from that operator's own credits. On another device, add the key again. Without a key, search, the checklists and all file tools still work.

## Part 5: Calls to customers (optional)

The app works without this. Then the operator sends the ready WhatsApp message or gives a missed call. For calls that an AI voice makes by itself, you need an agent and a phone number at Sarvam. Seen in December 2026: about ₹4 a minute, and ₹59 for an Indian number every 30 days. Check the prices there. You pay Sarvam, and Sarvam asks for identity papers (KYC) before it gives a number.

1. Sign in at [indus.sarvam.ai](https://indus.sarvam.ai) and open **Agents**. Press **Create from Scratch**.
2. In SevaiDesk, open **Settings → Calls to customers → Set up** and press **Copy the agent's instructions**. Paste them into the agent's **Instruction** tab.
3. In the agent's settings choose Tamil and English, and a voice. Then press **Commit agent**. Note the version number.
4. Open **⋯ → Copy agent ID**.
5. Open **Deploy → Phone Numbers → Add Connection → Rent from Sarvam**, finish the KYC, and note the number and the connection ID.
6. Open **Settings → API Key** and make a key for the workspace. It is not the key you use for speech and chat.
7. The organisation and workspace IDs are usually in the address bar of the dashboard. If you cannot find them, ask Sarvam support.
8. Type all of these into SevaiDesk and press **Save**. They are kept encrypted in that browser.
9. Change one of your own applications to **Approved** with your own mobile number, and listen to the call.

Call only people who agreed to it. The app calls between 9:00 and 19:00 by itself, and the server refuses calls before 9:00 and after 21:00.

**The voice of the message (optional).** If your Sarvam account may use a newer voice model, set `EXPRESSIVE_TTS_MODEL`, `EXPRESSIVE_TTS_SPEAKER_TA` and `EXPRESSIVE_TTS_SPEAKER_EN` in Vercel, as in step 7, and publish again. Leave them out otherwise. Never write the name of a model that is not public yet into the code, a post or a picture.

## Later

**Updating.** Every push to `main` updates the live app in about a minute. Another branch gets its own preview link.

```powershell
git add -A
git commit -m "Describe the change"
git push
```

**Google button (optional).** Turn on Google under Sign In / Providers. It needs a client ID from the Google Cloud console. The button appears by itself.

**Online accounts on your computer (optional).** Put the same two lines in `.env`.

**The extension.** The site's build also makes `sevaidesk-extension.zip`, which the **Fill forms** page offers. After a change, operators download it again and press **Reload** on the extensions page. If your copy has another address, add it in three places before you build: `APP_ORIGINS` in `frontend/extension/store.ts`, `host_permissions` and `content_scripts` in `frontend/extension/manifest.json`, and the address list in `frontend/extension/background.ts`. Keep the `key` in the manifest: the server accepts only the extension id that follows from it.

**Problems.** In Vercel, open the project and then **Logs**. [/api/health](https://sevaidesk-ai.vercel.app/api/health) should show 50 services. It says `"ai":"off"` there because the key travels only with an operator's own requests. The server runs in Mumbai (`bom1` in `vercel.json`) because some government sites refuse visitors from abroad.
