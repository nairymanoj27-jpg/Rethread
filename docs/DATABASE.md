# Database

| Table | Purpose |
|---|---|
| `organisations` | NGO and collection partners, with approval state |
| `users`, `user_roles` | Accounts; one user can hold several explicit roles |
| `seller_profiles`, `maker_profiles` | Profile data (seller address and coordinates are private) |
| `hubs`, `collectors` | Hub locations; collector start point, capacity, max stops, availability |
| `material_lots` | Supply. `estimated_g` is never overwritten; `available_g` is generated; `CHECK 0 ≤ allocated_g ≤ estimated_g` |
| `material_requests` | Demand |
| `allocations` | Grams of a lot reserved for a request; partial unique index allows one active allocation per (request, lot) |
| `collection_batches`, `collection_stops` | One active batch per request; per-stop planned, actual and received weights |
| `processing_batches`, `processing_inputs` | Mass balance enforced by CHECK on both tables; rejected grams need reasons |
| `products` | Linked to a processing batch; status draft, published or archived |
| `inventory_events` | Append-only stock ledger (trigger blocks UPDATE/DELETE) |
| `audit_log` | Append-only action log |

**Views:** `public_product_passport` (privacy-safe) and `lot_inventory_reconciliation`.
**Functions/triggers:** `forbid_ledger_mutation`, `sync_lot_status`, `touch_updated_at`, `haversine_m`.

All primary keys are UUIDs. Public identifiers are `LOT|REQ|COL|PRC|PDB-YY-XXXXX`.
