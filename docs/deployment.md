# ThinkFin Deployment & Automation

## CI: `.github/workflows/ci.yml`

Runs on every push and pull request. Fully self-contained — **no
repository secrets required** — because the Postgres it uses is a
throwaway service container scoped to that one job run, not a real
database:

- **backend job**: spins up `postgres:16`, installs `backend/
  requirements.txt`, runs `alembic upgrade head`, loads the fictional
  sample data (`database/seeds/seed_sample_data.py`), then runs `pytest`.
- **frontend job**: `npm ci`, `npm run build`, `npm run lint`.

## Daily NAV ingestion: `.github/workflows/daily-nav-ingestion.yml`

**Live and scheduled**, running daily at ~06:00 IST (`30 0 * * *` UTC
cron). Unlike CI, this job needs a real, persistent, CI-reachable
Postgres instance — ingested NAV data has to still be there tomorrow, so
a per-run throwaway container doesn't work here. It's backed by a
Supabase free-tier project, with `DATABASE_URL` set as a repository
secret (Settings → Secrets and variables → Actions).

**Important Supabase-specific gotcha**: use the **Session pooler**
connection string (Project Settings → Database → Connection string →
"Session pooler"), not the "Direct connection" one. The direct-connection
hostname (`db.<project-ref>.supabase.co`) resolves to an IPv6-only
address that GitHub-hosted runners cannot route to ("Network is
unreachable"); the pooler hostname (`aws-0-<region>.pooler.supabase.com`)
resolves over IPv4. The pooler also requires the username to include the
project ref (`postgres.<project-ref>`, not bare `postgres`) — Supabase's
copy-pasteable connection string already has this right, so prefer
copying it whole over hand-editing the direct-connection one.

If the `DATABASE_URL` secret is ever removed, the workflow fails
immediately with a clear `::error::` message naming exactly what's
missing — never a cryptic connection failure buried in a Python
traceback, and never silently "succeeding" without having ingested
anything.

## Monthly fund holdings

**By pull request (in use).** A fund house's monthly files are read with
`python -m data_pipeline.orchestration.holdings_files read ...`, which writes
the cleanly read funds to `data/holdings/<YYYY-MM>/`. A pull request adds
that file and lists the counts. Merging it is the approval:
`.github/workflows/save-holdings.yml` saves the file to the live database
with the `DATABASE_URL` secret, and the holdings show on the fund pages at
once. Reverting the pull request does not remove saved holdings.

**By upload page (in use).** `/admin/holdings` on the website is a private
page, not linked anywhere, that checks and saves files directly. It is on
while `ADMIN_PASSWORD` (at least 16 characters) is set on the Render service.

The monthly steps, from download to pull request, are in
[monthly-holdings.md](monthly-holdings.md). Factsheet data (AUM) is not covered
by these files. Yearly fees come from AMFI in the daily run
(`data_pipeline/orchestration/expense_ratio_sync.py`).

## Where everything runs

The website's server (Vercel, `sin1` in `frontend/vercel.json`), the backend
(Render) and the database (Supabase) are all in Singapore since 30 December
2026. Keep them together: a page asks the database several questions one after
another, so distance between them is what makes pages slow. Render has no
region in India.

## Backend hosting (Render)

The FastAPI backend needs a host reachable from the deployed frontend.
**Render** (free tier) is the chosen host — `render.yaml` at the repo
root is a Blueprint Render reads automatically. To deploy:

1. Render dashboard -> New -> Blueprint -> connect this GitHub repo.
   Render detects `render.yaml` and provisions a `thinkfin-backend` web
   service (root dir `backend`, `pip install -r requirements.txt`,
   `alembic upgrade head && uvicorn app.main:app --host 0.0.0.0 --port
   $PORT`, health check at `/api/health`).
2. When prompted for env vars, set:
   - `DATABASE_URL` — the same Supabase Session Pooler connection string
     used by `daily-nav-ingestion.yml` (see above): backend and the
     ingestion job share one database.
   - `CORS_ORIGINS` — a JSON array containing the deployed frontend's
     origin, e.g. `["https://<your-app>.vercel.app"]`. Without this the
     browser blocks the frontend's requests (CORS), even though the API
     itself is reachable.
   - `ADMIN_PASSWORD` — optional; turns on the holdings upload page (above).
   - `ANTHROPIC_API_KEY` — optional; leave blank to keep the AI
     Explanation Layer in its documented `available: false` state.
3. Once live, copy the service's public URL (`https://thinkfin-backend
   -<hash>.onrender.com`) into the frontend's `NEXT_PUBLIC_API_URL` (see
   below).

**Kept awake by the database.** A Supabase Cron job, `keep-backend-awake`,
calls `/api/health` every 10 minutes from 6 AM to 1 AM IST. It lives only in
the live database (`select * from cron.job`), not in a migration. GitHub runs
`keep-alive.yml` hours apart, so that workflow does not do this. The night
break keeps the month under Render's 750 free hours. To stop it:
`select cron.unschedule('keep-backend-awake')`. A second job,
`trim-cron-history`, deletes the timer's run records after 7 days.

The timer keeps a running backend awake, but may not wake a sleeping one: on
2026-12-29 its call to the sleeping backend got a 429 with
`x-render-routing: hibernate-rate-limited`. Calls from GitHub do wake it, in
40 to 60 seconds. If the site is down in the morning, run that
workflow by hand. Results of recent calls: `select * from net._http_response`.

Render's free tier spins down after inactivity, so the first request
after a period of idleness will be slow (cold start) — acceptable for
this project's zero-budget constraint, documented here rather than
silently surprising.

## Moving the database to another region

A Supabase project cannot change region, so it is copied into a new one.
Create the new project, save its Session pooler address as the
`NEW_DATABASE_URL` repository secret, then run `copy-database.yml` by hand.
It only reads the live database, refuses a new database that already has
tables, and fails if any table differs afterwards. Pause the daily and weekly
workflows first, so nothing is saved to the old database after the copy. The
two timers above are not copied: recreate them in the new project.

## Frontend hosting

Vercel, deployed —
set the `NEXT_PUBLIC_API_URL` environment variable in the Vercel
project's settings to the Render backend's public URL from above, then
redeploy: Next.js inlines `NEXT_PUBLIC_*` variables at build time, so
changing the env var alone does not take effect without a rebuild.

`SITE_URL` (optional) is the website's public address, such as
`https://research.example.com`. Search engines, the sitemap and shared links
use it. Without it they use the `vercel.app` address in
`frontend/src/lib/site.ts`. Set it, and redeploy, only once the new address
opens the site.

Search engines can read each fund's page, but only a person opening a fund
loads its past prices (`/load-history/`, closed to crawlers in `robots.ts`).
Loading all funds would take the database past its 500 MB limit.

## Known dependency vulnerability (tracked, not yet fixed)

`npm audit` (frontend) currently reports 2 vulnerabilities (1 high, 1
moderate) in `postcss`, pulled in transitively by the pinned `next`
version — CSS-stringification and source-map path-traversal issues in
PostCSS itself, relevant mainly to build-time CSS processing rather than
runtime user input. The fix (`npm audit fix --force`) upgrades to
`next@16.3.5`, a breaking major-version change that needs its own
dedicated review and re-verification of the whole frontend — out of
scope for this automation pass, so it's recorded here rather than forced
through unreviewed or silently ignored.
