# API reference

Interactive docs: http://localhost:8000/docs. All endpoints are under `/api`. Send `Authorization: Bearer <token>` except on public endpoints.

**Auth:** `POST /auth/login`, `POST /auth/register` (account_type seller|maker|ngo), `GET /auth/me`, `GET /auth/demo-accounts`
**Me:** `GET /me/activity`
**Seller:** `GET/POST /lots`, `GET /lots/{code}`, `POST /lots/{code}/withdraw`, `POST /lots/{code}/photos`, `GET /seller/summary`, `GET /seller/collections`
**Maker:** `GET/POST /requests`, `GET /requests/{code}`, `GET /requests/{code}/matches`, `POST /requests/{code}/allocate`, `POST /requests/{code}/schedule`, `POST /requests/{code}/cancel`, `GET /maker/summary`, `GET /maker/tracking`, `GET /maker/processing-batches`, `POST /products`, `POST /products/{code}/photo`, `GET /maker/products`
**Collection:** `GET /batches`, `GET /batches/{code}`, `POST /batches/{code}/stops/{id}/arrive|collect|skip|evidence|receive`, `POST /batches/{code}/finalize-receiving`, `GET /hub/receiving`, `GET /ngo/summary`, `GET /ngo/organisation`, `POST /collector/availability`
**Processing:** `GET /processing`, `GET /processing/{code}`, `POST /processing/{code}/start|complete|corrections`
**Public:** `GET /public/products`, `GET /public/passport/{code}`, `GET /public/stats`, `GET /uploads/{name}`
**Admin:** `GET /admin/overview|users|organisations|lots|lots/{code}|requests|allocations|batches|collectors|processing|products|audit|reconciliation`, `POST /admin/users/{id}/suspend|reactivate|roles`, `POST /admin/organisations/{id}/review`, `POST /admin/batches/{code}/assign`, `PATCH /admin/collectors/{id}`, `POST /admin/products/{code}/status`, `POST /admin/reservations/expire`, `POST /admin/demo/reset` (`{"confirm":"RESET"}`)
