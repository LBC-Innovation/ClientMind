# Deploying Client Mind (Vercel + Supabase)

The hosted app is one static page (`dist/index.html`) built by `npm run build`.
Staff sign in with email and password; each client is a row in Supabase, and
Row Level Security lets only people on the staff list read or write anything.

## 1. Supabase

**Project creation, "Data access":**

| Setting | Choice | Why |
|---|---|---|
| Enable Data API | **On** | The app talks to the database through it |
| Grant API access to new tables automatically | **Off** | The migration grants exactly what the app needs, and nothing to signed-out visitors |
| Enable RLS on new tables automatically | **On** | A safety net for any table added later |

**After the project exists:**

1. **Create the tables.** SQL Editor → paste all of
   `supabase/migrations/20261214000000_client_mind.sql` → Run.
2. **Turn off public sign-ups.** Authentication → Sign In / Providers →
   untick **Allow new users to sign up**. Leave Email enabled.
3. **Create each staff login.** Authentication → Users → Add user → Create new user,
   with **Auto Confirm User** ticked. Each person can change their password later.
4. **Put them on the staff list.** In the SQL Editor (lower-case emails):
   ```sql
   insert into public.staff (email, name) values
     ('you@lbcinnovation.com', 'Your Name');
   ```
   A login that isn't on this list sees "No access yet" and can't read anything.
5. **Copy two values** from Project Settings → API Keys / Data API:
   the **Project URL** (`https://<ref>.supabase.co`) and the **publishable key**
   (`sb_publishable_...`). Both are safe in the browser. Never use the secret
   (`sb_secret_...`) or `service_role` key; the build refuses them.
6. Optional: Advisors → Security Advisor should show no errors.

## 2. Vercel

1. Add New → Project → import `LBC-Innovation/ClientMind`.
2. Framework preset **Other**. Build settings come from `vercel.json`
   (`npm ci`, `npm run build`, output `dist`).
3. Environment variables (Production and Preview):
   - `SUPABASE_URL` = the Project URL
   - `SUPABASE_PUBLISHABLE_KEY` = the publishable key

   The build fails on Vercel if either is missing, so a browser-only copy can't go live by mistake.
4. Deploy, sign in, and use **load the three sample clients** if you want the demo data.

## Notes

- **Saving:** changes save about half a second after each edit (the top bar shows
  Saving… / Saved / Not saved, retrying). If two people edit the same client at the
  same moment, the later save wins for that client.
- **Present mode** needs a signed-in staff member; there are no public client links yet.
- **Import data** adds or replaces clients by ID; it never deletes other clients.
  Reset sample data only exists in the offline demo.
- **Offline demo:** `npm run build` with no Supabase variables writes
  `client-mind-poc.html`, which saves in the browser as before.
- **Local hosted build:** `SUPABASE_URL=... SUPABASE_PUBLISHABLE_KEY=... npm run build`,
  then serve the folder (`python3 -m http.server 8790`) and open `/dist/`.
