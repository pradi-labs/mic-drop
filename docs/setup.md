# Day 1 setup (Mon 14 Dec)

The code for day 1 is in the repo. What's left are the steps only a person can do: making the free accounts and pasting keys. Do them in this order. Anything marked **verify** is from memory of how these dashboards looked, so the button names may have moved.

Budget rule: free plans only, no card on file.

## 1. Supabase (about 10 minutes)

1. Sign up at supabase.com and create a project named `mic-drop`. Region: **Mumbai** (closest to you both). Save the database password in your password manager. You won't need it for the app.
2. **Run the schema:** open SQL Editor → New query → paste all of [`supabase/migrations/20261214000000_init.sql`](../supabase/migrations/20261214000000_init.sql) → Run. It should say "Success. No rows returned".
3. **Load prompts and exercises:** new query → paste all of [`supabase/seed.sql`](../supabase/seed.sql) → Run. Check under Table Editor: `prompts` has 20 rows and `exercises` has 20.
4. **Copy two values** from Project Settings → API Keys (**verify** the menu name): the Project URL and the **publishable** key (starts with `sb_publishable_`). Both are safe in a browser. Do **not** copy the secret / service-role key anywhere in `web/`.
5. **Allowed sign-in addresses:** Authentication → URL Configuration.
   - Site URL: `http://localhost:3000` for now. Change it to the Vercel URL after step 3 below.
   - Redirect URLs: add `http://localhost:3000/**`. Add the Vercel URL with `/**` later.
6. **Make the magic link work when it opens in another browser** (Gmail's in-app browser, for example). **Needs your own email sender first:** Supabase now only lets you edit email templates after you set up custom SMTP (Authentication → Emails → SMTP Settings). On the built-in sender the templates are locked. Checked 13 Dec on the live `mic-drop` project.

   - **For now (built-in sender):** sign-in works with Supabase's default link, because `web/src/app/auth/confirm/route.ts` handles both link shapes. The default link only works **in the same browser that asked for it**: ask on your laptop, open on your laptop; ask on your phone, open on your phone. Opening it anywhere else shows "That link has expired".
   - **iPhone home screen app:** it keeps its own cookies, apart from Safari, and email links always open in Safari. So sign-in is by a code: the email carries `{{ .Token }}`, and "Check your email" asks for it (`verifyOtp`). A link opened in a browser that didn't ask for it lands on the sign-in screen with "Type the code from the email instead". Needs the template below; on Supabase's default template there is no code.
   - **Later (with a free SMTP sender such as Resend or Brevo):** go to Authentication → Emails → Magic link or OTP and replace the link in the template with:

     ```
     <a href="{{ .RedirectTo }}?token_hash={{ .TokenHash }}&type=email">Sign in to Mic Drop</a>
     ```

     Better: paste `supabase/templates/magic_link.html` as the body (from the `<div style=...` line down; subject "{{ .Token }} is your Mic Drop verification code") for both Magic link and Confirm signup. It has the code (`{{ .Token }}`), which the home screen app needs, and a link (`{{ .ConfirmationURL }}`) for a laptop. It's kept plain (code first, a text link, no colours) so Gmail files it in Primary, not Promotions. Check Authentication → Providers → Email: "Email OTP length" 6.

     **Verify** by asking for a link on your laptop and opening it on your phone. Custom SMTP also lifts the built-in sender's limit of a few emails an hour (step 7).
7. **Email limits (verify):** Supabase's built-in email sender is meant for testing. It sends only a few emails an hour, and it may only send to people on the project's team. If Prashasti's link never arrives, invite her to the Supabase organisation (Organization → Team), or set up a free SMTP sender later.

## 2. Run it on your laptop

```bash
cd ~/Desktop/LFG/mic-drop/web && cp .env.example .env.local
```

Open `web/.env.local` and paste the Project URL and the publishable key. Then:

```bash
cd ~/Desktop/LFG/mic-drop/web && npm install && npm run dev
```

Open http://localhost:3000. You should land on Sign in. Ask for a link, open it in the same browser (see step 1.6), and you should see Home with "Hey aditya." You'll find your row in the `profiles` table.

## 3. Vercel (about 5 minutes)

1. Sign in to vercel.com with GitHub (Hobby plan). Give Vercel access to the `pradi-labs` org.
2. Add New → Project → import `pradi-labs/mic-drop`.
3. **Root Directory: `web`** (important: the repo holds other folders too).
4. Environment Variables: `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, same values as `.env.local`.
5. Deploy. Copy the `*.vercel.app` URL and add it in Supabase (step 1.5): set it as the Site URL, and add it with `/**` to Redirect URLs.

## 4. Groq (2 minutes, used from Wednesday)

1. Sign up at console.groq.com. Free plan, no card.
2. Create an API key named `mic-drop`. Keep it in your password manager; it goes into the analysis service on Wednesday, never into `web/`.
3. Open the console's Limits page and write down the real free limits for `whisper-large-v3-turbo`, `openai/gpt-oss-120b` and `qwen/qwen3.8-27b` (requests per day, tokens per day, audio seconds per hour). The plan's numbers come from third parties; these replace them.

## 5. Analysis service (Vercel, set up 13 Dec)

Free Hugging Face Docker Spaces now need a paid plan, so the analysis service runs as a second Vercel project, `mic-drop-analysis` (root `analysis/`, https://mic-drop-analysis.vercel.app).

- Its env vars: `ANALYSIS_TOKEN`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` (the `sb_secret_...` key, marked sensitive).
- The web project's env vars: `ANALYSIS_URL` and the same `ANALYSIS_TOKEN`.
- Deploys: automatic on every push to `main` that changes `analysis/` (the project's root directory is `analysis`; other pushes skip the build).

## Day 1 is done when

- [ ] You sign in on your laptop (localhost or Vercel) and see Home.
- [ ] You sign in on your phone using the Vercel URL and see Home.
- [ ] Prashasti signs in on her phone and sees Home with her own name.
- [ ] After both of you have signed in: Authentication → Sign In / Providers → turn off **Allow new users to sign up** (**verify** the name), so nobody else can join.

## What's in the repo for day 1

| Path | What it is |
| --- | --- |
| `web/` | Next.js 16 app: magic-link sign-in, an empty Home, install-to-home-screen manifest and icons, design tokens from `design/tokens.css` |
| `web/src/proxy.ts` | Sends signed-out visitors to Sign in and keeps the login fresh (Next.js 16 renamed `middleware.ts` to `proxy.ts`) |
| `supabase/migrations/` | All 8 tables, security rules, the streak view and the private `recordings` bucket |
| `supabase/seed/*.json` | The 20 prompts and 20 exercises. Edit these, then run `node scripts/build-seed.mjs` to rebuild `seed.sql` |
| `analysis/` | FastAPI analysis service, deployed as the `mic-drop-analysis` Vercel project (see `analysis/README.md`) |

Security rules, in plain words: each person sees only their own rows. The app can create recordings and tap agree or disagree, but only the analysis service can write scores, so nobody can give themselves a 5.

## Practice reminders

In this order. Until step 3 is done, Profile hides the reminder.

1. **Database, before the web app deploys** (Profile reads the new column): run `supabase/migrations/20261223000000_practice_reminder.sql`.
2. **Keys.** On your own machine, run `npx web-push generate-vapid-keys`. Never paste the private one in chat, an issue or git.
   - Vercel, `mic-drop-analysis`: `VAPID_PRIVATE_KEY`.
   - Vercel, the web app: `NEXT_PUBLIC_VAPID_PUBLIC_KEY`.
3. **Redeploy both** Vercel projects, so they pick up the keys.
4. **Supabase, Vault:** add `analysis_url` (the analysis service's address, no slash at the end) and `analysis_token` (the same value as `ANALYSIS_TOKEN`).
5. **Schedule:** run `supabase/migrations/20261223010000_practice_reminder_schedule.sql`.

To pause every reminder: `select cron.unschedule('practice-reminders');`. New keys mean everyone has to turn reminders on again.
