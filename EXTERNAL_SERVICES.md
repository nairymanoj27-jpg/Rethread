# External services

| Service | Used for | Credentials | Notes |
|---|---|---|---|
| OpenStreetMap tile servers (`tile.openstreetmap.org`) | Map background on batch/route pages | None | Attribution is shown on the map. If tiles fail (offline venue), the ordered stop list below the map still works. Respect the OSM tile usage policy (light demo use only). |
| Docker Hub images (`postgres:16-alpine`, `python:3.12-slim`, `node:22-alpine`) | Build time only | None | |
| PyPI / npm registries | Dependency install at build time | None | |

No paid APIs, cloud accounts, email/SMS providers or AI services are used.
