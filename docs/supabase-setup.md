# Supabase setup

## Create and configure a project

1. Create a Supabase project and copy its Project URL and publishable key from the project Connect dialog.
2. Copy `.env.example` to `.env.local`, set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, and keep `GEMINI_API_KEY` server-only.
3. In Supabase Authentication, enable email confirmations and configure the site URL plus redirect URLs for `/auth/callback` and `/reset-password` on your local and production origins.
4. Apply `supabase/migrations/202611280001_initial_schema.sql` in the Supabase SQL editor or with the Supabase CLI (`supabase db push`). This creates tables, RLS policies, private buckets, and storage policies.
5. Restart `npm run dev` after changing environment variables.

The app uses the official `@supabase/supabase-js` and `@supabase/ssr` packages. `src/lib/supabase/client.ts` creates the browser client, `server.ts` creates a cookie-backed server client, and Next.js 16 `proxy.ts` refreshes the session. There is no service-role client: all user data and file access uses the authenticated user JWT and database/storage RLS.

## Authentication

Use `/register`, `/login`, `/forgot-password`, and `/reset-password`. Supabase sends email verification and recovery links to `/auth/callback`, which exchanges the PKCE code for a cookie-backed session. Protected workspace paths redirect signed-out visitors to login. Sensitive API routes independently verify the current user. Sign out from the user control at the bottom of the sidebar. Configure SMTP in Supabase for reliable production verification and recovery mail.

When Supabase environment variables are absent, the app keeps its existing browser-local demonstration mode. This mode is not multi-user cloud storage.

## Storage buckets

The migration creates `tender-documents`, `company-documents`, `generated-reports`, and `bid-proposals` as private PDF-only buckets with a 50 MiB object size limit. Storage object names must begin with the authenticated user's UUID. Select, insert, update, and delete policies enforce that first path segment. Use signed URLs for time-limited downloads; never change these buckets to public.

## Existing browser records

Existing IndexedDB records are retained in the browser and are not deleted, but configured accounts read from cloud storage. The app does not yet provide a review-and-import flow, so old browser records will not appear in the cloud workspace automatically. Export or keep a copy of the existing browser data before switching a workspace to Supabase.

Tender rows and their analysis are written through one Postgres function call so they commit or roll back together. Other individual record writes use one database statement; generated report storage removes an uploaded file if its metadata insert fails.

## Validation

Run `npm run lint`, `npx tsc --noEmit`, and `npm run build`. To verify cross-account denial, create two accounts in a configured Supabase project and attempt table reads/writes and storage downloads using each account's authenticated client; database and storage RLS must reject the other account's UUIDs. No project credentials are included in this repository, so live two-account and expired-session checks have not been run here.
