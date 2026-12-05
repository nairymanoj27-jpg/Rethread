# How Rethread works (for the team)

## Backend (`api/app`)
- `main.py`: creates the FastAPI app, opens the DB pool, seeds demo data if the DB is empty, and maps DB constraint errors to HTTP 409.
- `db.py`: the psycopg 3 connection pool. Each request gets one connection and therefore one transaction.
- `security.py`: bcrypt password hashing, JWT creation and checking, and `require_roles(...)`. Admin passes every check. NGO, collector and processor roles also need an approved organisation.
- `schemas.py`: Pydantic models that validate every request body (integer grams, allowed vocabularies).
- `codes.py`: random public codes like `LOT-26-7M6ET`.
- `seed.py`: fictional demo data, plus one fully completed denim journey.

### Services (the core logic)
- `matching.py`: Step 1 applies hard eligibility rules. Step 2 computes a weighted score (fabric 35, colour 20, format 20, condition 15, quantity 10) and a sentence explaining it. Step 3 greedily picks the best lots until the need is met.
- `allocation.py`: locks the request and the candidate lots, reserves grams, writes allocation rows and ledger events, and sets the request status. It also handles release, expiry and cancel.
- `collection.py`: builds the batch and stops from reservations and picks the nearest approved hub. It handles the pickup steps (arrive, collect, skip), hub receiving, finalising, and the read views for each role (private fields only for the collector, hub staff and admin).
- `collector_assignment.py`: checks every collector of the hub's organisation and records reasons for rejecting each one. It picks the eligible collector with the shortest route.
- `routing.py`: Haversine distance and the nearest-neighbour route.
- `processing.py`: mass-balance checks, verification upgrade, request fulfilment, and reasoned corrections.
- `products.py`: a product must link to a completed processing batch and can't use more than the remaining usable grams.
- `audit.py`: writes to the append-only audit log and inventory ledger. Verification levels only ever go up.
- `reconciliation.py` / `impact.py`: invariant checks and recorded-weight totals (no carbon claims).

### Routers
`auth`, `lots` (seller), `requests` (maker), `batches` (NGO, collector, hub), `processing`, `products`, `passport` (public, view-only), `admin`, `users`.

## Database (`db/init`)
- `001_schema.sql`: tables, domains, CHECK constraints (stock bounds, mass balance, rejection reasons) and indexes.
- `002_functions.sql`: append-only triggers, a lot-status sync trigger, and `haversine_m`.
- `003_views.sql`: `public_product_passport` (the only thing the public API reads) and `lot_inventory_reconciliation`.

## Frontend (`web/src`)
- `lib/api.ts`: fetch wrapper that attaches the JWT. `lib/auth.tsx`: session handling and the post-login page for each role. `lib/query.ts`: TanStack Query helpers. After every action all data is refetched, because the server is the source of truth.
- `components/`: UI kit, `MapView` (Leaflet with a list fallback), `QrCard`, `WeightFlow`, `Journey`.
- `pages/`: one folder per role. The `maker/RequestDetails.tsx`, `ngo/BatchDetails.tsx` and `processor/ProcessingDetail.tsx` pages carry the demo.

## Tests (`api/tests`)
58 pytest tests against a throwaway `rethread_test` database: auth, RBAC, matching, allocation, concurrency (threads racing for the same lots), collection, processing, privacy and passport.
