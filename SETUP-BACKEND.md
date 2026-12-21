# Backend setup (Stage 10)

The site works without any of this. Follow these steps only when you want accounts and roles.
**Do not switch accounts on for the public until Stage 14 (privacy, terms for accounts, account deletion, backup restore test) is done.** Use it for testing first.

## 1. Create the project
1. Make a free project at supabase.com. Pick the region closest to your users.
2. Open **SQL Editor**, paste all of `supabase/schema.sql`, and run it once. It creates the tables, the role rules and the audit log.

## 2. Allow sign-in links to come back to your site
In **Authentication > URL Configuration**: set **Site URL** to your site address (for example `https://YOURNAME.github.io/stackpilot/`) and add the same address under **Redirect URLs**. Keep **Email** sign-in on. Leave sign-ups on.
Free plans send a small number of emails per hour. For real use, add your own email sender under **Authentication > SMTP**.

## 3. Connect the site
In **Project Settings > API**, copy the **Project URL** and the **anon public key** into `data/site.json`:
```
"supabaseUrl": "https://xxxx.supabase.co",
"supabaseAnonKey": "eyJ..."
```
The anon key is meant to be public. It is safe only because the database rules in `schema.sql` are on. Never put the `service_role` key anywhere in this repository.
If your Supabase address is not `*.supabase.co`, add it to `connect-src` in the security policy at the top of `index.html`.

## 4. Make yourself the admin
1. Open the site, click **Sign in**, and sign up with your **admin email** (use one separate from your personal email).
2. In the SQL Editor run:
```
update public.profiles set role = 'admin' where id = (select id from auth.users where email = 'YOUR-ADMIN-EMAIL');
```
3. Reload the site. You will be asked to set up two-step sign-in with an authenticator app. Admin powers stay locked until you finish it. Save your authenticator's recovery options.

## 5. Keep it alive and backed up (free plan)
In the repository, **Settings > Secrets and variables > Actions**, add:
- `SUPABASE_URL` and `SUPABASE_ANON_KEY` (for `supabase-keepalive.yml`)
- `SUPABASE_DB_URL` (the **Session pooler** connection string) and `BACKUP_PASSPHRASE` (a long random phrase, saved in a password manager) for `supabase-backup.yml`

Scheduled workflows on a public repository can be switched off after a long time without activity. Run them by hand now and then, or any commit will wake them.
The backup copies your tables, not the sign-in accounts. It is a stop-gap. Paid plans include proper backups.
To read a backup: `openssl enc -d -aes-256-cbc -pbkdf2 -pass env:PASS -in backup.sql.gz.enc | gunzip > backup.sql`

## 6. Check the rules yourself (optional)
`supabase/test_rls.py` runs 45 checks (guests, members, partners, admin with and without two-step sign-in) against a local Postgres. Re-run it whenever you change `schema.sql`.

## What this stage does NOT do
- Brain View is hidden from everyone but a signed-in, two-step admin. The page code is still downloadable, so it is not a secret. What the database protects is the data.
- Partners cannot sign up yet (Stage 12), and there is no approval screen yet (Stage 13). Roles are set by you in SQL for now.
