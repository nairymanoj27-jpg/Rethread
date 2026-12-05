# Convenience targets. Windows users without `make` can run the commands directly.

up:
	docker compose up --build

down:
	docker compose down

# Deletes the database volume and starts fresh (demo data is re-seeded on start).
reset-db:
	docker compose down -v
	docker compose up --build

# Wipes all rows and re-seeds the deterministic demo scenario.
seed:
	docker compose exec api python -m app.seed --reset

test:
	docker compose exec api pytest -q

logs:
	docker compose logs -f api

typecheck:
	docker compose exec web npx tsc --noEmit
