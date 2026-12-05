# External services

| Service | Used for | Credentials | Notes |
|---|---|---|---|
| OpenStreetMap tile server (`tile.openstreetmap.org`) | Map background on batch, route and network pages | None | Attribution is shown on the map. Tiles are requested with a Referer (required by the OSM tile usage policy) from the single host, not the deprecated a/b/c subdomains. Light demo use only. If tiles fail (offline venue), the ordered stop list below the map still works. |
| Docker Hub images (`postgres:16-alpine`, `python:3.12-slim`, `node:22-alpine`) | Build time only | None | |
| PyPI / npm registries | Dependency install at build time | None | |

No paid APIs, cloud accounts, email/SMS providers or AI services are used.
