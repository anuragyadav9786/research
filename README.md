# ThinkFin

A mutual fund research platform for retail investors in India. It covers
Direct Plan, Growth option funds, and reads a CAS statement to analyse the
funds you already hold.

Live site: https://frontend-ebon-nu-37.vercel.app

## Where things are

| Folder | What it holds |
| --- | --- |
| `frontend/` | Website (Next.js), hosted on Vercel |
| `backend/` | API (FastAPI), hosted on Render |
| `analytics/` | All financial calculations, in plain Python |
| `data_pipeline/` | Fetching and checking data from AMFI and others |
| `database/` | Database migrations and sample data for tests |
| `portfolio-fetcher/` | Monthly holdings downloader (unfinished) |
| `docs/` | Longer documentation |

## Automated jobs (`.github/workflows/`)

| File | What it does |
| --- | --- |
| `ci.yml` | Tests every push and pull request |
| `daily-nav-ingestion.yml` | Adds the latest NAV each day for funds someone has viewed, and fills any recent day it missed |
| `keep-alive.yml` | Keeps the free Render server awake |

## Run it locally

```bash
docker compose up -d                 # PostgreSQL

cd backend
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
alembic upgrade head
python ../database/seeds/seed_sample_data.py   # fictional data, local use only
uvicorn app.main:app --reload --port 8000

cd ../frontend                       # in a second terminal
npm install
cp .env.local.example .env.local
npm run dev                          # http://localhost:3000
```

Tests: `pytest -q` in `backend/`, `npm run lint` in `frontend/`.

## Documentation

- [Deployment](docs/deployment.md)
- [API](docs/api.md)
- [Calculation methods](docs/analytics-methodology.md)
- [Data sources](docs/data-sources.md)
- [Original build plan](docs/BUILD_PLAN.md) (historical)

## Rules this project follows

- No made-up financial data; sample data is labelled and never mixed with real data.
- All financial arithmetic is tested Python. The AI layer only explains computed figures.
- Ingested data records its source and date.
- Past performance is never presented as a promise.
