# The-Tool — Opportunity Hunter + Ideas App

Find underrated Play Store opportunities, refine them with AI, design them in
Stitch, document them into a full build pack, and export the pack to a zip or
straight to GitHub.

- **Live:** https://app-green-ten-35.vercel.app/
- **Repo:** https://github.com/shahbzshah/The-Tool
- **Stack:** Next.js 14 (App Router) + TypeScript + Tailwind CSS v4, Prisma +
  PostgreSQL (Supabase), NVIDIA AI, Vercel hosting.

## Pipeline

The pipeline is strict — each stage unlocks from the previous one:

```
Hunter → Refine → Design → Docs → Export
```

1. **Hunter** — scan the Play Store by keyword and rank real apps by
   opportunity score (rating, installs, competition gap with gap² weighting
   so hidden gems beat giants). Each opportunity shows a modelled
   **Est. revenue** (paid price × min installs — lifetime gross from paid
   downloads, never monthly, never net). Idea Radar surfaces trending
   Hacker News stories with one-tap AI deep-dives and one-tap Play Store
   scans. A daily watchlist cron scans 12 keywords every morning.
2. **Refine** — chat with AI to sharpen an idea into a Living Idea
   Specification (problem, audience, features, monetisation, open
   questions). The spec updates live from the conversation; the pitch is
   editable in place.
3. **Design** — generate a Stitch prompt from the refined idea (audience,
   monetisation, every feature, locked stack, and a smart colour palette —
   never grey), upload Stitch exports as versions, and run the feature
   coverage audit + design review with AI. Copy-missing-features and
   copy-all-fixes buttons paste straight back into Stitch.
4. **Docs** — generate **19 document kinds** (Refined Brief, PRD, BRD,
   Technical Spec, User Stories, Workflow, Database Schema, API Spec,
   Design System, UI Inventory, Folder Structure, Rules, Architecture,
   Tasks, Decisions Log, Voice Spec, Sync Spec, Master Prompt, Build
   Guide). Technical decisions are locked once (database, frontend,
   backend, auth, speech, sync, hosting) and injected into every doc
   prompt; a deterministic consistency audit flags docs that disagree
   with the lock, with **Fix** buttons on the Docs and Export pages that
   regenerate the disagreeing docs. Any doc can also be viewed, edited
   and saved by hand from the Docs page.
5. **Export** — download the full build pack as a zip (all docs + `.env.example`
   + `.gitignore` + a vendored agent-skills bundle), share a public
   read-only link, or **push the pack to GitHub as a repo** in one commit
   (OAuth connect from the Export page; the connection is shared, pushes
   are owner-scoped; Disconnect is admin-only).

## Platform switch

Every project has a platform: **Android + iOS native** (React Native +
Expo) or **Web application** (Next.js). Switching flips the locked stack
and the frontend/hosting decisions; designs and docs stay but should be
regenerated, and the consistency audit flags docs naming the wrong
platform's framework.

## AI

- **Provider:** NVIDIA only (`https://integrate.api.nvidia.com/v1`).
- **Model:** set in **Settings → NVIDIA Model**. The code default
  (`meta/llama-3.2-11b-vision-instruct`) is retired — if the Settings
  value is ever cleared, AI breaks until a working model is saved again.
  Working model as of Nov 2026: `google/gemma-4-31b-it`.
- **Quota:** 200 AI calls per 24 hours (shared across all accounts).
- **Keys:** Settings values are AES-256-GCM encrypted in the database and
  **win over env vars**; env vars are the fallback.

## Auth & accounts

- Email + password, open signup. Data is owner-scoped: an account only
  sees its own ideas, projects and packs.
- Admin is the owner email (`megahent8@gmail.com`, overridable with the
  `ADMIN_EMAIL` env var). Only the admin can open Settings, reset
  passwords, manage the watchlist keywords, or disconnect GitHub.
- AI error replies name the NVIDIA HTTP status and the model tried, and
  are never saved to chat history.

## Dev login bypass

For development, login can be switched off for a bounded time: set
**Settings → Dev login bypass until** (or the `DEV_NO_AUTH_UNTIL` env var)
to a future ISO date. While it names a future time, signed-out visitors
use the app as the owner; Settings, GitHub, admin routes, share-link
creation and watchlist keyword writes still need a real login. It
switches itself back on when the time passes — clear the field to end it
early. The database value is cached for 60 seconds, so a change takes up
to a minute to take effect.

## Quickstart

```bash
npm install
# Required env (or set them in Settings after first run):
#   DATABASE_URL=postgresql://...   # Postgres — the schema provider is PostgreSQL
#   NVIDIA_API_KEY=...              # powers all AI
# Optional:
#   NVIDIA_MODEL=...                # e.g. google/gemma-4-31b-it
#   AUTH_SECRET=...                 # auto-generated and stored in the DB if unset
#   ADMIN_EMAIL=...                 # defaults to megahent8@gmail.com
npx prisma generate && npx prisma db push
npm run dev
```

Open http://localhost:3000 — register an account to start.

> Local note: the checked-in `.env` points at a SQLite file while the
> schema provider is PostgreSQL, so `prisma db push` fails locally. Use
> `npx prisma generate && npx next build` to verify a local build.

## Deployment

- **Vercel** project `app-green-ten-35`, auto-deploys from `main`.
- Build command (in `package.json`):
  `prisma generate && prisma db push && node prisma/backfill-userid.mjs && next build`
  (the backfill is fail-safe — it exits 0 when the DB is unreachable).
- Deploy status is checked via the GitHub commit-status API — the Vercel
  API returns 403 from this environment.

## Daily watchlist

The cron `thetool-daily-watchlist-scan` fires daily at ~06:51 EAT and
calls `POST /api/hunter/watchlist`, authenticated by an Ed25519 request
signature (public key in Settings → Cron Public Key). It stays silent on
success. Keywords are editable in Settings (admin only).

## Project structure

- `src/app/` — Next.js App Router pages + API routes
- `src/lib/` — the moving parts:
  - `ai.ts` (NVIDIA client), `ai-quota.ts` (200/day), `settings.ts`
    (encrypted Settings store), `auth.ts` (sessions, owner/bypass rules)
  - `docgen.ts` (doc prompts + generation), `decisions.ts` (locked
    decisions + detection), `consistency.ts` (audit),
    `export-pack.ts` (pack builder), `github.ts` (GitHub API),
    `palettes.ts` (smart colour palettes), `platforms.ts` (mobile/web)
  - `hunter/` (Play Store scraper, scoring, revenue estimate, trends,
    watchlist), `intake/` (upload-to-idea front door)
- `src/components/` — UI components (`StackLockPanel`, `DecisionsPanel`, …)
- `prisma/` — schema + backfill scripts
- `scripts/detector-test.mjs` — regression tests for the decision
  detector (`npm run test:detector`, 27 cases)

## Gotchas

- **`middleware.ts` must stay at the repo root.** Next.js ignores it there
  while `src/app` exists, so the login redirect and API rate limiting in
  it never run — `requireUser` in API routes is the gate that actually
  enforces login. Moving the file to `src/` compiles locally but breaks
  the Vercel build (verified Nov 2026: two failed deploys, success after
  moving it back) — the `vercel.json` services/rewrite config is the
  suspect. Do not move it without re-testing a deploy.
- **Settings are global** — one shared value per key across all accounts,
  including the GitHub token and the AI model.
- **Doc generation is slow on big docs** — the UI doc can exceed the
  default 120 s AI timeout; generation uses a 240 s timeout with one
  automatic retry.
- **Design-page AI checks read the selected Stitch version only**, up to
  4000 visible characters per screen — older versions are ignored.
- The live build's database sleeps after inactivity; the first request
  after a pause can be slow.
