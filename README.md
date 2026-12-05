# Rethread — Circular Textile Intelligence Network

HackBites 4.0 prototype. A maker's demand activates scattered textile offcuts: Rethread matches compatible lots from several households and tailoring shops, reserves them in one database transaction, generates one collection batch, assigns a collector, records every weight (collected → received → usable/rejected) and publishes a QR material passport for the finished product.

All people, organisations, hubs and locations in the seed data are **fictional demonstration data**.

## Run it

```bash
git clone https://github.com/nevil06/Rethread.git
cd Rethread
cp .env.example .env          # Windows PowerShell: Copy-Item .env.example .env
# edit .env: set JWT_SECRET to a long random string
docker compose up --build
```

- Frontend: http://localhost:5173
- API docs (Swagger): http://localhost:8000/docs
- PostgreSQL: localhost:55432

The database is created from `db/init/*.sql` and seeded automatically on first start (`DEMO_MODE=true`).

### Demo accounts

The login page offers one-click sign-in for the seven demo accounts. No password is shown; this works only with `DEMO_MODE=true` and only for seeded accounts. Their password, for API use, is `demo1234`.

| Username | Account | Role in the demo |
|---|---|---|
| `admin` | Admin | Approvals, network map, demo reset |
| `tailor` | Tailor (small-scale supplier) | Sources B and C (shop and workroom) |
| `household` | Household supplier | Source A |
| `ngo1` | NGO 1 – collection partner | Runs the hub, confirms receipt, processes material |
| `ngo2` | NGO 2 – upcycling NGO | Buyer/maker: requests material, creates products |
| `collector1` | Collector 1 | 20 kg capacity, near the hub |
| `collector2` | Collector 2 | 4 kg capacity, west side |
## Commands

| Task | Command |
|---|---|
| Start | `docker compose up --build` |
| Run backend tests (60 tests, separate `rethread_test` DB) | `docker compose exec api pytest -q` |
| Reset + reseed demo data | `docker compose exec api python -m app.seed --reset` (or Admin → Demo Controls) |
| End-to-end HTTP smoke test of the demo | `python scripts/demo_smoke.py --base http://localhost:5173 --reset --reset-after` |
| Wipe database volume | `docker compose down -v` |
| Frontend typecheck | `docker compose exec web npx tsc --noEmit` |

A `Makefile` wraps these for macOS/Linux.

## Docs

- [docs/DEMO_SCRIPT.md](docs/DEMO_SCRIPT.md) — the 10-step judge demo
- [docs/EXPLAIN.md](docs/EXPLAIN.md) — every module in plain language
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md), [docs/DATABASE.md](docs/DATABASE.md), [docs/API_REFERENCE.md](docs/API_REFERENCE.md), [docs/USER_FLOWS.md](docs/USER_FLOWS.md)
- [DECISIONS.md](DECISIONS.md), [EXTERNAL_SERVICES.md](EXTERNAL_SERVICES.md)

## Stack

PostgreSQL 16 · FastAPI + psycopg 3 (raw SQL, connection pool) · Pydantic v2 · JWT HS256 + bcrypt · React 18 + TypeScript + Vite + Tailwind · TanStack Query · React Hook Form + Zod · Leaflet/OpenStreetMap · qrcode.react · Recharts.
