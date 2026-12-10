# Supabase Backend Setup & Deployment Guide

## 1. Architecture Overview
- **Database Migration:** `supabase/migrations/20261208000001_create_submissions_and_admins.sql`
  - `public.submissions`: Stores all form submissions, program inquiries, consent wording/version, server timestamps, status, and internal notes.
  - `public.admin_users`: Stores approved administrator user IDs (`auth.users.id`) and emails.
  - `public.submission_rate_limits`: Tracks hashed IP request counts for server-side rate limiting.
- **Submission Handler:** `supabase/functions/submit-lead/index.ts`
  - Validates every form type (`quick-contact`, `start-company`, `dispatch`, `lease-on`, `contact`), conditional fields, consent, honeypot, rate limits, and idempotency `submission_token`.
- **Frontend Integration:** `config.js` and `app.js`
  - Uses only the public `publishableKey` (`sb_publishable_...`) and posts to the `submit-lead` Edge Function.
- **Admin Dashboard:** `admin.html` and `admin.js`
  - Protected by Supabase Auth + `public.admin_users` RLS verification.

## 2. Adding an Approved Administrator
1. Create the user in **Supabase Dashboard → Authentication → Users → Add user** (email + password, or invite).
2. Copy the user's UUID from Authentication → Users, then run in **SQL Editor**:
   ```sql
   INSERT INTO public.admin_users (user_id, email, role)
   VALUES ('<AUTH_USER_UUID>', '<ADMIN_EMAIL>', 'admin');
   ```
3. Sign in at `admin.html`.

## 3. Production Edge Function Secrets
Set `ALLOWED_ORIGINS` and `RATE_LIMIT_SALT` in **Supabase Dashboard → Edge Functions → Secrets** (or via Supabase CLI `supabase secrets set`):
- `ALLOWED_ORIGINS=https://yourdomain.com,https://www.yourdomain.com`
- `RATE_LIMIT_SALT=<random-secret>`

(`SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` are automatically injected by Supabase Edge Functions.)
