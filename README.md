# DP Pub Crawl App

Internal app for running the Doherty Petri St. Patrick's Day pub crawl:
venue outreach, sign-ups, scheduling, check-in timesheets, money and summaries.

- **Spec:** [docs/spec.md](docs/spec.md). Read it before starting a feature.
- **Project rules:** [CLAUDE.md](CLAUDE.md)

Stack: Next.js 16 (App Router, TypeScript strict), Supabase (Postgres, Auth,
RLS), Tailwind CSS 4 + shadcn/ui, Vitest.

## First-time setup

1. Install Node 24 or newer, then run `npm install`.
2. Copy `.env.example` to `.env.local` and fill in the dev project's URL and
   publishable key (Supabase → Project Settings → Data API / API Keys).
3. Link the Supabase CLI to the dev project and apply the migrations:
   ```
   npx supabase login
   npx supabase link --project-ref <project-ref>
   npm run db:push
   ```
4. In Supabase → Authentication → URL Configuration, set the Site URL to
   `http://localhost:3000` and add `http://localhost:3000/**` as a redirect URL.
5. `npm run dev`, open http://localhost:3000, and sign in with your email.
6. Make yourself director: open `supabase/snippets/bootstrap.sql`, set your
   email, and run it in Supabase → SQL Editor.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Dev server on http://localhost:3000 |
| `npm test` | Unit tests (`src/lib/**/*.test.ts`) |
| `npm run typecheck` | Generate route types, then `tsc` |
| `npm run lint` | ESLint |
| `npm run build` | Production build |
| `npm run db:push` | Apply `supabase/migrations/` to the linked project |
| `npm run db:types` | Regenerate `src/lib/supabase/database.types.ts` |

## Windows notes

- **Run tests with `npm test`, not `npx vitest`.** Git Bash can start in
  `c:\` (lowercase), which makes Vitest load twice and fail with
  `Cannot read properties of undefined (reading 'config')`.
  `scripts/vitest.mjs` fixes the drive letter.
- **Certificate errors on a work network** (`unable to get local issuer
  certificate`): prefix the command with `NODE_USE_SYSTEM_CA=1` (Git Bash) or
  run `$env:NODE_USE_SYSTEM_CA=1` first (PowerShell) so Node trusts the
  Windows certificate store.

## Layout

```
src/app/            routes (login, auth callback, home)
src/lib/            pure, tested business logic (money, timesheets, geofence, envelopes)
src/lib/supabase/   Supabase clients for browser, server and proxy
src/proxy.ts        refreshes the session; sends signed-out users to /login
supabase/migrations SQL migrations (schema + RLS)
supabase/snippets   one-off SQL to run by hand
```
