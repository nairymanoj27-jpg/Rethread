# Engineering decisions

1. **Name is Rethread.** The brief said "TextileLoop"; the team renamed it, and the GitHub repo is `Rethread`.
2. **Raw SQL + psycopg 3 pool, no ORM.** Locking (`SELECT … FOR UPDATE`) and constraints stay visible and explainable.
3. **One request = one transaction.** The pool connection commits when the handler succeeds and rolls back on any error.
4. **Integer grams everywhere.** DB columns are `integer`; Pydantic rejects non-integers.
5. **Stock is `allocated_g` on the lot, with `available_g` a generated column.** `CHECK (allocated_g BETWEEN 0 AND estimated_g)` makes over-reservation impossible even if application code is wrong.
6. **Allocation locking.** Lock the request row (idempotency and double-click safety), then lock candidate lots `ORDER BY id` (no deadlocks between competing requests). Proven by `tests/test_concurrency.py`.
7. **Idempotency is natural.** Re-calling allocate on a request that is already reserved returns the existing result. No Idempotency-Key table.
8. **Reservation expiry** is 48 hours for reservations not yet scheduled. Expired holds are released lazily at the start of every allocate call and on demand from the admin page. No background worker.
9. **Sufficiency uses tolerance.** A request is "reserved" at `required × (1 − tolerance%)`. Below that it is `partially_matched`, and the maker can top up or proceed with a partial collection.
10. **Auto-scheduling.** When a request becomes sufficiently reserved, the collection batch is created and a collector assigned in the same call.
11. **Append-only ledgers.** `inventory_events` and `audit_log` have triggers that reject UPDATE/DELETE. Invariant: `lot.allocated_g = Σ allocated_delta_g = Σ active allocations`, checked by the `lot_inventory_reconciliation` view.
12. **Weights are separate facts.** Supplier estimate, allocated, collected, received, usable, rejected and loss each live in their own column and are never overwritten. A reason is required when weights differ by more than 5%.
13. **Processing corrections** update the input row but append a `correction` event holding before/after values and a reason. A correction is refused if usable weight would drop below what products already use.
14. **Separation of duties.** The collector of a batch cannot confirm its hub receipt.
15. **Collector assignment** is deterministic and rule-based: active account, approved organisation, available, below max active batches, spare capacity ≥ batch weight, stops ≤ max. Eligible collectors are ranked by nearest-neighbour route distance. If nobody qualifies, the batch stays `proposed` with reasons, and an admin assigns manually (capacity is still enforced).
16. **Hub choice**: the nearest approved hub to the centroid of the stops. Hubs of unapproved organisations are never used.
17. **Routing** uses a nearest-neighbour heuristic over Haversine straight-line distance, labelled as such. It is not optimal and not road distance.
18. **Matching weights** (35/20/20/15/10) are illustrative, not validated. Contaminated lots are never matched.
19. **Privacy by projection.** Every endpoint selects only the fields its role may see. The public passport queries only the `public_product_passport` view. Tests grep responses for private markers.
20. **JWT in localStorage.** This is simple for a prototype but exposed to XSS. Production should use HttpOnly SameSite cookies, short token lifetimes and refresh tokens. Roles are re-read from the DB on every request, so a suspension takes effect immediately.
21. **Deterministic seed.** User IDs come from uuid5 and codes from a seeded RNG, so an admin stays logged in after a demo reset. The seed includes one pre-completed denim journey, so the product showcase is never empty.
22. **Uploads** go to a Docker volume under random names, with an extension, content-type and magic-byte check and a 5 MB limit. Files are served publicly by unguessable name. This is acceptable for the demo only.
23. **Public codes** are `PREFIX-YY-XXXXX` in Crockford Base32. UUIDs never appear in URLs for lots, requests, batches or products.
24. **No carbon or water claims.** Only recorded weights are reported.
