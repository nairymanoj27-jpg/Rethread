# Architecture

```
Browser (React SPA, :5173) ──/api proxy──▶ FastAPI (:8000) ──psycopg pool──▶ PostgreSQL 16
        │                                     │ uploads volume (/data/uploads)
        └── OpenStreetMap tiles (map only)
```

There are three Docker Compose services. The frontend never calculates stock; it displays what the API returns.

**Core flow.** A seller lists a lot. A maker creates a request. `GET /matches` returns a preview. `POST /allocate` locks rows and reserves stock, then creates the batch and auto-assigns a collector. The collector records actual weights. Hub staff record received weights and finalise, which creates a processing batch. The processor records usable, rejected and loss weights. The maker creates a product, which gets a QR code. The public passport reads only from a DB view.

**Request statuses:** open → partially_matched → reserved → collection_scheduled → in_collection → processing → fulfilled / partially_fulfilled (or cancelled).
**Batch statuses:** proposed → assigned → in_progress → collected → received → completed (or cancelled).

## Role and permission matrix (enforced in the API)

| Action | Seller | Maker | NGO | Collector | Processor | Admin |
|---|---|---|---|---|---|---|
| Create / withdraw own lot | ✓ | | | | | (no seller profile) |
| Create request, match, allocate | | own | | | | ✓ |
| View batch with private pickup details | | status only | own org | assigned | own org | ✓ |
| Arrive / collect / skip | | | | assigned only | | ✓ |
| Hub receiving / finalise | | | own org, not the batch's collector | | own org | ✓ |
| Processing | | | | | own org | ✓ |
| Create product | | own processed material | | | | ✓ |
| Public passport | everyone, no login | | | | | |
| Users, NGO approval, assignment, reset | | | | | | ✓ |

Organisation roles require `approval_status = approved`.
